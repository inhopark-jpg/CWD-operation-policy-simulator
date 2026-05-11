// =====================================================================
// POLICY DEFINITIONS
// =====================================================================
const POLICIES = {
  '1': {
    title: '최종 복귀 지점 변경',
    options: {
      A: { short: 'A', label: '변경 불가', desc: '예약 후 복귀 지점 고정. 이용 중 변경 불가.' },
      B: { short: 'B', label: '조건부 허용', desc: '잔여 시간 내 복귀 가능한 지점으로만 변경 허용.' },
      C: { short: 'C', label: '자율 변경', desc: '복귀 지점 개념 없음. 이용 종료 시 하차하는 곳이 곧 복귀 지점.' },
    },
  },
  '2': {
    title: '이용 시간 초과 및 연장',
    options: {
      A: { short: 'A', label: '불가항력만', desc: '재난·교통 등 불가항력 사유 외 초과 비허용 (10분까지 허용).' },
      B: { short: 'B', label: '1회 연장 허용', desc: '복귀 이동을 위해 1회 시간 연장 가능.' },
      C: { short: 'C', label: '무제한 연장', desc: '다음 배차에 영향 없는 조건에서 횟수 제한 없이 연장.' },
    },
  },
  '3': {
    title: '중간 방문지 수정',
    options: {
      A: { short: 'A', label: '사전 확정', desc: '예약 시 방문지·순서 확정. 이용 중 변경 불가.' },
      B: { short: 'B', label: '조건부 수정', desc: '이용 중 방문지 추가·삭제·순서 변경 허용.' },
      C: { short: 'C', label: '수시 입력', desc: '사전 확정 없음. 이용 중 자유롭게 다음 목적지 선택.' },
    },
  },
};

// =====================================================================
// DEFAULTS
// =====================================================================
const VISIT_DEFAULTS = { stay: 60, travelIn: 30 };
const RETURN_TRAVEL_DEFAULT = 40;
const BUFFER_DEFAULT = 60;

const DEFAULT_STATE = {
  totalHours: 6,
  pickup: { h: 9, m: 0 },
  policy1: 'B', policy2: 'B', policy3: 'B',
  visits: [
    { name: '방문지 A', stay: 90, travelIn: 30 },
    { name: '방문지 B', stay: 60, travelIn: 25 },
    { name: '방문지 C', stay: 90, travelIn: 30 },
  ],
  travelToReturn: RETURN_TRAVEL_DEFAULT,
  bufferMin: BUFFER_DEFAULT,
  currentTimeMin: 0,
};

// =====================================================================
// STATE
// =====================================================================
const state = {
  totalHours: 6,
  pickup: { h: 9, m: 0 },
  policy1: 'B', policy2: 'B', policy3: 'B',
  visits: [
    { id: 1, name: '방문지 A', stay: 90, travelIn: 30 },
    { id: 2, name: '방문지 B', stay: 60, travelIn: 25 },
    { id: 3, name: '방문지 C', stay: 90, travelIn: 30 },
  ],
  travelToReturn: 40,
  bufferMin: 60,
  applied: { extension: 0, returnReduction: 0 },
  currentTimeMin: 0,
};
let visitIdCounter = 4;

// =====================================================================
// HISTORY (undo)
// =====================================================================
const history = [];
const MAX_HISTORY = 30;

function snapshot() {
  return {
    totalHours: state.totalHours,
    pickup: { ...state.pickup },
    policy1: state.policy1, policy2: state.policy2, policy3: state.policy3,
    visits: state.visits.map(v => ({ ...v })),
    travelToReturn: state.travelToReturn,
    bufferMin: state.bufferMin,
    applied: { ...state.applied },
    currentTimeMin: state.currentTimeMin,
  };
}

function pushHistory() {
  history.push(snapshot());
  if (history.length > MAX_HISTORY) history.shift();
}

function undo() {
  if (history.length === 0) return;
  const prev = history.pop();
  Object.assign(state, prev);
  state.pickup = { ...prev.pickup };
  state.applied = { ...prev.applied };
  state.visits = prev.visits.map(v => ({ ...v }));
  render();
}

function clearHistory() { history.length = 0; }

function isModified() {
  if (state.totalHours !== DEFAULT_STATE.totalHours) return true;
  if (state.pickup.h !== DEFAULT_STATE.pickup.h || state.pickup.m !== DEFAULT_STATE.pickup.m) return true;
  if (state.policy1 !== DEFAULT_STATE.policy1 || state.policy2 !== DEFAULT_STATE.policy2 || state.policy3 !== DEFAULT_STATE.policy3) return true;
  if (state.travelToReturn !== DEFAULT_STATE.travelToReturn) return true;
  if (state.bufferMin !== DEFAULT_STATE.bufferMin) return true;
  if (state.applied.extension !== 0 || state.applied.returnReduction !== 0) return true;
  if (state.currentTimeMin !== DEFAULT_STATE.currentTimeMin) return true;
  if (state.visits.length !== DEFAULT_STATE.visits.length) return true;
  for (let i = 0; i < state.visits.length; i++) {
    const a = state.visits[i], b = DEFAULT_STATE.visits[i];
    if (a.name !== b.name || a.stay !== b.stay || a.travelIn !== b.travelIn) return true;
  }
  return false;
}

function fullReset() {
  pushHistory();
  state.totalHours = DEFAULT_STATE.totalHours;
  state.pickup = { ...DEFAULT_STATE.pickup };
  state.policy1 = DEFAULT_STATE.policy1;
  state.policy2 = DEFAULT_STATE.policy2;
  state.policy3 = DEFAULT_STATE.policy3;
  state.travelToReturn = DEFAULT_STATE.travelToReturn;
  state.bufferMin = DEFAULT_STATE.bufferMin;
  state.applied = { extension: 0, returnReduction: 0 };
  state.currentTimeMin = DEFAULT_STATE.currentTimeMin;
  visitIdCounter = 1;
  state.visits = DEFAULT_STATE.visits.map(v => ({ ...v, id: visitIdCounter++ }));
  render();
}

// =====================================================================
// COMPUTED
// =====================================================================
const C = {
  baseTotal: () => state.totalHours * 60,
  totalUsage: () => state.totalHours * 60 + state.applied.extension,
  totalTravel: () => state.visits.reduce((s, v) => s + v.travelIn, 0) + Math.max(0, state.travelToReturn - state.applied.returnReduction),
  storedStay: () => state.visits.reduce((s, v) => s + v.stay, 0),
  effectiveStay() {
    // Sum of effective stays after auto-distribute
    const ctx = computeContext();
    return ctx.visits.reduce((s, v) => s + v.effectiveStay, 0);
  },
  totalStay() { return this.effectiveStay(); },
  elapsed() { return this.totalTravel() + this.effectiveStay(); },
  overflow() {
    const ctx = computeContext();
    return ctx.isInsufficient ? -ctx.autoStayBudget : 0;
  },
  remaining() { return computeContext().autoStayBudget; },
  isOverflow() {
    const ctx = computeContext();
    return ctx.isInsufficient;
  },
  effectiveReturnTravel() { return Math.max(0, state.travelToReturn - state.applied.returnReduction); },
  isCombinationInvalid() { return state.policy1 === 'A' && state.policy2 === 'A' && state.policy3 === 'C'; },
  hasApplied() { return state.applied.extension > 0 || state.applied.returnReduction > 0; },
  nextBookingStart() { return this.baseTotal() + state.bufferMin; },
  availableBuffer() { return Math.max(0, state.bufferMin - state.applied.extension); },
};

// =====================================================================
// CONTEXT (current time + auto-distribute)
// =====================================================================
function computeContext() {
  const total = C.totalUsage();
  const retT = C.effectiveReturnTravel();
  const T_now = Math.max(0, Math.min(total, state.currentTimeMin));

  // 1st pass: schedule positions using stored stays
  const visits = state.visits.map((v, i) => ({
    ...v, idx: i,
    travelStart: 0, scheduledStart: 0, scheduledEnd: 0,
  }));
  let cur = 0;
  for (const v of visits) {
    v.travelStart = cur;
    cur += v.travelIn;
    v.scheduledStart = cur;
    cur += v.stay;
    v.scheduledEnd = cur;
  }

  // Classify each visit by T_now
  for (const v of visits) {
    if (v.scheduledEnd <= T_now) v.status = 'past';
    else if (v.scheduledStart < T_now && T_now < v.scheduledEnd) v.status = 'current';
    else v.status = 'future';
  }

  // Compute remaining "fixed" time after T_now (future travels + remaining of in-progress travel + return)
  let futureFixed = 0;
  for (const v of visits) {
    const tStart = v.travelStart, tEnd = v.travelStart + v.travelIn;
    if (tEnd <= T_now) continue;
    else if (tStart >= T_now) futureFixed += v.travelIn;
    else futureFixed += tEnd - T_now;
  }
  futureFixed += retT;

  const remainingTotal = Math.max(0, total - T_now);
  const autoStayBudget = remainingTotal - futureFixed;
  const futureCount = visits.filter(v => v.status === 'future').length;
  const currentVisit = visits.find(v => v.status === 'current');
  const autoChunkCount = (currentVisit ? 1 : 0) + futureCount;
  const autoChunk = autoChunkCount > 0 ? Math.max(0, autoStayBudget / autoChunkCount) : 0;

  // Effective stay per visit
  for (const v of visits) {
    if (v.status === 'past') {
      v.alreadyStayed = v.stay;
      v.autoRemaining = 0;
      v.effectiveStay = v.stay;
    } else if (v.status === 'current') {
      v.alreadyStayed = Math.max(0, T_now - v.scheduledStart);
      v.autoRemaining = autoChunk;
      v.effectiveStay = v.alreadyStayed + autoChunk;
    } else {
      v.alreadyStayed = 0;
      v.autoRemaining = autoChunk;
      v.effectiveStay = autoChunk;
    }
  }

  return { visits, T_now, total, retT, autoChunk, autoChunkCount, autoStayBudget, futureFixed, currentVisit, futureCount, isInsufficient: autoStayBudget < 0 };
}

// =====================================================================
// LAYOUT
// =====================================================================
function computeLayout() {
  const ctx = computeContext();
  const total = ctx.total;
  const retT = ctx.retT;
  const segments = [];
  let cursor = 0;

  ctx.visits.forEach((v, i) => {
    segments.push({
      kind: 'travel', start: cursor, duration: v.travelIn,
      label: i === 0 ? `픽업 → ${v.name}` : `${ctx.visits[i-1].name} → ${v.name}`,
    });
    cursor += v.travelIn;

    if (v.status === 'current' && v.alreadyStayed > 0 && v.autoRemaining > 0) {
      segments.push({
        kind: 'stay-committed', start: cursor, duration: v.alreadyStayed,
        label: `${v.name} · 이미 체류한 시간`, visitName: v.name, visitId: v.id, visitStatus: 'current',
      });
      cursor += v.alreadyStayed;
      segments.push({
        kind: 'stay-auto', start: cursor, duration: v.autoRemaining,
        label: `${v.name} · 체류 가능 시간 (잔여)`, visitName: v.name, visitId: v.id, visitStatus: 'current',
      });
      cursor += v.autoRemaining;
    } else if (v.status === 'future') {
      segments.push({
        kind: 'stay-auto', start: cursor, duration: v.effectiveStay,
        label: `${v.name} · 체류 가능 시간`, visitName: v.name, visitId: v.id, visitStatus: 'future',
      });
      cursor += v.effectiveStay;
    } else {
      segments.push({
        kind: 'stay-committed', start: cursor, duration: v.effectiveStay,
        label: v.name, visitName: v.name, visitId: v.id, visitStatus: v.status,
      });
      cursor += v.effectiveStay;
    }
  });

  const scheduleEnd = cursor;
  const returnStart = total - retT;
  let actualReturnStart;

  if (scheduleEnd < returnStart) {
    segments.push({
      kind: 'idle', start: scheduleEnd,
      duration: returnStart - scheduleEnd, label: '체류 가능 (잔여)',
    });
    actualReturnStart = returnStart;
  } else {
    actualReturnStart = scheduleEnd;
  }

  segments.push({
    kind: 'travel', start: actualReturnStart, duration: retT,
    label: state.policy1 === 'C' ? '하차 이동' : '복귀 이동', isReturn: true,
  });

  return { segments, scheduleEnd, returnStart, actualReturnStart, actualEnd: actualReturnStart + retT, total, ctx };
}

// =====================================================================
// UTILS
// =====================================================================
function fmt(min) {
  if (min == null) return '–';
  const sign = min < 0 ? '-' : '';
  const abs = Math.abs(Math.round(min));
  const h = Math.floor(abs / 60);
  const m = abs % 60;
  if (h && m) return `${sign}${h}시간 ${m}분`;
  if (h) return `${sign}${h}시간`;
  return `${sign}${m}분`;
}
function fmtTime(totalMin) {
  const t = ((totalMin % (24 * 60)) + (24 * 60)) % (24 * 60);
  const h = Math.floor(t / 60);
  const m = Math.round(t % 60);
  return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`;
}
const pickupMin = () => state.pickup.h * 60 + state.pickup.m;

function clampInt(v, lo, hi) {
  const n = parseInt(v);
  if (isNaN(n)) return lo;
  return Math.max(lo, Math.min(hi, n));
}
function escapeHtml(s) {
  return String(s).replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
}

function stepperHtml({ value, action, id, defaultVal, step = 30, min = 0, max = 600, unit = '분' }) {
  const idAttr = id != null ? ` data-id="${id}"` : '';
  return `
    <div class="mt-1 flex items-stretch gap-1">
      <button type="button" data-stepper="dec" data-action="${action}"${idAttr} data-step="${step}" data-min="${min}"
        class="w-7 flex items-center justify-center text-base font-bold text-slate-500 hover:bg-slate-100 border border-slate-200 rounded">−</button>
      <input type="number" min="${min}" max="${max}" value="${value}" inputmode="numeric"
        data-action="${action}"${idAttr}
        class="stepper-input flex-1 min-w-0 text-sm rounded border-slate-200 px-2 py-1 border focus:outline-none focus:border-blue-400 text-center">
      <button type="button" data-stepper="inc" data-action="${action}"${idAttr} data-step="${step}" data-max="${max}"
        class="w-7 flex items-center justify-center text-base font-bold text-slate-500 hover:bg-slate-100 border border-slate-200 rounded">+</button>
      <button type="button" data-stepper="reset" data-action="${action}"${idAttr} data-default="${defaultVal}"
        class="w-7 flex items-center justify-center text-sm text-slate-400 hover:text-slate-700 border border-slate-200 rounded" title="기본값으로">↻</button>
    </div>
  `;
}

// =====================================================================
// RENDER — INPUTS (사이드바)
// =====================================================================
function renderInputs() {
  renderHours();
  renderTripConfig();
  renderPolicies();
  renderVisits();
  renderResetApplied();
}

function renderHours() {
  document.getElementById('hours-buttons').innerHTML = [6, 9].map(h => `
    <button data-hours="${h}" class="${
      state.totalHours === h
        ? 'bg-blue-600 text-white border-blue-600'
        : 'bg-white text-slate-700 border-slate-200 hover:border-blue-300'
    } py-2 px-4 rounded-md text-sm font-semibold border transition">${h}시간 패키지</button>
  `).join('');
}

function renderTripConfig() {
  document.getElementById('trip-config').innerHTML = `
    <label class="block">
      <span class="text-[11px] text-slate-500">픽업 시각</span>
      <input type="time" value="${String(state.pickup.h).padStart(2,'0')}:${String(state.pickup.m).padStart(2,'0')}"
        data-action="pickup-time"
        class="mt-1 w-full text-sm rounded border-slate-200 px-2 py-1.5 border focus:outline-none focus:border-blue-400">
    </label>
    <div class="block">
      <span class="text-[11px] text-slate-500">최종 복귀 이동 (분)</span>
      ${stepperHtml({ value: state.travelToReturn, action: 'return-travel', defaultVal: RETURN_TRAVEL_DEFAULT, step: 30, min: 0, max: 240 })}
    </div>
    <div class="block">
      <span class="text-[11px] text-slate-500">다음 배차까지 버퍼 (분)</span>
      ${stepperHtml({ value: state.bufferMin, action: 'buffer', defaultVal: BUFFER_DEFAULT, step: 30, min: 0, max: 240 })}
      <span class="text-[10px] text-slate-400 mt-1 block leading-relaxed">이용 종료 후 다음 예약건까지 차량 여유 시간. 정책 2-B/C 연장 한도로 사용됨.</span>
    </div>
  `;
}

function renderPolicies() {
  document.getElementById('policies').innerHTML = ['1','2','3'].map(num => {
    const policy = POLICIES[num];
    const sel = state['policy' + num];
    return `
      <div>
        <div class="text-xs font-semibold text-slate-700 mb-1.5">정책 ${num} · ${policy.title}</div>
        <div class="grid grid-cols-3 gap-1.5">
          ${['A','B','C'].map(opt => `
            <button data-policy="${num}" data-option="${opt}"
              class="${
                sel === opt
                  ? 'bg-blue-600 text-white shadow-sm'
                  : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
              } py-2 px-1 rounded text-xs font-semibold transition flex flex-col items-center"
              title="${policy.options[opt].label}: ${policy.options[opt].desc}">
              <span class="text-sm">${opt}</span>
              <span class="text-[10px] font-normal opacity-90 mt-0.5">${policy.options[opt].label}</span>
            </button>
          `).join('')}
        </div>
        <div class="text-[11px] text-slate-500 mt-1.5 leading-snug">${policy.options[sel].desc}</div>
      </div>
    `;
  }).join('');
}

function renderVisits() {
  document.getElementById('visit-count').textContent = `${state.visits.length}곳`;
  const el = document.getElementById('visits-list');
  if (state.visits.length === 0) {
    el.innerHTML = `<div class="text-xs text-slate-400 text-center py-3 border border-dashed border-slate-200 rounded">방문지가 없습니다</div>`;
    return;
  }
  const ctx = computeContext();
  el.innerHTML = ctx.visits.map((v, i) => {
    const isFuture = v.status === 'future';
    const isCurrent = v.status === 'current';
    const isPast = v.status === 'past';
    const badge = isFuture ? '<span class="text-[9px] font-bold text-emerald-700 bg-emerald-100 px-1.5 py-0.5 rounded">예정</span>'
      : isCurrent ? '<span class="text-[9px] font-bold text-orange-700 bg-orange-100 px-1.5 py-0.5 rounded">체류 중</span>'
      : '<span class="text-[9px] font-bold text-slate-600 bg-slate-100 px-1.5 py-0.5 rounded">완료</span>';
    const stayInput = isFuture ? `
      <div class="mt-1 px-2 py-1.5 text-sm rounded border border-slate-200 bg-slate-50 text-slate-500 text-center">
        ${fmt(Math.round(v.effectiveStay))} <span class="text-[10px] text-slate-400">(자동 배분)</span>
      </div>` : isCurrent ? `
      <div class="mt-1 px-2 py-1.5 text-sm rounded border border-orange-200 bg-orange-50 text-orange-800 text-center">
        이미 ${fmt(Math.round(v.alreadyStayed))} 체류 중 · 잔여 ${fmt(Math.round(v.autoRemaining))} 자동
      </div>
      <p class="text-[10px] text-slate-400 mt-1">현재 시간을 드래그하여 이미 체류한 시간을 조정하세요</p>`
      : stepperHtml({ value: v.stay, action: 'visit-stay', id: v.id, defaultVal: VISIT_DEFAULTS.stay, step: 30, min: 0, max: 600 });
    return `
      <div class="border ${isFuture ? 'border-slate-200 bg-slate-50/40' : 'border-slate-200 bg-white'} rounded-md p-3">
        <div class="flex items-center justify-between mb-2">
          <div class="flex items-center gap-2 flex-1 min-w-0">
            <span class="flex-shrink-0 w-5 h-5 rounded-full bg-emerald-500 text-white text-[10px] font-bold flex items-center justify-center">${i + 1}</span>
            <input type="text" value="${escapeHtml(v.name)}" data-action="visit-name" data-id="${v.id}"
              class="text-sm font-semibold text-slate-900 border-0 p-0 focus:ring-0 focus:outline-none bg-transparent flex-1 min-w-0">
            ${badge}
          </div>
          <button data-action="remove-visit" data-id="${v.id}"
            class="text-[11px] text-slate-400 hover:text-rose-600 ml-2">삭제</button>
        </div>
        <div class="space-y-2">
          <div class="block">
            <span class="text-[11px] text-slate-500">이동 소요 시간 (분): ${i === 0 ? '픽업' : escapeHtml(ctx.visits[i-1].name)} → ${escapeHtml(v.name)}</span>
            ${stepperHtml({ value: v.travelIn, action: 'visit-travel', id: v.id, defaultVal: VISIT_DEFAULTS.travelIn, step: 30, min: 0, max: 240 })}
          </div>
          <div class="block">
            <span class="text-[11px] text-slate-500">체류 시간 (분)</span>
            ${stayInput}
          </div>
        </div>
      </div>
    `;
  }).join('');
}

function renderResetApplied() {
  document.getElementById('applied-reset').classList.toggle('hidden', !C.hasApplied());
  document.getElementById('full-reset-section').classList.toggle('hidden', !isModified());
}

function renderUndoButton() {
  document.getElementById('undo-btn').classList.toggle('hidden', history.length === 0);
}

// =====================================================================
// RENDER — OUTPUTS
// =====================================================================
function renderOutputs() {
  renderStats();
  renderStatusSummary();
  renderTimeline();
  renderScenarios();
  renderAppliedSummary();
  renderUndoButton();
  renderResetApplied();
}

function render() { renderInputs(); renderOutputs(); }
function update() { renderOutputs(); }

function renderStatusSummary() {
  const start = pickupMin();
  const end = start + C.totalUsage();
  const actualEnd = start + C.elapsed();
  document.getElementById('status-summary').innerHTML = `
    <span class="text-slate-700 font-semibold">${fmtTime(start)}</span>
    <span class="mx-1.5 text-slate-300">→</span>
    <span class="text-slate-700 font-semibold">${fmtTime(end)}</span>
    ${C.isOverflow() ? `<span class="ml-2 text-rose-600 font-semibold">실제 종료 ${fmtTime(actualEnd)}</span>` : ''}
  `;
}

function renderStats() {
  const total = C.totalUsage();
  const travel = C.totalTravel();
  const stay = C.totalStay();
  const remaining = C.remaining();
  const overflow = C.overflow();
  const ctx = computeContext();
  const available = Math.max(0, ctx.autoStayBudget);
  const isTimeSet = ctx.T_now > 0;
  document.getElementById('stats').innerHTML = `
    <div class="bg-white rounded-lg p-4 border border-slate-200">
      <div class="text-[11px] text-slate-500 mb-1">총 이용 시간</div>
      <div class="text-lg font-bold text-slate-900">${fmt(total)}</div>
      ${state.applied.extension > 0 ? `<div class="text-[10px] text-blue-600 mt-0.5">+${fmt(state.applied.extension)} 연장 적용</div>` : `<div class="text-[10px] text-slate-400 mt-0.5">${state.totalHours}시간 패키지</div>`}
    </div>
    <div class="bg-white rounded-lg p-4 border border-slate-200">
      <div class="text-[11px] text-slate-500 mb-1">총 이동 시간</div>
      <div class="text-lg font-bold text-slate-900">${fmt(travel)}</div>
      ${state.applied.returnReduction > 0 ? `<div class="text-[10px] text-amber-600 mt-0.5">복귀 ${fmt(state.applied.returnReduction)} 단축</div>` : `<div class="text-[10px] text-slate-400 mt-0.5">복귀 ${fmt(C.effectiveReturnTravel())} 포함</div>`}
    </div>
    <div class="bg-white rounded-lg p-4 border border-slate-200">
      <div class="text-[11px] text-slate-500 mb-1">${isTimeSet ? '남은 체류 가능 / 실제' : '체류 가능 / 실제'}</div>
      <div class="text-lg font-bold text-slate-900">${fmt(available)} <span class="text-sm text-slate-400 font-normal">/ ${fmt(stay)}</span></div>
      <div class="text-[10px] text-slate-400 mt-0.5">${isTimeSet ? '잔여 idle + 자동 배분 합산' : `${state.visits.length}개 방문지`}</div>
    </div>
    <div class="${overflow > 0 ? 'bg-rose-50 border-rose-200' : 'bg-emerald-50 border-emerald-200'} rounded-lg p-4 border">
      <div class="text-[11px] ${overflow > 0 ? 'text-rose-600' : 'text-emerald-700'} mb-1 font-semibold">${overflow > 0 ? '이용 시간 초과' : '잔여 여유'}</div>
      <div class="text-lg font-bold ${overflow > 0 ? 'text-rose-700' : 'text-emerald-700'}">${fmt(Math.abs(remaining))}</div>
      <div class="text-[10px] ${overflow > 0 ? 'text-rose-500' : 'text-emerald-600'} mt-0.5">${overflow > 0 ? '대처 필요' : '계획 내 진행'}</div>
    </div>
  `;
}

function renderTimeline() {
  const layout = computeLayout();
  const start = pickupMin();
  const baseTotal = C.baseTotal();
  const total = C.totalUsage();
  const nextStart = C.nextBookingStart();
  const buffer = C.availableBuffer();
  const overflow = C.overflow();
  const displayMin = Math.max(nextStart + 60, layout.actualEnd + 30, baseTotal + 90);

  const isTimeShort = layout.ctx.autoChunk < 30 && layout.ctx.autoChunkCount > 0 && layout.ctx.T_now > 0;
  const segHtml = layout.segments.map(seg => renderSegment(seg, displayMin, isTimeShort)).join('');
  const ticksHtml = generateHourTicks(displayMin, start);
  const markersHtml = renderMarkers(layout, displayMin, start);

  document.getElementById('timeline').innerHTML = `
    <div class="relative h-5 mb-0.5">
      <div class="absolute bottom-0 -translate-x-1/2 pointer-events-none z-10"
           style="left: ${Math.max(2, Math.min(98, layout.ctx.T_now/displayMin*100))}%;">
        <div class="bg-orange-500 text-white text-[10px] font-bold px-2 py-0.5 rounded shadow whitespace-nowrap">
          현재 ${fmtTime(start + layout.ctx.T_now)} · 드래그하여 이동
        </div>
      </div>
    </div>

    <div class="relative h-5 mb-1.5">${ticksHtml}</div>

    <div id="timeline-bar" class="relative h-16" data-display-min="${displayMin}">
      <!-- 자원 배경 layer -->
      <div class="absolute inset-x-0 top-0 h-full overflow-hidden rounded-md">
        <!-- 이용 시간 (base) -->
        <div class="absolute top-0 h-full bg-slate-100"
             style="left: 0; width: ${baseTotal/displayMin*100}%;"></div>
        ${state.applied.extension > 0 ? `
          <div class="absolute top-0 h-full bg-blue-100 border-l border-blue-300 border-dashed flex items-center justify-center"
               style="left: ${baseTotal/displayMin*100}%; width: ${state.applied.extension/displayMin*100}%;">
            <span class="text-[9px] font-semibold text-blue-700 truncate px-1">+${fmt(state.applied.extension)} 연장</span>
          </div>
        ` : ''}
        ${buffer > 0 ? `
          <div class="absolute top-0 h-full bg-amber-100 stripe-amber border-l border-amber-300 flex items-center justify-center"
               style="left: ${total/displayMin*100}%; width: ${buffer/displayMin*100}%;">
            <span class="text-[9px] font-semibold text-amber-700 truncate px-1">버퍼 ${fmt(buffer)}</span>
          </div>
        ` : ''}
        <div class="absolute top-0 h-full bg-slate-700 flex items-center"
             style="left: ${nextStart/displayMin*100}%; right: 0;">
          <span class="text-[9px] font-semibold text-slate-200 truncate pl-2">다음 예약 (가상)</span>
        </div>
      </div>

      <!-- 일정 segments overlay -->
      <div class="absolute inset-x-0 top-2 h-12">
        ${segHtml}
      </div>

      <!-- 이용 종료 마커 -->
      <div class="absolute top-0 bottom-0 w-0.5 bg-slate-900 z-20" style="left: ${total/displayMin*100}%"></div>
      <!-- 다음 배차 마커 -->
      <div class="absolute top-0 bottom-0 w-px bg-slate-500 z-10" style="left: ${nextStart/displayMin*100}%"></div>
      ${state.visits.length > 0 && layout.returnStart > 0 && layout.returnStart < displayMin ? `
        <!-- 재탑승 마감 시간 -->
        <div class="absolute top-0 bottom-0 w-px deadline-line z-20"
             style="left: ${layout.returnStart/displayMin*100}%"
             title="재탑승 마감 시간 (= 이용 종료 - 복귀 이동)"></div>
      ` : ''}
      ${overflow > 0 ? `
        <div class="absolute top-0 h-full stripe-rose bg-rose-100/60 z-0 pointer-events-none"
             style="left: ${total/displayMin*100}%; width: ${overflow/displayMin*100}%;"></div>
      ` : ''}

      <!-- 현재 시간 핸들 (드래그 가능) -->
      <div id="current-time-handle" class="current-time-handle absolute z-40"
           style="left: ${Math.max(0, Math.min(100, layout.ctx.T_now/displayMin*100))}%; top: -10px; bottom: -10px; width: 16px; transform: translateX(-50%);"
           data-drag="currenttime"
           title="가상의 현재 시간 — 드래그하여 시점을 변경하세요">
        <div class="current-time-bar absolute top-0 bottom-0 w-0.5 bg-orange-500 left-1/2 -translate-x-1/2"></div>
        <div class="current-time-grip absolute top-0 left-1/2 w-3 h-3 bg-orange-500 rounded-full shadow border-2 border-white transition" style="transform: translateX(-50%);"></div>
      </div>
    </div>

    <div class="relative h-14 mt-3">
      ${markersHtml}
    </div>

    <div class="flex flex-wrap items-center gap-x-4 gap-y-2 mt-4 pt-4 border-t border-slate-100 text-[11px] text-slate-600">
      <div class="flex items-center gap-1.5"><div class="w-3 h-3 bg-blue-500 stripe-blue rounded-sm"></div>이동</div>
      <div class="flex items-center gap-1.5"><div class="w-3 h-3 bg-emerald-500 rounded-sm"></div>실제 체류 (확정)</div>
      <div class="flex items-center gap-1.5"><div class="w-3 h-3 ${isTimeShort ? 'bg-rose-200 border border-rose-400' : 'bg-emerald-200 border border-emerald-300'} rounded-sm"></div>${isTimeShort ? '체류 부족 경고 (30분 미만)' : '체류 가능 (자동 배분)'}</div>
      <div class="flex items-center gap-1.5"><div class="w-3 h-3 bg-emerald-100 border border-emerald-300 rounded-sm"></div>체류 가능 (잔여 idle)</div>
      <div class="flex items-center gap-1.5"><div class="w-px h-3 bg-orange-500"></div>현재 시간</div>
      <div class="flex items-center gap-1.5"><div class="w-3 h-3 bg-slate-100 rounded-sm"></div>이용 시간</div>
      ${state.applied.extension > 0 ? `<div class="flex items-center gap-1.5"><div class="w-3 h-3 bg-blue-100 border border-blue-300 border-dashed rounded-sm"></div>연장 적용</div>` : ''}
      <div class="flex items-center gap-1.5"><div class="w-3 h-3 bg-amber-100 stripe-amber rounded-sm"></div>버퍼</div>
      <div class="flex items-center gap-1.5"><div class="w-3 h-3 bg-slate-700 rounded-sm"></div>다음 예약</div>
      ${state.visits.length > 0 ? `<div class="flex items-center gap-1.5"><div class="w-px h-3 deadline-line"></div>재탑승 마감</div>` : ''}
      ${overflow > 0 ? `<div class="flex items-center gap-1.5"><div class="w-3 h-3 bg-rose-100 stripe-rose rounded-sm"></div>초과</div>` : ''}
    </div>
  `;
}

function renderSegment(seg, displayMin, isTimeShort = false) {
  const left = seg.start / displayMin * 100;
  const width = seg.duration / displayMin * 100;
  if (seg.kind === 'travel') {
    return `<div class="absolute top-0 h-full rounded-sm bg-blue-500 stripe-blue shadow-sm flex items-center justify-center overflow-hidden"
              style="left: ${left}%; width: ${width}%;" title="${seg.label} · ${fmt(seg.duration)}">
              ${width > 4 ? `<span class="text-[9px] font-medium text-white whitespace-nowrap px-1">${fmt(seg.duration)}</span>` : ''}
            </div>`;
  }
  if (seg.kind === 'stay-committed') {
    // 실제 체류 (편집 가능: past 또는 current의 already-stayed)
    const canResize = seg.visitStatus === 'past'; // current의 already는 T_now 드래그로 조절
    return `<div class="stay-block group absolute top-0 h-full rounded-sm bg-emerald-500 shadow-sm overflow-visible"
              style="left: ${left}%; width: ${width}%;"
              data-visit-id="${seg.visitId}" data-visit-status="${seg.visitStatus}"
              title="${seg.label} · ${fmt(seg.duration)}${canResize ? ' (드래그: 이동, 우측 가장자리: 길이 조절)' : ''}">
              <div class="absolute inset-0 ${canResize ? 'cursor-grab active:cursor-grabbing' : 'cursor-default'} rounded-sm flex items-center justify-center overflow-hidden"
                   ${canResize ? 'data-drag="reorder"' : ''}>
                ${width > 5 ? `<span class="text-[10px] font-semibold text-white whitespace-nowrap px-1 pointer-events-none select-none">${seg.visitName}${seg.visitStatus === 'current' ? ' (체류 중)' : ''}</span>` : ''}
              </div>
              <button type="button" data-drag="remove"
                class="absolute -top-2 -right-2 w-4 h-4 rounded-full bg-rose-500 hover:bg-rose-600 text-white text-[11px] leading-none font-bold flex items-center justify-center shadow opacity-0 group-hover:opacity-100 transition z-30"
                title="방문지 제거">×</button>
              ${canResize ? `<div class="absolute right-0 top-0 bottom-0 w-2 cursor-ew-resize bg-emerald-700/0 hover:bg-emerald-700/40 transition z-20"
                   data-drag="resize"
                   title="드래그하여 체류 시간 조절"></div>` : ''}
            </div>`;
  }
  if (seg.kind === 'stay-auto') {
    const autoBg = isTimeShort ? 'bg-rose-200 border-rose-400' : 'bg-emerald-200 border-emerald-300';
    const autoText = isTimeShort ? 'text-rose-900' : 'text-emerald-800';
    const shortLabel = isTimeShort ? ' ⚠' : '';
    return `<div class="stay-block group absolute top-0 h-full rounded-sm ${autoBg.split(' ')[0]} border ${autoBg.split(' ')[1]} shadow-sm overflow-visible"
              style="left: ${left}%; width: ${width}%;"
              data-visit-id="${seg.visitId}" data-visit-status="${seg.visitStatus}"
              title="${seg.label} · ${fmt(seg.duration)} (잔여 체류 가능 시간 자동 배분 · 편집 불가)${isTimeShort ? ' — 30분 미만 경고' : ''}">
              <div class="absolute inset-0 flex items-center justify-center overflow-hidden">
                ${width > 5 ? `<span class="text-[10px] font-semibold ${autoText} whitespace-nowrap px-1 pointer-events-none select-none">${seg.visitName}${seg.visitStatus === 'current' ? ' (잔여)' : ''}${shortLabel}</span>` : ''}
              </div>
              <button type="button" data-drag="remove"
                class="absolute -top-2 -right-2 w-4 h-4 rounded-full bg-rose-500 hover:bg-rose-600 text-white text-[11px] leading-none font-bold flex items-center justify-center shadow opacity-0 group-hover:opacity-100 transition z-30"
                title="방문지 제거">×</button>
            </div>`;
  }
  if (seg.kind === 'idle') {
    return `<div class="absolute top-0 h-full rounded-sm bg-emerald-100 stripe-emerald border border-emerald-300 flex items-center justify-center overflow-hidden"
              style="left: ${left}%; width: ${width}%;" title="체류 가능 시간 (잔여) · ${fmt(seg.duration)}">
              ${width > 6 ? `<span class="text-[10px] font-semibold text-emerald-700 whitespace-nowrap px-1">체류 가능 ${fmt(seg.duration)}</span>` : ''}
            </div>`;
  }
}

function generateHourTicks(displayMin, startMin) {
  const totalHours = Math.ceil(displayMin / 60);
  const ticks = [];
  for (let i = 0; i <= totalHours; i++) {
    const pos = (i * 60) / displayMin * 100;
    if (pos > 100) break;
    ticks.push(`<div class="absolute top-0 -translate-x-1/2" style="left: ${pos}%"><div class="text-[10px] text-slate-400 whitespace-nowrap">${fmtTime(startMin + i * 60)}</div></div>`);
  }
  return ticks.join('');
}

function renderMarkers(layout, displayMin, startMin) {
  const total = C.totalUsage();
  const nextStart = C.nextBookingStart();
  const markers = [{ pos: 0, label: '픽업', time: fmtTime(startMin), kind: 'pickup' }];
  let mc = 0;
  state.visits.forEach((v) => {
    mc += v.travelIn;
    markers.push({ pos: mc, label: v.name, time: fmtTime(startMin + mc), kind: 'visit' });
    mc += v.stay;
  });
  markers.push({
    pos: total,
    label: state.policy1 === 'C' ? '최종 하차' : '최종 복귀',
    time: fmtTime(startMin + total), kind: 'return', primary: true,
  });
  if (nextStart < displayMin) {
    markers.push({ pos: nextStart, label: '다음 배차', time: fmtTime(startMin + nextStart), kind: 'next', subtle: true });
  }
  return markers.map(m => {
    const pos = Math.min(99.5, m.pos / displayMin * 100);
    const tickColor = m.primary ? 'bg-slate-900' : m.kind === 'pickup' ? 'bg-slate-700' : m.subtle ? 'bg-slate-300' : 'bg-emerald-500';
    const labelColor = m.subtle ? 'text-slate-400' : m.primary ? 'font-bold text-slate-900' : 'font-semibold text-slate-700';
    return `<div class="absolute top-0 -translate-x-1/2 text-center" style="left: ${pos}%">
              <div class="w-px h-2 ${tickColor} mx-auto"></div>
              <div class="text-[10px] ${labelColor} mt-0.5 whitespace-nowrap">${m.label}</div>
              <div class="text-[9px] text-slate-400 whitespace-nowrap">${m.time}</div>
            </div>`;
  }).join('');
}

function renderAppliedSummary() {
  const items = [];
  if (state.applied.extension > 0) {
    items.push(`<div class="flex items-center justify-between py-1.5 text-xs"><span class="text-slate-700">이용 시간 연장</span><span class="font-semibold text-blue-700">+${fmt(state.applied.extension)}</span></div>`);
  }
  if (state.applied.returnReduction > 0) {
    items.push(`<div class="flex items-center justify-between py-1.5 text-xs"><span class="text-slate-700">복귀 이동 단축</span><span class="font-semibold text-amber-700">-${fmt(state.applied.returnReduction)}</span></div>`);
  }
  document.getElementById('applied-summary').innerHTML = items.length
    ? `<div class="text-[11px] font-bold text-slate-500 uppercase tracking-wider mb-1.5">적용된 시뮬레이션</div><div class="divide-y divide-slate-100">${items.join('')}</div>`
    : '';
}

// =====================================================================
// SCENARIOS
// =====================================================================
function buildScenarios() {
  const items = [];
  const overflow = C.overflow();
  const isOver = C.isOverflow();
  const remaining = C.remaining();
  const maxBuffer = C.availableBuffer();

  // 조합 불가
  if (C.isCombinationInvalid()) {
    items.push({
      kind: 'result', tone: 'danger',
      title: '조합 불가 — 정책 1-A + 2-A + 3-C',
      desc: '목적지 선택 제한이 없는데 해결 수단(연장, 복귀 지점 변경)이 모두 없어 시스템이 막기만 하고 대안을 줄 수 없는 구조입니다.',
    });
  }

  // 권장 조합
  const combo = state.policy1 + state.policy2 + state.policy3;
  if (combo === 'BBB' && !isOver) {
    items.push({
      kind: 'result', tone: 'success',
      title: '권장 조합 (1-B / 2-B / 3-B)',
      desc: '유연성과 운영 예측성의 균형이 가장 좋은 조합입니다.',
    });
  }

  // === 결과 ===
  if (!isOver) {
    items.push({
      kind: 'result', tone: 'success',
      title: '정시 종료',
      desc: `현재 일정 기준 ${fmtTime(pickupMin() + C.elapsed())}에 모든 일정 완료. ${remaining > 0 ? `이용 종료까지 ${fmt(remaining)} 여유 있음.` : '정확히 정시 종료.'}`,
    });
  } else {
    if (state.policy2 === 'A' && overflow <= 10) {
      items.push({
        kind: 'result', tone: 'amber',
        title: '책임 소재 인정 (정책 2-A 허용 한도)',
        desc: `${fmt(overflow)} 초과는 정책 2-A 허용 한도(10분) 내. 추가 비용 청구 후 일정 완료.`,
      });
    }
    items.push({
      kind: 'result', tone: 'danger',
      title: '재탑승 마감 시간 초과 → 차량 단독 복귀 (기본 결과)',
      desc: `별도 조치 없으면 마지막 방문지에서 ${fmt(overflow)} 지연되어 차량은 단독으로 ${state.policy1 === 'C' ? '차고지' : '복귀 지점'}으로 출발 (승객 노쇼).`,
    });
  }

  // === 정책 2: 시간 연장 ===
  if (state.policy2 === 'B' || state.policy2 === 'C') {
    const canExtMore = state.policy2 === 'C' || state.applied.extension === 0;
    if (canExtMore) {
      const need = isOver ? overflow : 0;
      if (need > 0 && need <= maxBuffer) {
        items.push({
          kind: 'option', tone: 'primary', tag: `정책 2-${state.policy2}`,
          title: `이용 시간 연장 — ${fmt(need)}`,
          desc: `초과분 ${fmt(need)} 만큼 연장하여 일정 완수. 다음 배차까지 ${fmt(maxBuffer)} 여유. 추가 비용 발생.`,
          actionLabel: `${fmt(need)} 연장 적용`,
          action: () => { state.applied.extension += need; render(); },
        });
      } else if (need > 0 && need > maxBuffer) {
        items.push({
          kind: 'result', tone: 'danger',
          title: '연장 한도 초과 (다음 배차 충돌)',
          desc: `필요 연장 ${fmt(need)}이 다음 배차까지 여유(${fmt(maxBuffer)})를 초과합니다. 연장 불가.`,
        });
      } else if (!isOver && maxBuffer > 0) {
        items.push({
          kind: 'option', tone: 'subtle', tag: `정책 2-${state.policy2}`,
          title: `이용 시간 연장 가능 — 최대 ${fmt(maxBuffer)}`,
          desc: `현재는 정시 종료 가능. 필요 시 다음 배차 시점(${fmtTime(pickupMin() + C.nextBookingStart())})까지 ${fmt(maxBuffer)} 연장 가능. 추가 비용 발생.`,
        });
      }
    } else {
      items.push({
        kind: 'result', tone: 'slate',
        title: '연장 1회 사용 완료 (정책 2-B)',
        desc: `이미 ${fmt(state.applied.extension)} 연장 적용. 추가 연장 불가.`,
      });
    }
  } else if (state.policy2 === 'A' && overflow > 10) {
    items.push({
      kind: 'result', tone: 'danger',
      title: '연장 불가 (정책 2-A)',
      desc: '정책 2-A에서는 승객 책임의 시간 연장 불가 (10분 한도 초과).',
    });
  }

  // === 정책 1 ===
  if (state.policy1 === 'B' && state.applied.returnReduction === 0) {
    const reduction = Math.min(isOver ? overflow : state.travelToReturn, state.travelToReturn);
    if (reduction > 0) {
      const newReturnTravel = state.travelToReturn - reduction;
      items.push({
        kind: 'option', tone: isOver ? 'primary' : 'subtle', tag: '정책 1-B',
        title: `잔여 시간 내 도달 가능한 가까운 복귀 지점으로 변경`,
        desc: `현 시점 기준 도달 가능한 가까운 복귀지로 변경 (복귀 이동 ${fmt(state.travelToReturn)} → ${fmt(newReturnTravel)}). 외곽 변경 시 추가 비용.`,
        actionLabel: `가까운 복귀지로 변경 (이동 ${fmt(newReturnTravel)})`,
        action: () => { state.applied.returnReduction = reduction; render(); },
      });
    }
  }
  if (state.policy1 === 'C' && state.applied.returnReduction < state.travelToReturn) {
    items.push({
      kind: 'option', tone: isOver ? 'primary' : 'subtle', tag: '정책 1-C',
      title: '현재 위치에서 종료 (자율 하차)',
      desc: '복귀 지점 개념 없음. 마지막 위치 = 최종 하차 지점. 외곽 하차 시 추가 비용.',
      actionLabel: '복귀 이동 제거',
      action: () => { state.applied.returnReduction = state.travelToReturn; render(); },
    });
  }
  if (state.policy1 === 'A' && isOver) {
    items.push({
      kind: 'result', tone: 'slate',
      title: '복귀 지점 변경 불가 (정책 1-A)',
      desc: '정책 1-A에서는 이용 중 복귀 지점 변경 불가. 시간 연장 또는 중도 하차 외 대안 없음.',
    });
  }

  // === 정책 3 ===
  if (state.policy3 === 'B' && state.visits.length > 1 && isOver) {
    const last = state.visits[state.visits.length - 1];
    const saved = last.travelIn + last.stay;
    items.push({
      kind: 'option', tone: 'primary', tag: '정책 3-B',
      title: `방문지 취소 — ${last.name}`,
      desc: `${last.name} 일정 제거하여 ${fmt(saved)} 절약. 잔여 방문지로 진행.`,
      actionLabel: '취소',
      action: () => { state.visits.pop(); render(); },
    });
  }
  if (state.policy3 === 'A' && isOver) {
    items.push({
      kind: 'result', tone: 'slate',
      title: '방문지 수정 불가 (정책 3-A)',
      desc: '정책 3-A에서는 이용 중 방문지 수정 불가.',
    });
  }
  if (state.policy3 === 'C') {
    items.push({
      kind: 'option', tone: 'subtle', tag: '정책 3-C',
      title: '수시 입력 — 다음 목적지 자유 선택',
      desc: '예약 시 사전 확정 없음. 이용 중 북마크/검색으로 다음 목적지 선택. 복귀 시간 부족 시 연장/복귀 변경 옵션 제시.',
    });
  }

  // === 체류 시간 부족 (30분 미만): 가까운 위치로 변경 ===
  const ctxShort = computeContext();
  const isShortTime = ctxShort.autoChunk < 30 && ctxShort.autoChunkCount > 0 && ctxShort.T_now > 0;
  if (isShortTime) {
    const firstFuture = ctxShort.visits.find(v => v.status === 'future');
    if (firstFuture) {
      const neededBudget = 30 * ctxShort.autoChunkCount;
      const shortage = neededBudget - Math.max(0, ctxShort.autoStayBudget);
      const possibleReduction = Math.min(Math.max(0, shortage), firstFuture.travelIn);
      const newTravelIn = firstFuture.travelIn - possibleReduction;
      const newAutoChunk = Math.max(0, Math.round((ctxShort.autoStayBudget + possibleReduction) / ctxShort.autoChunkCount));
      if (state.policy3 === 'B' || state.policy3 === 'C') {
        items.push({
          kind: 'option', tone: 'primary', tag: `정책 3-${state.policy3}`,
          title: `가까운 위치로 변경 — ${firstFuture.name}`,
          desc: `${firstFuture.name}을(를) 더 가까운 곳으로 변경하면 이동 시간 ${fmt(firstFuture.travelIn)} → ${fmt(newTravelIn)}으로 단축, 방문지별 체류 가능 시간 약 ${fmt(newAutoChunk)} 확보됩니다.`,
          actionLabel: `가까운 위치로 변경 (이동 ${fmt(newTravelIn)})`,
          action: () => {
            const v = state.visits.find(x => x.id === firstFuture.id);
            if (v) v.travelIn = Math.max(0, newTravelIn);
            render();
          },
        });
        const afterDeleteBudget = ctxShort.autoStayBudget + firstFuture.travelIn;
        const afterDeleteCount = ctxShort.autoChunkCount - 1;
        const afterDeleteChunk = afterDeleteCount > 0 ? Math.round(afterDeleteBudget / afterDeleteCount) : afterDeleteBudget;
        items.push({
          kind: 'option', tone: 'rose', tag: `정책 3-${state.policy3}`,
          title: `방문지 삭제 — ${firstFuture.name}`,
          desc: `${firstFuture.name} 방문을 취소하면 이동 시간 ${fmt(firstFuture.travelIn)} 절약${afterDeleteCount > 0 ? `, 나머지 방문지별 체류 시간 약 ${fmt(afterDeleteChunk)} 확보됩니다` : '로 남은 시간을 복귀에 여유 있게 활용합니다'}.`,
          actionLabel: `${firstFuture.name} 방문 취소`,
          action: () => {
            state.visits = state.visits.filter(v => v.id !== firstFuture.id);
            render();
          },
        });
      } else if (state.policy3 === 'A') {
        items.push({
          kind: 'result', tone: 'slate',
          title: '방문지 변경 불가 (정책 3-A)',
          desc: `현재 체류 가능 시간이 약 ${fmt(Math.round(ctxShort.autoChunk))}에 불과하지만, 정책 3-A에서는 이용 중 방문지 변경 불가합니다. 시간 연장 또는 하차를 검토하세요.`,
        });
      }
    }
  }

  // === 공통: 중도 하차 ===
  if (state.visits.length > 0) {
    items.push({
      kind: 'option', tone: isOver ? 'rose' : 'subtle', tag: '공통',
      title: '중도 최종 하차 (조기 이용 종료)',
      desc: `현재 위치에서 하차하여 서비스 종료. 차량은 단독으로 ${state.policy1 === 'C' ? '차고지' : '복귀 지점'}으로 이동. 잔여 시간·일정 소멸.`,
      actionLabel: '지금 하차하기',
      action: () => earlyEndSimulation(),
    });
  }

  // === 기조 혼재 ===
  if (state.policy1 === 'A' && state.policy2 === 'C') {
    items.push({
      kind: 'result', tone: 'amber',
      title: '기조 혼재 — 1-A × 2-C',
      desc: '복귀 지점 고정 + 시간 자유 연장. 렌트카 모델과 유사. 운영 가능하나 규칙이 엇갈립니다.',
    });
  }
  if (state.policy1 === 'C' && state.policy2 === 'A') {
    items.push({
      kind: 'result', tone: 'amber',
      title: '기조 혼재 — 1-C × 2-A',
      desc: '복귀 지점 개념 없음 + 시간 연장 불가. 시간 종료 시 그 자리에서 서비스 종료. 운영 가능하나 규칙이 엇갈립니다.',
    });
  }

  return items;
}

function renderScenarios() {
  const items = buildScenarios();
  const results = items.filter(it => it.kind === 'result');
  const options = items.filter(it => it.kind === 'option');

  const resultsEl = document.getElementById('scenarios-results');
  const optionsEl = document.getElementById('scenarios-options');

  resultsEl.innerHTML = results.length
    ? results.map((it, idx) => renderScenarioItem(it, `r-${idx}`)).join('')
    : `<div class="text-xs text-slate-400 text-center py-6 border border-dashed border-slate-200 rounded-md">결과 없음</div>`;
  optionsEl.innerHTML = options.length
    ? options.map((it, idx) => renderScenarioItem(it, `o-${idx}`)).join('')
    : `<div class="text-xs text-slate-400 text-center py-6 border border-dashed border-slate-200 rounded-md">선택지 없음</div>`;

  // bind action buttons
  const allItems = { ...Object.fromEntries(results.map((it, i) => [`r-${i}`, it])), ...Object.fromEntries(options.map((it, i) => [`o-${i}`, it])) };
  document.querySelectorAll('#scenarios-results button[data-idx], #scenarios-options button[data-idx]').forEach(btn => {
    const key = btn.dataset.idx;
    const it = allItems[key];
    if (it && it.action) {
      btn.addEventListener('click', () => {
        pushHistory();
        it.action();
      });
    }
  });
}

function renderScenarioItem(item, key) {
  const kindLabel = item.kind === 'result' ? '결과' : '선택지';
  const kindColor = item.kind === 'result' ? 'bg-slate-200 text-slate-700' : 'bg-blue-100 text-blue-700';
  const toneStyles = {
    success: 'border-emerald-200 bg-emerald-50',
    danger: 'border-rose-200 bg-rose-50',
    amber: 'border-amber-200 bg-amber-50',
    primary: 'border-blue-200 bg-blue-50',
    rose: 'border-rose-200 bg-white',
    subtle: 'border-slate-200 bg-white',
    slate: 'border-slate-200 bg-slate-50',
  };
  const toneClass = toneStyles[item.tone] || toneStyles.subtle;
  return `
    <div class="border ${toneClass} rounded-md p-3">
      <div class="flex items-start justify-between gap-2 mb-1">
        <div class="text-sm font-semibold text-slate-900 leading-snug">${item.title}</div>
        <div class="flex items-center gap-1 flex-shrink-0">
          ${item.tag ? `<span class="text-[9px] font-bold uppercase tracking-wider px-1.5 py-0.5 rounded bg-slate-200 text-slate-600">${item.tag}</span>` : ''}
          <span class="text-[9px] font-bold uppercase tracking-wider px-1.5 py-0.5 rounded ${kindColor}">${kindLabel}</span>
        </div>
      </div>
      <div class="text-[12px] text-slate-700 leading-relaxed">${item.desc}</div>
      ${item.action && item.actionLabel ? `
        <button data-idx="${key}" class="mt-2 px-2.5 py-1 text-[11px] font-semibold bg-slate-900 text-white hover:bg-blue-600 rounded transition">
          ${item.actionLabel}
        </button>
      ` : ''}
    </div>
  `;
}

function earlyEndSimulation() {
  // 현재 시간 기준으로 일정을 절단. 과거 방문지는 유지, 현재 방문지는 이미 체류한 시간만큼 절단, 미래 방문지는 제거.
  const ctx = computeContext();
  const newVisits = [];
  for (const v of ctx.visits) {
    if (v.status === 'past') {
      newVisits.push({ id: v.id, name: v.name, travelIn: v.travelIn, stay: v.stay });
    } else if (v.status === 'current') {
      newVisits.push({ id: v.id, name: v.name, travelIn: v.travelIn, stay: Math.max(1, v.alreadyStayed) });
      break;
    } else {
      break;
    }
  }
  state.visits = newVisits;
  state.applied.returnReduction = state.travelToReturn;
  render();
}

// =====================================================================
// DRAG (timeline interactions)
// =====================================================================
let dragState = null;

function getTimelineMinPerPx() {
  const bar = document.getElementById('timeline-bar');
  if (!bar) return 1;
  const rect = bar.getBoundingClientRect();
  const displayMin = parseFloat(bar.dataset.displayMin) || 1;
  return displayMin / Math.max(1, rect.width);
}

function onTimelineMouseDown(e) {
  const handle = e.target.closest('[data-drag]');
  if (!handle) return;
  const dragType = handle.dataset.drag;
  if (dragType === 'remove') return;

  e.preventDefault();

  if (dragType === 'currenttime') {
    pushHistory();
    dragState = { type: 'currenttime', startX: e.clientX, startT: state.currentTimeMin, minPerPx: getTimelineMinPerPx() };
    document.addEventListener('mousemove', onDragMove);
    document.addEventListener('mouseup', onDragEnd);
    return;
  }

  const segEl = handle.closest('[data-visit-id]');
  if (!segEl) return;
  const visitId = parseInt(segEl.dataset.visitId);
  const visit = state.visits.find(v => v.id === visitId);
  if (!visit) return;

  pushHistory();

  if (dragType === 'resize') {
    dragState = { type: 'resize', visitId, startX: e.clientX, startStay: visit.stay, startCurrentTime: state.currentTimeMin, minPerPx: getTimelineMinPerPx() };
  } else if (dragType === 'reorder') {
    dragState = { type: 'reorder', visitId, startX: e.clientX };
    segEl.classList.add('is-dragging');
  }

  document.addEventListener('mousemove', onDragMove);
  document.addEventListener('mouseup', onDragEnd);
}

function onDragMove(e) {
  if (!dragState) return;

  if (dragState.type === 'currenttime') {
    const deltaPx = e.clientX - dragState.startX;
    const deltaMin = Math.round(deltaPx * dragState.minPerPx / 5) * 5;
    const newT = Math.max(0, Math.min(C.totalUsage(), dragState.startT + deltaMin));
    state.currentTimeMin = newT;
    update();
    return;
  }

  if (dragState.type === 'resize') {
    const deltaPx = e.clientX - dragState.startX;
    const deltaMin = Math.round(deltaPx * dragState.minPerPx / 5) * 5;
    const visit = state.visits.find(v => v.id === dragState.visitId);
    if (visit) {
      const newStay = Math.max(0, Math.min(600, dragState.startStay + deltaMin));
      const stayDelta = newStay - dragState.startStay;
      visit.stay = newStay;
      state.currentTimeMin = Math.max(0, Math.min(C.totalUsage(), dragState.startCurrentTime + stayDelta));
      update();
    }
  } else if (dragState.type === 'reorder') {
    const fromIdx = state.visits.findIndex(v => v.id === dragState.visitId);
    if (fromIdx === -1) return;

    const allStayEls = document.querySelectorAll('#timeline-bar [data-visit-id]');
    for (const el of allStayEls) {
      const id = parseInt(el.dataset.visitId);
      if (id === dragState.visitId) continue;
      const otherIdx = state.visits.findIndex(v => v.id === id);
      if (otherIdx === -1) continue;
      const rect = el.getBoundingClientRect();
      const mid = (rect.left + rect.right) / 2;
      if (otherIdx === fromIdx + 1 && e.clientX > mid) {
        [state.visits[fromIdx], state.visits[otherIdx]] = [state.visits[otherIdx], state.visits[fromIdx]];
        update();
        return;
      }
      if (otherIdx === fromIdx - 1 && e.clientX < mid) {
        [state.visits[fromIdx], state.visits[otherIdx]] = [state.visits[otherIdx], state.visits[fromIdx]];
        update();
        return;
      }
    }
  }
}

function onDragEnd() {
  if (!dragState) return;
  document.removeEventListener('mousemove', onDragMove);
  document.removeEventListener('mouseup', onDragEnd);
  document.querySelectorAll('.stay-block.is-dragging').forEach(el => el.classList.remove('is-dragging'));
  dragState = null;
  render();
}

function onTimelineClick(e) {
  const handle = e.target.closest('button[data-drag="remove"]');
  if (!handle) return;
  const segEl = handle.closest('[data-visit-id]');
  if (!segEl) return;
  const visitId = parseInt(segEl.dataset.visitId);
  pushHistory();
  state.visits = state.visits.filter(v => v.id !== visitId);
  render();
}

// =====================================================================
// STEPPER CLICKS
// =====================================================================
function onStepperClick(e) {
  const btn = e.target.closest('button[data-stepper]');
  if (!btn) return;
  const action = btn.dataset.action;
  const id = btn.dataset.id;
  const type = btn.dataset.stepper;
  const visit = id != null ? state.visits.find(v => v.id == id) : null;

  let curVal = 0;
  if (action === 'return-travel') curVal = state.travelToReturn;
  else if (action === 'buffer') curVal = state.bufferMin;
  else if (action === 'visit-stay' && visit) curVal = visit.stay;
  else if (action === 'visit-travel' && visit) curVal = visit.travelIn;

  let newVal;
  if (type === 'reset') {
    newVal = parseInt(btn.dataset.default) || 0;
  } else {
    const step = parseInt(btn.dataset.step) || 30;
    newVal = curVal + (type === 'inc' ? step : -step);
  }

  if (action === 'return-travel') {
    state.travelToReturn = clampInt(newVal, 0, 240);
    state.applied.returnReduction = 0;
  } else if (action === 'buffer') {
    state.bufferMin = clampInt(newVal, 0, 240);
  } else if (action === 'visit-stay' && visit) {
    const ctx = computeContext();
    const visitCtx = ctx.visits.find(vc => vc.id === visit.id);
    const oldStay = visit.stay;
    visit.stay = clampInt(newVal, 0, 600);
    if (visitCtx && visitCtx.status === 'past') {
      const delta = visit.stay - oldStay;
      state.currentTimeMin = Math.max(0, Math.min(C.totalUsage(), state.currentTimeMin + delta));
    }
  } else if (action === 'visit-travel' && visit) {
    visit.travelIn = clampInt(newVal, 0, 240);
  }
  render();
}

// =====================================================================
// EVENTS
// =====================================================================
function resetApplied() {
  state.applied.extension = 0;
  state.applied.returnReduction = 0;
}

function bindEvents() {
  // 이용 시간
  document.getElementById('hours-buttons').addEventListener('click', e => {
    const btn = e.target.closest('button[data-hours]');
    if (!btn) return;
    state.totalHours = parseInt(btn.dataset.hours);
    resetApplied();
    render();
  });

  // 정책
  document.getElementById('policies').addEventListener('click', e => {
    const btn = e.target.closest('button[data-policy]');
    if (!btn) return;
    state['policy' + btn.dataset.policy] = btn.dataset.option;
    resetApplied();
    render();
  });

  // 픽업/복귀/버퍼 — input 이벤트는 update만 (포커스 유지)
  document.getElementById('trip-config').addEventListener('input', e => {
    const action = e.target.dataset.action;
    if (!action) return;
    if (action === 'pickup-time') {
      const v = e.target.value;
      if (v) {
        const [h, m] = v.split(':').map(Number);
        state.pickup = { h: h || 0, m: m || 0 };
      }
    } else if (action === 'return-travel') {
      state.travelToReturn = clampInt(e.target.value, 0, 240);
      state.applied.returnReduction = 0;
    } else if (action === 'buffer') {
      state.bufferMin = clampInt(e.target.value, 0, 240);
    }
    update();
  });

  // 방문지 입력 — input 이벤트는 update만
  document.getElementById('visits-list').addEventListener('input', e => {
    const action = e.target.dataset.action;
    const id = parseInt(e.target.dataset.id);
    const v = state.visits.find(x => x.id === id);
    if (!v || !action) return;
    if (action === 'visit-name') v.name = e.target.value;
    else if (action === 'visit-travel') v.travelIn = clampInt(e.target.value, 0, 240);
    else if (action === 'visit-stay') {
      const ctx = computeContext();
      const visitCtx = ctx.visits.find(vc => vc.id === v.id);
      const oldStay = v.stay;
      v.stay = clampInt(e.target.value, 0, 600);
      if (visitCtx && visitCtx.status === 'past') {
        const delta = v.stay - oldStay;
        state.currentTimeMin = Math.max(0, Math.min(C.totalUsage(), state.currentTimeMin + delta));
      }
    }
    update();
  });

  // 방문지 삭제
  document.getElementById('visits-list').addEventListener('click', e => {
    const btn = e.target.closest('button[data-action="remove-visit"]');
    if (!btn) return;
    const id = parseInt(btn.dataset.id);
    state.visits = state.visits.filter(v => v.id !== id);
    render();
  });

  // 방문지 추가
  document.getElementById('add-visit').addEventListener('click', () => {
    const letter = String.fromCharCode(65 + state.visits.length);
    state.visits.push({ id: visitIdCounter++, name: `방문지 ${letter}`, stay: 60, travelIn: 30 });
    render();
  });

  // 시뮬레이션 초기화
  document.getElementById('reset-applied').addEventListener('click', () => {
    pushHistory();
    resetApplied();
    render();
  });

  // 풀 리셋
  document.getElementById('full-reset').addEventListener('click', () => {
    if (confirm('모든 입력값을 기본값으로 되돌립니다. 계속할까요? (실행 취소 가능)')) {
      fullReset();
    }
  });

  // 실행 취소
  document.getElementById('undo-btn').addEventListener('click', undo);

  // Stepper 버튼
  document.getElementById('trip-config').addEventListener('click', onStepperClick);
  document.getElementById('visits-list').addEventListener('click', onStepperClick);

  // 타임라인 드래그
  const tl = document.getElementById('timeline');
  tl.addEventListener('mousedown', onTimelineMouseDown);
  tl.addEventListener('click', onTimelineClick);
}

// =====================================================================
// INIT
// =====================================================================
document.addEventListener('DOMContentLoaded', () => {
  bindEvents();
  render();
});
