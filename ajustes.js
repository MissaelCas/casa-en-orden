// Solicitudes y ajustes manuales del calendario familiar.
function askStyledDecision(title, message, options = {}) {
  return new Promise(resolve => {
    const previous = modal;
    modal = {type:'styled-decision', data:{title, message, options, previous, resolve}};
    render();
  });
}

window.finishStyledDecision = confirmed => {
  if (modal?.type !== 'styled-decision') return;
  const data = modal.data;
  const reason = document.getElementById('decision-reason')?.value.trim() || '';
  if (confirmed && data.options.reason && !reason) return showToast('Escribe un motivo para continuar.', 'warning');
  modal = data.previous; data.resolve({confirmed, reason}); render();
};

function renderStyledDecision(data) {
  return `<div class="fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-sm flex items-center justify-center p-4" onclick="finishStyledDecision(false)">
    <form onsubmit="event.preventDefault(); finishStyledDecision(true)" onclick="event.stopPropagation()" class="bg-white rounded-3xl p-6 w-full max-w-md shadow-xl space-y-4">
      <div><p class="text-xs font-bold text-teal-700 uppercase">Confirmación</p>
        <h3 class="text-xl font-extrabold text-slate-900">${escapeHtml(data.title)}</h3></div>
      <p class="text-sm text-slate-600 whitespace-pre-line">${escapeHtml(data.message)}</p>
      ${data.options.reason ? '<label class="block text-xs font-bold">Motivo<textarea id="decision-reason" maxlength="240" required class="block w-full border rounded-xl p-3 mt-1"></textarea></label>' : ''}
      <div class="flex gap-2">
        <button type="button" onclick="finishStyledDecision(false)" class="flex-1 bg-slate-100 rounded-xl p-2.5 text-sm font-bold">Cancelar</button>
        <button type="submit" class="flex-1 bg-teal-700 text-white rounded-xl p-2.5 text-sm font-bold">${escapeHtml(data.options.label || 'Confirmar')}</button>
      </div>
    </form></div>`;
}

function nextLocalMidnight(at = Date.now()) {
  const d = new Date(at);
  d.setHours(24, 0, 0, 0);
  return d.toISOString();
}

function scheduledDebtAmount(o) {
  return o?.settlementStatus === 'scheduled' ? wholeAmount(o.scheduledAmount) : 0;
}

function cancelScheduledDebt(o, requested) {
  const amount = Math.min(scheduledDebtAmount(o), wholeAmount(requested));
  if (!amount) return 0;
  o.scheduledAmount -= amount;
  if (!o.scheduledAmount) o.settlementStatus = 'cancelled';
  return amount;
}

function settleDailyMoney(now = Date.now()) {
  let changed = 0;
  for (const o of appState.obligations) {
    if (o.settlementStatus !== 'scheduled' || Date.parse(o.settleAt) > now) continue;
    const amount = scheduledDebtAmount(o);
    o.settlementStatus = 'settled'; o.amount = amount;
    const offset = Math.min(getBalance(o.debtorId), amount);
    o.paid = offset;
    if (offset) {
      appState.balances[o.debtorId] = getBalance(o.debtorId) - offset;
      appState.balances[o.beneficiaryId] = getBalance(o.beneficiaryId) + offset;
      addMovement(o.debtorId, 'auto_deduct', -offset, 'Cierre diario: ' + o.reason, o.beneficiaryId, null, o.id + '-offset', o.settleAt);
      addMovement(o.beneficiaryId, 'earning', offset, 'Cierre diario: ' + o.reason, o.debtorId, null, o.id + '-credit', o.settleAt);
    }
    if (amount > offset) addMovement(o.debtorId, 'debt', amount - offset, 'Cierre diario: ' + o.reason, o.beneficiaryId, null, o.id + '-debt', o.settleAt);
    changed++;
  }
  for (const p of appState.pendingTransfers) {
    if (p.status !== 'scheduled' || Date.parse(p.settleAt) > now) continue;
    const applied = applyPersonalPayment(p.debtorId, p.beneficiaryId, p.receivedAmount, p.method || 'transfer', p.proof);
    p.appliedAmount = applied;
    p.status = applied === 0 ? 'rejected' : applied < p.amount ? 'partial' : 'approved';
    changed++;
  }
  for (const entry of appState.dailyRewards || []) {
    if (entry.status !== 'scheduled' || Date.parse(entry.settleAt) > now) continue;
    entry.status = 'settled';
    appState.balances[entry.personId] = getBalance(entry.personId) + entry.amount;
    addMovement(entry.personId, 'earning', entry.amount, entry.reason, entry.relatedPersonId || null, null, entry.id + '-reward', entry.settleAt);
    changed++;
  }
  return changed;
}

function queueDailyReward(personId, amount, reason, relatedPersonId, key, at = Date.now()) {
  amount = wholeAmount(amount);
  if (!amount) return;
  if (!appState.dailyRewards) appState.dailyRewards = [];
  if (appState.dailyRewards.some(r => r.id === key)) return;
  appState.dailyRewards.push({ id:key, personId, amount, reason, relatedPersonId,
    status:'scheduled', settleAt:nextLocalMidnight(at) });
}

function availablePaymentDebt(payer, recipient) {
  const due = getDebtBreakdownByBeneficiary(payer)[recipient] || 0;
  const reserved = appState.pendingTransfers.filter(p => p.status === 'scheduled' &&
    p.debtorId === payer && p.beneficiaryId === recipient).reduce((s,p) => s + (p.receivedAmount || 0), 0);
  return Math.max(0, due - reserved);
}

function renderDailyCloseInfo(pid) {
  const charges = appState.obligations.filter(o => o.debtorId === pid).reduce((s,o) => s + scheduledDebtAmount(o), 0);
  const incoming = appState.obligations.filter(o => o.beneficiaryId === pid).reduce((s,o) => s + scheduledDebtAmount(o), 0);
  const payments = appState.pendingTransfers.filter(p => p.status === 'scheduled' &&
    (p.debtorId === pid || p.beneficiaryId === pid)).reduce((s,p) => s + (p.receivedAmount || 0), 0);
  return charges || payments || incoming ? `<div class="bg-amber-50 border border-amber-200 rounded-xl p-3 text-xs text-amber-900">
    Cierre de medianoche · Cargos propios ${fmtMoney(charges)} · Cargos a favor ${fmtMoney(incoming)} · Pagos por aplicar ${fmtMoney(payments)}.
  </div>` : '';
}

window.adminAdjustBoardPosition = async e => {
  e.preventDefault();
  if (!isSupervisor(currentUserId)) return;
  const f = new FormData(e.target), pid = String(f.get('person') || '');
  const position = Number(f.get('position')), reason = String(f.get('reason') || '').trim();
  const game = appState.boardGame, player = game.players[pid];
  if (!player || !Number.isInteger(position) || position < 1 || position >= BOARD_FINISH || !reason)
    return showToast('Revisa la casilla y el motivo.', 'warning');
  if (game.winnerId === pid) return showToast('La ronda ya terminó. Conserva su resultado.', 'warning');
  const decision = await askStyledDecision('Ajustar ficha', getPersonName(pid) + ' pasará de la casilla ' + player.position +
    ' a la ' + position + '. Sus puntos y victorias se conservan.');
  if (!decision.confirmed) return;
  const from = player.position; player.position = position;
  game.recent.unshift({id:'adjust-' + Date.now() + '-' + pid, userId:pid, from, to:position, landing:position, kind:'adjustment', round:game.round});
  game.recent = game.recent.slice(0,12);
  logAdminAdjustment('board_position', {personId:pid}, reason);
  safeSave(); render(); showToast('Ficha ajustada.');
};

function renderBoardAdjustment(pid) {
  const player = appState.boardGame.players[pid];
  if (!player) return '';
  return `<details class="bg-white border rounded-2xl p-3">
    <summary class="cursor-pointer text-sm font-bold">Juego · ajustar ficha</summary>
    <form onsubmit="adminAdjustBoardPosition(event)" class="space-y-2 mt-3 text-xs">
      <input type="hidden" name="person" value="${pid}" />
      <label class="block font-bold">Casilla actual · ${player.position}
        <input name="position" type="number" min="1" max="${BOARD_FINISH - 1}" value="${player.position}" required class="block w-full border rounded-lg p-2" />
      </label>
      <input name="reason" required placeholder="Motivo del ajuste" class="w-full border rounded-lg p-2" />
      <button class="bg-teal-700 text-white rounded-lg px-3 py-2 font-bold">Revisar ajuste</button>
    </form>
  </details>`;
}

function releaseExpiredTask(t) {
  const deadline = taskDueTimestamp(t);
  if (t.extraDate && t.isExtra) {
    t.status = 'overdue';
    if (t.assigneeId && !['mama','amisadai'].includes(t.assigneeId)) {
      const amount = taskFailureCost(t);
      createDebtWithAutoOffset(t.assigneeId,'mama',amount,'Extra no realizada: ' + t.title,t.title,t.id,deadline);
    }
    appState.missedLog.unshift({id:'extra-missed-' + t.id,taskTitle:t.title,day:t.day,
      dueTime:t.dueTime,personId:t.assigneeId,note:'Extra encargada sin realizar',at:new Date(deadline).toISOString()});
    return;
  }
  if (t.isWildcard) {
    t.status = 'excused'; t.excusedReason = 'Comodín opcional sin completar';
    return;
  }
  if (t.fromDeserterId) {
    t.status = 'failed_pool';
    t.closedReason = 'El rescate no se completó';
    return;
  }
  const owner = t.assigneeId;
  if (!owner) return;
  const charge = t.reopenedUntil && t.reactivationCharge != null ? wholeAmount(t.reactivationCharge) : taskFailureCost(t);
  recordBoardSetback(t);
  const res = createDebtWithAutoOffset(owner, 'mama', charge, 'Tarea sin realizar: ' + t.title, t.title, t.id, deadline);
  const record = { id:'rel-auto-' + t.id + '-' + deadline, taskId:t.id, personId:owner,
    obligationId:res.obligationId || null, amount:charge, kind:'automatic', status:'released',
    weekStart:t.previousWeekStart || appState.weekStartDate, createdAt:new Date(deadline).toISOString() };
  appState.releaseRecords.unshift(record);
  t.fromDeserterId = owner; t.assigneeId = null; t.status = 'open_pool'; t.bountyAmount = charge;
  t.autoReleased = true; t.poolClosesAt = nextLocalMidnight(deadline); t.reopenedUntil = null;
  addNotification(owner, 'schedule', 'Tarea liberada automáticamente',
    t.title + ' pasó a Libres. El cargo se procesa en el cierre diario.', t.id, 'release-' + t.id + '-' + deadline);
}

function closeUnclaimedTask(t) {
  if (t.status !== 'open_pool') return false;
  t.status = 'failed_pool'; t.closedReason = 'Nadie completó la tarea';
  // El cargo de la persona original ya está registrado o programado.
  const cutoff = t.poolClosesAt || nextLocalMidnight(taskDueTimestamp(t));
  appState.missedLog.unshift({id:'pool-close-' + cutoff + '-' + t.id, taskTitle:t.title,
    day:t.day, dueTime:t.dueTime, personId:t.fromDeserterId, note:'Cierre diario · nadie realizó la tarea', at:cutoff});
  return true;
}

window.openPoolResolution = id => {
  if (!isSupervisor(currentUserId)) return;
  const t = appState.tasks.find(x => x.id === id);
  if (!t || t.status !== 'open_pool') return;
  modal = {type:'pool-resolution', data:{id}}; render();
};

window.resolvePoolTask = async (id, action) => {
  if (!isSupervisor(currentUserId)) return;
  const t = appState.tasks.find(x => x.id === id && x.status === 'open_pool');
  if (!t || !['close','archive'].includes(action)) return;
  const linked = findReleaseRecord(t);
  const hasDebt = appState.obligations.some(o => o.id === linked.obligationId);
  const decision = await askStyledDecision(action === 'archive' ? 'Archivar tarea' : 'Cerrar tarea',
    action === 'archive' ? (hasDebt ? 'Se retirará de Libres y se cancelará el cargo pendiente. Los pagos anteriores se conservan.' :
      'Se retirará de Libres. No se identificó el cargo original, por lo que se conservarán los movimientos existentes.') :
      'Se marcará que nadie realizó la tarea. Se conservará el cargo para Mamá.', {label:'Confirmar cierre'});
  if (!decision.confirmed || t.status !== 'open_pool') return;
  if (action === 'archive') {
    const record = findReleaseRecord(t);
    const debt = appState.obligations.find(o => o.id === record.obligationId);
    if (appState.pendingTransfers.some(p => p.debtorId === record.personId && ['pending','scheduled'].includes(p.status)))
      return showToast('Resuelve primero los pagos pendientes de este perfil.', 'warning');
    if (debt) {
      const cancelled = cancelScheduledDebt(debt, record.amount);
      const forgiven = Math.min(record.amount - cancelled, obligationRemaining(debt));
      if (forgiven) debt.forgiven = (Number(debt.forgiven) || 0) + forgiven;
    }
    record.status = 'archived'; t.status = 'excused'; t.excusedReason = 'Archivada por supervisión';
  } else closeUnclaimedTask(t);
  logAdminAdjustment('pool_closed', {taskId:t.id, personId:t.fromDeserterId, title:t.title},
    action === 'archive' ? 'Archivada sin cargo pendiente' : 'Nadie realizó la tarea');
  modal = null; safeSave(); render(); showToast(action === 'archive' ? 'Tarea archivada.' : 'Tarea cerrada.');
};

function renderPoolResolution(id) {
  const t = appState.tasks.find(x => x.id === id && x.status === 'open_pool');
  if (!t || !isSupervisor(currentUserId)) return '';
  return `<div class="fixed inset-0 z-50 bg-slate-900/50 flex items-center justify-center p-4" onclick="closeModal()">
    <div class="bg-white rounded-3xl p-6 w-full max-w-md shadow-xl space-y-3" onclick="event.stopPropagation()">
      <h3 class="text-lg font-extrabold">Resolver tarea libre</h3>
      <p class="text-sm text-slate-600">${escapeHtml(t.title)} · ${escapeHtml(getPersonName(t.fromDeserterId))}</p>
      <button onclick="resolvePoolTask('${id}','close')" class="w-full text-left rounded-xl bg-amber-50 border border-amber-200 p-3">
        <strong class="text-sm">Nadie la hizo</strong><span class="block text-xs text-slate-600">Cierra la tarea y conserva el cargo para Mamá.</span>
      </button>
      <button onclick="resolvePoolTask('${id}','archive')" class="w-full text-left rounded-xl bg-teal-50 border border-teal-200 p-3">
        <strong class="text-sm">Archivar sin cargo pendiente</strong><span class="block text-xs text-slate-600">Retira la tarea de Libres y cancela o condona su cargo pendiente. Conserva pagos anteriores.</span>
      </button>
      <button onclick="closeModal()" class="w-full bg-slate-100 rounded-xl p-2 text-sm font-bold">Cancelar</button>
    </div></div>`;
}

let adminProfileId = null;
let adminProfileSection = 'tasks';
let adminProfileFilter = 'all';
let adminProfileLimit = 12;

function profileTaskList(pid) {
  const map = new Map();
  const belongs = t => t.assigneeId === pid || t.coveredOwnerId === pid || (!t.assigneeId && t.fromDeserterId === pid);
  for (const t of appState.tasks) {
    if (belongs(t)) map.set(t.id, { ...t, current: true, weekStart: t.previousWeekStart || appState.weekStartDate });
  }
  for (const w of appState.weeklyHistory || []) {
    for (const t of w.tasks || []) {
      if (!map.has(t.id) && belongs(t)) map.set(t.id, { ...t, current: false, weekStart: t.previousWeekStart || w.startDate });
    }
  }
  return [...map.values()].sort((a,b) => getTaskDateISO(b.day, b.weekStart).localeCompare(getTaskDateISO(a.day, a.weekStart)));
}

window.selectAdminProfile = (pid, section = 'tasks') => {
  if (!isSupervisor(currentUserId)) return;
  adminProfileId = FAMILY.some(p => p.id === pid) ? pid : null;
  adminProfileSection = section === 'debts' ? 'debts' : 'tasks'; adminProfileFilter = 'all'; adminProfileLimit = 12;
  render();
};

window.setAdminProfileSection = section => {
  if (!['tasks','debts'].includes(section)) return;
  adminProfileSection = section; render();
};

window.setAdminProfileFilter = filter => {
  adminProfileFilter = filter; adminProfileLimit = 12; render();
};

window.moreAdminProfileTasks = () => { adminProfileLimit += 12; render(); };

window.openProfileTask = id => {
  if (!isSupervisor(currentUserId)) return;
  if (appState.tasks.some(t => t.id === id)) return openTaskDetail(id);
  modal = { type: 'profile-archive', data: { id } }; render();
};

window.openProfileEdit = id => {
  if (!isSupervisor(currentUserId)) return;
  const t = appState.tasks.find(x => x.id === id);
  if (!t || t.status !== 'pending' || t.previousWeekStart || t.reopenedUntil) return;
  modal = { type: 'profile-edit', data: { id } }; render();
};

function renderProfileEdit(id) {
  const t = appState.tasks.find(x => x.id === id);
  if (!t || !isSupervisor(currentUserId)) return '';
  const mins = parseTimeToMinutes(t.dueTime);
  const time = String(Math.floor(mins / 60)).padStart(2,'0') + ':' + String(mins % 60).padStart(2,'0');
  return `<div class="fixed inset-0 z-50 bg-slate-900/50 flex items-center justify-center p-4" onclick="closeModal()">
    <form onsubmit="adminEditTask(event)" onclick="event.stopPropagation()" class="bg-white rounded-3xl p-6 w-full max-w-md space-y-3 max-h-[90vh] overflow-y-auto">
      <h3 class="font-extrabold text-lg">Editar tarea</h3>
      <input type="hidden" name="task" value="${escapeHtml(t.id)}" />
      <label class="block text-xs font-bold">Nombre<input name="title" value="${escapeHtml(t.title)}" required maxlength="100" class="block w-full border rounded-xl p-2" /></label>
      <label class="block text-xs font-bold">Descripción<textarea name="description" class="block w-full border rounded-xl p-2">${escapeHtml(t.description || '')}</textarea></label>
      <label class="block text-xs font-bold">Pasos<textarea name="checklist" class="block w-full border rounded-xl p-2">${escapeHtml((t.checklist || []).join('\n'))}</textarea></label>
      <label class="block text-xs font-bold">Responsable<select name="owner" class="block w-full border rounded-xl p-2">
        ${FAMILY.map(p => `<option value="${p.id}" ${p.id === t.assigneeId ? 'selected' : ''}>${escapeHtml(p.name)}</option>`).join('')}</select></label>
      <div class="grid grid-cols-2 gap-2">
        <label class="text-xs font-bold">Fecha<input type="date" name="date" value="${getTaskDateISO(t.day)}" required class="block w-full border rounded-xl p-2" /></label>
        <label class="text-xs font-bold">${t.extraDate ? 'Límite del día' : 'Hora'}<input type="time" name="time" value="${t.extraDate ? '23:59' : time}" ${t.extraDate ? 'readonly' : ''} required class="block w-full border rounded-xl p-2" /></label>
      </div>
      <input name="reason" required placeholder="Motivo del ajuste" class="w-full border rounded-xl p-2 text-sm" />
      <label class="block text-xs font-bold">Cargo si no se realiza
        <input name="failureAmount" type="number" min="0" step="1" value="${t.failureAmount ?? ''}" placeholder="Automático" class="block w-full border rounded-lg p-2" />
      </label>
      <button class="w-full bg-teal-700 text-white rounded-xl p-2 font-bold">Guardar cambios</button>
      <button type="button" onclick="closeModal()" class="w-full bg-slate-100 rounded-xl p-2">Cancelar</button>
    </form></div>`;
}

function renderProfileArchive(id) {
  if (!isSupervisor(currentUserId)) return '';
  const t = findReactivationTask(id);
  if (!t) return '';
  return `<div class="fixed inset-0 z-50 bg-slate-900/50 flex items-center justify-center p-4" onclick="closeModal()">
    <div class="bg-white rounded-3xl p-6 w-full max-w-md space-y-3" onclick="event.stopPropagation()">
      <h3 class="font-extrabold text-lg">${escapeHtml(t.title)}</h3>
      <p class="text-xs text-slate-500">${formatShortDate(getTaskDateISO(t.day,t.previousWeekStart))} · ${escapeHtml(t.dueTime || '')}</p>
      ${statusBadge(t.status)}
      <p class="text-sm">${escapeHtml(t.description || '')}</p>
      ${t.status === 'overdue' && !t.fromDeserterId ? `<button onclick="adminReactivateTask('${t.id}')" class="bg-teal-700 text-white rounded-xl px-3 py-2 text-sm font-bold">Reactivar · 2 h</button>` : ''}
      <button onclick="closeModal()" class="bg-slate-100 rounded-xl px-3 py-2 text-sm">Cerrar</button>
    </div></div>`;
}

window.adminForgiveProfileDebt = async e => {
  e.preventDefault();
  if (!isSupervisor(currentUserId)) return;
  const form = new FormData(e.target);
  const debt = appState.obligations.find(o => o.id === form.get('debt') && o.debtorId === adminProfileId);
  const amount = Number(form.get('amount')), reason = String(form.get('reason') || '').trim();
  if (!debt || !Number.isSafeInteger(amount) || amount < 1 || amount > obligationRemaining(debt) || !reason)
    return showToast('Revisa el importe y escribe un motivo.', 'warning');
  if (appState.pendingTransfers.some(p => p.debtorId === debt.debtorId && ['pending','scheduled'].includes(p.status)))
    return showToast('Primero resuelve los pagos pendientes de este perfil.', 'warning');
  if (!(await askStyledDecision('Condonar deuda', fmtMoney(amount) + ' de ' + getPersonName(debt.debtorId), {label:'Condonar'})).confirmed) return;
  debt.forgiven = (Number(debt.forgiven) || 0) + amount;
  logAdminAdjustment('debt_forgiven', { personId: debt.debtorId, amount, obligationIds: [debt.id] }, reason);
  addMovement(debt.debtorId, 'forgiveness', amount, 'Deuda condonada: ' + reason, currentUserId);
  addNotification(debt.debtorId, 'payment', 'Deuda condonada', 'Se condonaron ' + fmtMoney(amount) + '. Motivo: ' + reason);
  safeSave(); render(); showToast('Condonación registrada.');
};

function renderAdminProfiles() {
  if (!isSupervisor(currentUserId)) return '';
  if (!adminProfileId) {
    return `<section class="space-y-3">
      <div><h2 class="text-xl font-extrabold">Gestionar perfiles</h2>
        <p class="text-sm text-slate-600">Elige una persona para ver sus tareas y deudas.</p></div>
      <div class="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
        ${FAMILY.map(p => {
          const tasks = profileTaskList(p.id);
          const overdue = tasks.filter(t => t.status === 'overdue').length;
          const review = tasks.filter(t => t.status === 'review').length;
          const requests = appState.reactivationRequests.filter(r => r.personId === p.id && r.status === 'pending').length;
          return `<button onclick="selectAdminProfile('${p.id}')" class="text-left bg-white rounded-2xl border border-slate-200 p-4 space-y-2 hover:border-teal-500">
            <div class="flex items-center gap-3">${avatar(p.id, 'lg')}<div><h3 class="font-extrabold">${escapeHtml(p.name)}</h3>
              <p class="text-xs text-slate-500">${p.age} años</p></div></div>
            <div class="flex flex-wrap gap-2 text-xs">
              <span class="bg-slate-100 rounded-lg px-2 py-1">Deuda ${fmtMoney(getPersonDebtUnpaid(p.id))}</span>
              ${overdue ? `<span class="bg-rose-50 text-rose-800 rounded-lg px-2 py-1">${overdue} vencidas</span>` : ''}
              ${review || requests ? `<span class="bg-amber-50 text-amber-800 rounded-lg px-2 py-1">${review + requests} por revisar</span>` : ''}
            </div>
            <span class="text-xs font-bold text-teal-700">Abrir perfil →</span>
          </button>`;
        }).join('')}
      </div>
    </section>`;
  }
  const person = getPerson(adminProfileId);
  const tasks = profileTaskList(person.id);
  const filters = [
    ['all','Todas'], ['pending','Pendientes'], ['review','En revisión'],
    ['completed','Realizadas'], ['overdue','Vencidas'], ['released','Liberadas']
  ];
  const matches = (t, f) => f === 'all' || (f === 'released' ? t.status === 'open_pool' : t.status === f);
  const visible = tasks.filter(t => matches(t, adminProfileFilter));
  const requests = appState.reactivationRequests.filter(r => r.personId === person.id && r.status === 'pending');
  const labels = { pending:'Pendiente', review:'En revisión', completed:'Realizada', overdue:'Vencida',
    open_pool:'Liberada', failed_pool:'Sin realizar', swap_pending:'Cambio pendiente', excused:'Anulada' };
  return `<section class="space-y-3">
    <button onclick="selectAdminProfile(null)" class="text-xs font-bold text-teal-700">← Todos los perfiles</button>
    <div class="bg-white border rounded-2xl p-4 space-y-3">
      <div class="flex items-center gap-3">${avatar(person.id,'lg')}<div>
        <h2 class="text-xl font-extrabold">${escapeHtml(person.name)}</h2>
        <p class="text-xs text-slate-500">Balance ${fmtMoney(getBalance(person.id))} · Deuda ${fmtMoney(getPersonDebtUnpaid(person.id))}</p>
      </div></div>
      <div class="flex gap-2">
        <button onclick="setAdminProfileSection('tasks')" class="rounded-xl px-4 py-2 text-sm font-bold ${adminProfileSection === 'tasks' ? 'bg-teal-700 text-white' : 'bg-slate-100'}">Tareas</button>
        <button onclick="setAdminProfileSection('debts')" class="rounded-xl px-4 py-2 text-sm font-bold ${adminProfileSection === 'debts' ? 'bg-teal-700 text-white' : 'bg-slate-100'}">Deudas y pagos</button>
      </div>
    </div>
    ${renderBoardAdjustment(person.id)}
    ${adminProfileSection === 'tasks' ? `
      ${requests.length ? `<div class="bg-amber-50 border border-amber-200 rounded-2xl p-3 space-y-2">
        <h3 class="font-bold text-sm">Solicitudes de reactivación</h3>
        ${requests.map(r => `<div class="text-xs space-y-1"><p><strong>${escapeHtml(r.title)}</strong> · ${escapeHtml(r.reason)}</p>
          <button onclick="respondReactivation('${r.id}',true)" class="bg-teal-700 text-white rounded-lg px-3 py-2 font-bold">Aceptar · 2 horas</button>
          <button onclick="respondReactivation('${r.id}',false)" class="bg-white rounded-lg px-3 py-2">Rechazar</button></div>`).join('')}
      </div>` : ''}
      <div class="flex flex-wrap gap-1.5">
        ${filters.map(([id,label]) => `<button onclick="setAdminProfileFilter('${id}')" class="rounded-lg px-2.5 py-1.5 text-xs font-bold ${adminProfileFilter === id ? 'bg-slate-900 text-white' : 'bg-white border text-slate-600'}">${label} · ${tasks.filter(t => matches(t,id)).length}</button>`).join('')}
      </div>
      <div class="space-y-2">
        ${visible.slice(0,adminProfileLimit).map(t => `<article class="bg-white rounded-2xl border border-slate-200 p-3 space-y-2">
          <div class="flex justify-between items-start gap-2"><div>
            <h3 class="text-sm font-extrabold">${escapeHtml(t.title)}</h3>
            <p class="text-xs text-slate-500">${formatShortDate(getTaskDateISO(t.day,t.weekStart))} · ${escapeHtml(t.dueTime || '')} · ${labels[t.status] || t.status}</p>
          </div>${statusBadge(t.status)}</div>
          <div class="flex flex-wrap gap-2 text-xs font-bold">
            ${t.current && ['pending','overdue','open_pool','failed_pool','review'].includes(t.status) ? `<button onclick="adminCompleteTask('${t.id}','${person.id}')" class="bg-emerald-100 text-emerald-900 rounded-lg px-3 py-2">Marcar completada</button>` : ''}
            ${t.current && t.isExtra && !t.isWildcard && t.status === 'pending' ? `<button onclick="adminRemoveExtra('${t.id}')" class="bg-rose-50 text-rose-800 rounded-lg px-3 py-2">Eliminar extra</button>` : ''}
            <button onclick="openProfileTask('${t.id}')" class="bg-slate-100 rounded-lg px-3 py-2">Ver detalle</button>
            ${t.status === 'overdue' && !t.fromDeserterId ? `<button onclick="adminReactivateTask('${t.id}')" class="bg-teal-700 text-white rounded-lg px-3 py-2">Reactivar · 2 h</button>` : ''}
            ${t.current && t.status === 'pending' && !t.previousWeekStart ? `<button onclick="adminPlanTask('${t.id}')" class="bg-teal-50 rounded-lg px-3 py-2">Planificar</button>` : ''}
            ${t.current && t.status === 'pending' && !t.previousWeekStart && !t.reopenedUntil ? `<button onclick="openProfileEdit('${t.id}')" class="bg-teal-50 text-teal-800 rounded-lg px-3 py-2">Editar</button>` : ''}
            ${t.current && !t.previousWeekStart && ['open_pool','failed_pool'].includes(t.status) && !t.assigneeId && t.fromDeserterId ? `<button onclick="adminReturnReleasedTask('${t.id}')" class="bg-teal-50 text-teal-800 rounded-lg px-3 py-2">Devolver</button>` : ''}
            ${t.current && t.status === 'open_pool' ? `<button onclick="openPoolResolution('${t.id}')" class="bg-amber-50 text-amber-900 rounded-lg px-3 py-2">Resolver</button>` : ''}
            ${t.current && t.status === 'pending' && !t.isWildcard && !t.fromDeserterId && !['mama','amisadai'].includes(person.id) ? `<button onclick="adminMarkNotDone('${t.id}')" class="bg-rose-50 text-rose-800 rounded-lg px-3 py-2">No realizada</button>` : ''}
          </div>
        </article>`).join('') || '<p class="text-sm text-slate-500">No hay tareas en este filtro.</p>'}
      </div>
      ${visible.length > adminProfileLimit ? '<button onclick="moreAdminProfileTasks()" class="bg-slate-100 rounded-xl px-4 py-2 text-sm font-bold">Ver más</button>' : ''}
    ` : renderAdminProfileDebts(person.id)}
  </section>`;
}

function renderAdminProfileDebts(pid) {
  const debts = getUnpaidObligations(pid);
  const payments = appState.pendingTransfers.filter(p => p.debtorId === pid || p.beneficiaryId === pid);
  const paymentLabels = { pending:'Por confirmar', approved:'Confirmado', partial:'Parcial', rejected:'Rechazado', split:'Distribuido', unmatched:'Sin vincular' };
  const owedToPerson = FAMILY.filter(p => p.id !== pid).map(p => ({
    id: p.id, amount: getDebtBreakdownByBeneficiary(p.id)[pid] || 0
  })).filter(p => p.amount > 0);
  return `<div class="space-y-3">
    ${renderDailyCloseInfo(pid)}
    <h3 class="font-bold text-sm">Deudas de este perfil</h3>
    ${debts.map(o => `<details class="bg-white rounded-2xl border p-3 space-y-2">
      <summary class="cursor-pointer text-sm font-bold">${escapeHtml(o.taskTitle || o.reason || 'Deuda')} · ${fmtMoney(obligationRemaining(o))}</summary>
      <p class="text-xs text-slate-500">A favor de ${escapeHtml(getPersonName(o.beneficiaryId))}</p>
      <form onsubmit="adminForgiveProfileDebt(event)" class="space-y-2 text-xs">
        <input type="hidden" name="debt" value="${escapeHtml(o.id)}" />
        <label class="block font-bold">Condonar importe<input name="amount" type="number" min="1" max="${obligationRemaining(o)}" value="${obligationRemaining(o)}" required class="block w-full border rounded-lg p-2" /></label>
        <input name="reason" required maxlength="240" placeholder="Motivo" class="w-full border rounded-lg p-2" />
        <button class="bg-teal-700 text-white rounded-lg px-3 py-2 font-bold">Condonar</button>
      </form>
    </details>`).join('') || '<p class="text-xs text-slate-500">Sin deudas pendientes.</p>'}
    <h3 class="font-bold text-sm">Le deben a este perfil</h3>
    ${owedToPerson.map(p => `<button onclick="selectAdminProfile('${p.id}','debts')" class="block w-full text-left bg-white border rounded-xl p-3 text-sm">${escapeHtml(getPersonName(p.id))} · <strong>${fmtMoney(p.amount)}</strong></button>`).join('') || '<p class="text-xs text-slate-500">Nadie le debe actualmente.</p>'}
    ${payments.length ? `<details class="bg-white border rounded-2xl p-3 space-y-2">
      <summary class="cursor-pointer text-sm font-bold">Historial de pagos · ${payments.length}</summary>
      ${payments.slice(0,30).map(p => `<p class="text-xs border-t pt-2">
        ${escapeHtml(getPersonName(p.debtorId))} → ${escapeHtml(getPersonName(p.beneficiaryId))}
        · ${fmtMoney(p.amount)} · ${paymentLabels[p.status] || p.status}
        ${p.receivedAmount != null ? ' · Recibido ' + fmtMoney(p.receivedAmount) : ''}
      </p>`).join('')}
    </details>` : ''}
    ${pid === currentUserId ? '<button onclick="openMyPayments()" class="bg-teal-700 text-white rounded-xl px-4 py-2 text-sm font-bold">Mis pagos y confirmaciones</button>' : '<p class="text-xs text-slate-500">Cada destinatario confirma sus pagos desde su propio perfil.</p>'}
  </div>`;
}

function normalizePersonalPayments(st) {
  const additions = [];
  for (const payment of st.pendingTransfers) {
    if (payment.status !== 'pending' || payment.beneficiaryId) continue;
    const byRecipient = {};
    for (const o of st.obligations || []) {
      if (o.debtorId !== payment.debtorId || !o.beneficiaryId || o.beneficiaryId === payment.debtorId) continue;
      byRecipient[o.beneficiaryId] = (byRecipient[o.beneficiaryId] || 0) + obligationRemaining(o);
    }
    let left = wholeAmount(payment.amount);
    const parts = [];
    for (const [beneficiaryId, outstanding] of Object.entries(byRecipient)) {
      const amount = Math.min(left, wholeAmount(outstanding));
      if (amount > 0) parts.push({ beneficiaryId, amount });
      left -= amount;
    }
    payment.status = parts.length ? 'split' : 'unmatched';
    parts.forEach((part, i) => additions.push({ ...payment, ...part,
      id: payment.id + '-recipient-' + i, parentId: payment.id, status: 'pending', legacy: true }));
  }
  st.pendingTransfers.unshift(...additions);
}

function personalPaymentRecipients(pid) {
  return Object.entries(getDebtBreakdownByBeneficiary(pid))
    .map(([id]) => ({ id, amount: availablePaymentDebt(pid,id) }))
    .filter(r => r.id !== pid && r.amount > 0);
}

window.openMyPayments = () => {
  setTab('mi-hoy');
  document.getElementById('personal-payments')?.scrollIntoView({ behavior: 'smooth' });
};

function paymentBankFor(id) {
  return appState.bankAccounts[id] || (id === 'mama' ? appState.depositAccount : null);
}

function renderPaymentDestination(id) {
  const bank = paymentBankFor(id);
  return bank ? `<div class="space-y-1 text-xs">
    ${copyRow('Banco', escapeHtml(bank.bank || ''))}
    ${copyRow('CLABE / Tarjeta', escapeHtml(bank.clabe || ''))}
    ${copyRow('Titular', escapeHtml(bank.holder || ''))}</div>` :
    '<p class="text-xs text-amber-800">Esta persona aún no guardó su cuenta. Acuerden el pago directamente o elijan efectivo.</p>';
}

window.updatePersonalPayment = () => {
  const id = document.getElementById('payment-recipient')?.value;
  const amount = personalPaymentRecipients(currentUserId).find(x => x.id === id)?.amount || 0;
  const input = document.getElementById('payment-amount');
  if (input) { input.max = amount; input.value = amount; }
  const destination = document.getElementById('payment-destination');
  if (destination) destination.innerHTML = renderPaymentDestination(id);
  updatePaymentMethod();
};

window.updatePaymentMethod = () => {
  const method = document.getElementById('payment-method')?.value;
  document.getElementById('payment-transfer-info')?.classList.toggle('hidden', method !== 'transfer');
};

function renderPersonalPaymentModal() {
  const recipients = personalPaymentRecipients(currentUserId);
  const first = recipients[0];
  return `<div class="fixed inset-0 z-50 bg-slate-900/50 flex items-center justify-center p-4" onclick="closeModal()">
    <form onsubmit="submitPersonalPayment(event)" onclick="event.stopPropagation()" class="bg-white rounded-3xl p-6 w-full max-w-md space-y-3 max-h-[90vh] overflow-y-auto">
      <h3 class="text-lg font-extrabold">Registrar un pago</h3>
      <p class="text-xs text-slate-600">Elige a quién pagaste y cuánto. Puedes abonar una parte. La deuda bajará cuando esa persona confirme lo recibido.</p>
      ${first ? `
        <label class="block text-xs font-bold">Pagué a
          <select id="payment-recipient" name="recipient" onchange="updatePersonalPayment()" class="block w-full border rounded-xl p-2">
            ${recipients.map(r => `<option value="${r.id}">${escapeHtml(getPersonName(r.id))} · Debes ${fmtMoney(r.amount)}</option>`).join('')}
          </select>
        </label>
        <label class="block text-xs font-bold">Importe pagado
          <input id="payment-amount" name="amount" type="number" min="1" max="${first.amount}" value="${first.amount}" required class="block w-full border rounded-xl p-2" />
        </label>
        <label class="block text-xs font-bold">Método
          <select id="payment-method" name="method" onchange="updatePaymentMethod()" class="block w-full border rounded-xl p-2">
            <option value="transfer">Transferencia</option><option value="cash">Efectivo</option>
          </select>
        </label>
        <div id="payment-transfer-info" class="space-y-2 bg-slate-50 rounded-xl p-3">
          <div id="payment-destination">${renderPaymentDestination(first.id)}</div>
          <label class="block text-xs font-bold">Comprobante de transferencia
            <input type="file" accept="image/*" onchange="onReceiptPicked(event, 'btn-personal-payment')" class="block w-full mt-1" />
          </label>
          <img id="receipt-preview" class="hidden w-full max-h-40 object-contain" />
          <span id="receipt-placeholder" class="text-xs text-slate-500">Adjunta una imagen del comprobante.</span>
        </div>
        <button id="btn-personal-payment" class="w-full bg-teal-700 text-white rounded-xl p-3 font-bold">Enviar para confirmar</button>
      ` : '<p class="text-sm">No tienes deudas pendientes con otras personas.</p>'}
      <button type="button" onclick="closeModal()" class="w-full bg-slate-100 rounded-xl p-2">Cerrar</button>
    </form></div>`;
}

window.submitPersonalPayment = e => {
  e.preventDefault();
  const f = new FormData(e.target), payer = currentUserId;
  const recipient = String(f.get('recipient') || ''), method = String(f.get('method') || '');
  const amount = Number(f.get('amount'));
  const debt = personalPaymentRecipients(payer).find(r => r.id === recipient)?.amount || 0;
  if (!recipient || recipient === payer || !Number.isSafeInteger(amount) || amount < 1 || amount > debt ||
      !['cash','transfer'].includes(method)) return showToast('Revisa el destinatario y el importe pendiente.', 'warning');
  if (appState.pendingTransfers.some(p => p.status === 'pending' && p.debtorId === payer && p.beneficiaryId === recipient))
    return showToast('Ya tienes un pago pendiente de confirmar con esta persona.', 'warning');
  if (method === 'transfer' && !tempPhoto) return showToast('Adjunta el comprobante de transferencia.', 'warning');
  appState.pendingTransfers.unshift({
    id: 'pay-' + Date.now() + '-' + Math.random().toString(36).slice(2,7), debtorId: payer,
    beneficiaryId: recipient, amount, method, proof: method === 'transfer' ? tempPhoto : null,
    status: 'pending', createdAt: nowStamp()
  });
  addNotification(recipient, 'payment', 'Pago por confirmar', getPersonName(payer) + ' indicó un pago de ' + fmtMoney(amount) + '. Confirma cuánto recibiste.');
  tempPhoto = null; modal = null; safeSave(); render(); showToast('Pago enviado a la persona que lo recibe.');
};

function applyPersonalPayment(payer, recipient, amount, method, proof) {
  if (payer === recipient || !Number.isSafeInteger(amount) || amount <= 0) return 0;
  const debts = getUnpaidObligations(payer).filter(o => o.beneficiaryId === recipient)
    .sort((a,b) => (Date.parse(a.createdAtISO) || 0) - (Date.parse(b.createdAtISO) || 0));
  let left = amount;
  for (const debt of debts) {
    const share = Math.min(left, obligationRemaining(debt));
    debt.paid = (Number(debt.paid) || 0) + share;
    left -= share;
    if (!left) break;
  }
  const applied = amount - left;
  if (applied) {
    // El efectivo o la transferencia ya llegó al destinatario fuera del balance de tareas.
    addMovement(recipient, 'payment_received', applied, 'Pago recibido de ' + getPersonName(payer) + ' · fuera del balance', payer, proof);
    addMovement(payer, method === 'transfer' ? 'transfer_pay' : 'cash_pay', -applied,
      'Pago confirmado por ' + getPersonName(recipient), recipient, proof);
  }
  return applied;
}

window.openPersonalConfirmation = id => {
  const p = appState.pendingTransfers.find(x => x.id === id && x.status === 'pending');
  if (!p || p.beneficiaryId !== currentUserId || p.debtorId === currentUserId) return;
  modal = { type: 'personal-confirm', data: { id } }; render();
};

function renderPersonalConfirmation(id) {
  const p = appState.pendingTransfers.find(x => x.id === id && x.status === 'pending');
  if (!p || p.beneficiaryId !== currentUserId || p.debtorId === currentUserId) return '';
  const due = availablePaymentDebt(p.debtorId,currentUserId);
  return `<div class="fixed inset-0 z-50 bg-slate-900/50 flex items-center justify-center p-4" onclick="closeModal()">
    <form onsubmit="confirmPersonalPayment(event, '${p.id}')" onclick="event.stopPropagation()" class="bg-white rounded-3xl p-6 w-full max-w-md space-y-3">
      <h3 class="text-lg font-extrabold">Confirmar pago recibido</h3>
      <p class="text-sm">${escapeHtml(getPersonName(p.debtorId))} indicó que pagó <strong>${fmtMoney(p.amount)}</strong>. Te debe ${fmtMoney(due)}.</p>
      ${p.proof ? `<img src="${p.proof}" class="w-full max-h-48 object-contain rounded-xl" />` : ''}
      <div class="space-y-2">
        <p class="text-xs font-bold">¿Cuánto recibiste?</p>
        <div class="flex flex-wrap gap-2 text-xs">
          ${due >= p.amount ? `<button type="button" onclick="setReceiptAmount(${p.amount})" class="bg-emerald-50 border rounded-lg px-3 py-2 font-bold">Todo · ${fmtMoney(p.amount)}</button>` : ''}
          <button type="button" onclick="editReceiptAmount()" class="bg-amber-50 border rounded-lg px-3 py-2 font-bold">Otra cantidad</button>
        </div>
        <label class="block text-xs font-bold">Importe recibido
          <input id="received-amount" name="received" type="number" min="0" max="${Math.min(p.amount, due)}" value="${Math.min(p.amount, due)}" required class="block w-full border rounded-xl p-2" />
        </label>
      </div>
      <p class="text-xs text-slate-600">Si recibiste menos, escribe el importe real. Si no recibiste nada, escribe 0 o rechaza. Solo se descontará de la deuda lo confirmado.</p>
      <button class="w-full bg-emerald-700 text-white rounded-xl p-3 font-bold">Confirmar importe recibido</button>
      <button type="button" onclick="rejectPersonalPayment('${p.id}')" class="w-full bg-rose-50 text-rose-800 rounded-xl p-2 font-bold">No recibí el pago</button>
      <button type="button" onclick="closeModal()" class="w-full bg-slate-100 rounded-xl p-2">Cancelar</button>
    </form></div>`;
}

window.setReceiptAmount = amount => {
  const input = document.getElementById('received-amount');
  if (input) input.value = amount;
};

window.editReceiptAmount = () => {
  const input = document.getElementById('received-amount');
  if (input) { input.focus(); input.select(); }
};

window.confirmPersonalPayment = (e, id) => {
  e.preventDefault();
  const p = appState.pendingTransfers.find(x => x.id === id && x.status === 'pending');
  if (!p || p.beneficiaryId !== currentUserId || p.debtorId === currentUserId) return;
  const received = Number(new FormData(e.target).get('received'));
  const due = availablePaymentDebt(p.debtorId,currentUserId);
  if (!Number.isSafeInteger(received) || received < 0 || received > Math.min(p.amount, due))
    return showToast('Revisa el importe recibido y la deuda actual.', 'warning');
  if (currentUserId === 'mama' && received > 0) {
    p.receivedAmount = received; p.status = 'scheduled'; p.settleAt = nextLocalMidnight();
    p.resolvedAt = nowStamp();
    addNotification(p.debtorId, 'payment', 'Pago confirmado',
      'Mamá confirmó ' + fmtMoney(received) + '. Se aplicará en el cierre de medianoche.');
    modal = null; safeSave(); render(); return showToast('Pago confirmado para el cierre de medianoche.');
  }
  const applied = applyPersonalPayment(p.debtorId, currentUserId, received, p.method || 'transfer', p.proof);
  p.receivedAmount = applied; p.status = applied === 0 ? 'rejected' : applied < p.amount ? 'partial' : 'approved';
  p.resolvedAt = nowStamp();
  addNotification(p.debtorId, 'payment', 'Pago revisado', getPersonName(currentUserId) + ' confirmó ' + fmtMoney(applied) + ' de tu pago.');
  modal = null; safeSave(); render(); showToast('Se aplicaron ' + fmtMoney(applied) + ' a la deuda.');
};

window.rejectPersonalPayment = async id => {
  const p = appState.pendingTransfers.find(x => x.id === id && x.status === 'pending');
  if (!p || p.beneficiaryId !== currentUserId || p.debtorId === currentUserId) return;
  if (!(await askStyledDecision('Rechazar pago', 'La deuda quedará igual.', {label:'Rechazar'})).confirmed) return;
  p.status = 'rejected'; p.receivedAmount = 0; p.resolvedAt = nowStamp();
  addNotification(p.debtorId, 'payment', 'Pago rechazado', getPersonName(currentUserId) + ' indicó que no recibió el pago.');
  modal = null; safeSave(); render(); showToast('Pago rechazado. La deuda no cambió.');
};

function renderPersonalPayments() {
  const incoming = appState.pendingTransfers.filter(p => p.beneficiaryId === currentUserId && p.debtorId !== currentUserId && p.status === 'pending');
  const history = appState.pendingTransfers.filter(p => (p.debtorId === currentUserId || p.beneficiaryId === currentUserId) &&
    ['pending','scheduled','approved','partial','rejected'].includes(p.status));
  const recipients = personalPaymentRecipients(currentUserId);
  const actualDebts = Object.entries(getDebtBreakdownByBeneficiary(currentUserId));
  const labels = { pending:'Por confirmar', scheduled:'Confirmado · cierre de medianoche', approved:'Confirmado', partial:'Confirmado parcialmente', rejected:'Rechazado' };
  return `<section id="personal-payments" class="bg-white rounded-3xl border border-slate-200 p-4 space-y-3">
    <h3 class="font-extrabold text-slate-900">Mis pagos y deudas</h3>
    ${renderDailyCloseInfo(currentUserId)}
    ${actualDebts.length ? actualDebts.map(([id,amount]) => `<p class="text-sm">Debo a ${escapeHtml(getPersonName(id))} · <strong>${fmtMoney(amount)}</strong></p>`).join('') : '<p class="text-xs text-slate-600">No debes dinero a otras personas.</p>'}
    ${recipients.length ? '<button onclick="openDebtTransferModal()" class="bg-teal-700 text-white rounded-xl px-4 py-2 text-sm font-bold">Registrar un abono</button>' : ''}
    <h4 class="font-bold text-sm">Pagos que debo confirmar (${incoming.length})</h4>
    ${incoming.map(p => `<div class="bg-amber-50 rounded-xl p-3 text-sm space-y-2">
      <p>${escapeHtml(getPersonName(p.debtorId))} indicó un pago de ${fmtMoney(p.amount)}.</p>
      ${p.legacy ? '<p class="text-xs">Pago anterior distribuido por destinatario. Confirma solo lo que recibiste.</p>' : ''}
      <button onclick="openPersonalConfirmation('${p.id}')" class="bg-amber-700 text-white rounded-lg px-3 py-2 text-xs font-bold">Revisar pago</button>
    </div>`).join('') || '<p class="text-xs text-slate-500">No tienes pagos por confirmar.</p>'}
    ${history.length ? `<details><summary class="text-sm font-bold cursor-pointer">Historial de pagos</summary>
      ${history.slice(0,30).map(p => `<p class="text-xs border-t py-2">${escapeHtml(getPersonName(p.debtorId))} → ${escapeHtml(getPersonName(p.beneficiaryId))} · ${fmtMoney(p.amount)} · ${labels[p.status]}${p.receivedAmount != null ? ' · Recibido ' + fmtMoney(p.receivedAmount) : ''}</p>`).join('')}</details>` : ''}
  </section>`;
}

function releaseCostForTask(t) {
  return taskFailureCost(t);
}

function weeklyReleaseSummary(pid) {
  const tasks = appState.tasks.filter(t => !t.previousWeekStart && !t.fromDeserterId && !t.isWildcard && !t.extraDate &&
    (t.assigneeId === pid || t.originalOwnerId === pid));
  const pending = tasks.filter(t => t.assigneeId === pid && t.status === 'pending' && canWorkTaskToday(t) && !isTaskOverdue(t));
  const total = tasks.length || 1;
  const unit = wholeAmount(BASE_POOL / total);
  return { total, unit, pending, debt: pending.reduce((sum,t) => sum + taskFailureCost(t),0) };
}

window.releaseSingleTask = async taskId => {
  const t = appState.tasks.find(x => x.id === taskId);
  if (!t || t.isWildcard || t.extraDate || t.assigneeId !== currentUserId || t.status !== 'pending' || !canWorkTaskToday(t) || isTaskOverdue(t) ||
      ['mama', 'amisadai'].includes(currentUserId)) return;
  if (t.fromDeserterId) {
    const decision = await askStyledDecision('Devolver a Libres', t.title + '\nNo se generará otra deuda.', {label:'Devolver'});
    if (!decision.confirmed || t.status !== 'pending') return;
    t.assigneeId = null; t.status = 'open_pool'; t.reopenedUntil = null;
    safeSave(); modal = null; render(); return showToast('La tarea volvió a Libres.');
  }
  const amount = releaseCostForTask(t);
  const balance = getBalance(currentUserId);
  const offset = Math.min(balance, amount);
  const decision = await askStyledDecision('Liberar tarea', t.title + '\nCargo: ' + fmtMoney(amount) +
    '\nDescuento de balance: ' + fmtMoney(offset) + '\nDeuda pendiente nueva: ' + fmtMoney(amount - offset) +
    '\nEl cargo se procesa al cierre de medianoche.', {label:'Liberar tarea'});
  if (!decision.confirmed || t.status !== 'pending') return;
  const res = createDebtWithAutoOffset(currentUserId, 'mama', amount,
    'Tarea liberada: ' + t.title, t.title, t.id);
  appState.releaseRecords.unshift({
    id: 'rel-' + Date.now() + '-' + t.id, taskId: t.id, personId: currentUserId,
    obligationId: res.obligationId || null, amount, kind: 'single', status: 'released',
    weekStart: t.previousWeekStart || appState.weekStartDate, createdAt: new Date().toISOString()
  });
  t.fromDeserterId = currentUserId; t.assigneeId = null; t.status = 'open_pool';
  t.bountyAmount = amount; t.reopenedUntil = null;
  t.poolClosesAt = nextLocalMidnight(Math.max(Date.now(), taskDueTimestamp(t)));
  addNotification('all', 'pool', 'Tarea liberada', getPersonName(currentUserId) + ' liberó ' + t.title + '.', t.id);
  modal = null; safeSave(); render(); showToast('Tarea liberada con cargo registrado.');
};

function findReleaseRecord(t) {
  const record = (appState.releaseRecords || []).find(r => r.taskId === t.id &&
    r.personId === t.fromDeserterId && r.status === 'released');
  if (record) return record;
  // Deserciones antiguas agrupaban el cargo semanal en una sola obligación.
  const start = t.previousWeekStart || appState.weekStartDate;
  const end = addDaysISO(start, 7);
  const candidates = appState.obligations.filter(o => o.debtorId === t.fromDeserterId &&
    String(o.reason || '').startsWith('Deserción semanal') &&
    o.createdAtISO && toLocalISODate(new Date(o.createdAtISO)) >= start &&
    toLocalISODate(new Date(o.createdAtISO)) < end);
  return {
    taskId: t.id, personId: t.fromDeserterId, obligationId: candidates.length === 1 ? candidates[0].id : null,
    amount: wholeAmount(t.bountyAmount), kind: 'legacy', status: 'released', weekStart: start
  };
}

window.adminReturnReleasedTask = async (taskId, approvedReason = null) => {
  if (!isSupervisor(currentUserId)) return;
  const t = appState.tasks.find(x => x.id === taskId);
  if (!t || t.previousWeekStart || !['open_pool','failed_pool'].includes(t.status) || t.assigneeId || !t.fromDeserterId) return;
  const record = findReleaseRecord(t);
  const debt = appState.obligations.find(o => o.id === record.obligationId && o.debtorId === record.personId);
  if (!debt && record.amount > 0)
    return showToast('No se pudo identificar el cargo original. Revisa la deuda en Ajustes antes de devolver la tarea.', 'warning');
  if (appState.pendingTransfers.some(x => x.debtorId === record.personId && ['pending','scheduled'].includes(x.status)))
    return showToast('Resuelve primero el pago en revisión de este perfil.', 'warning');
  const amount = Math.min(wholeAmount(record.amount), debt ? obligationRemaining(debt) + scheduledDebtAmount(debt) : 0);
  const decision = approvedReason != null ? {confirmed:true,reason:approvedReason} : await askStyledDecision('Devolver tarea', t.title + ' volverá a ' + getPersonName(record.personId) +
    ' con 2 horas. Se cancelarán ' + fmtMoney(amount) + ' pendientes. Los pagos anteriores se conservan.',
    {reason:true,label:'Devolver tarea'});
  if (!decision.confirmed || !['open_pool','failed_pool'].includes(t.status) || t.assigneeId) return;
  const reason = decision.reason;
  if (debt && amount) {
    const cancelled = cancelScheduledDebt(debt, amount);
    debt.forgiven = (Number(debt.forgiven) || 0) + amount - cancelled;
    addMovement(record.personId, 'forgiveness', amount, 'Devolución de tarea: ' + t.title, currentUserId);
  }
  if (record.kind === 'legacy') {
    record.id = 'rel-legacy-' + Date.now() + '-' + t.id;
    appState.releaseRecords.unshift(record);
  }
  record.status = 'returned'; record.returnedAt = new Date().toISOString();
  record.returnedBy = currentUserId; record.reason = reason; record.forgivenAmount = amount;
  t.assigneeId = record.personId; t.fromDeserterId = null; t.bountyAmount = 0;
  t.status = 'pending'; t.photo = null; t.completedAt = null; t.rejectReason = null;
  t.reopenedUntil = new Date(Date.now() + 120 * 60000).toISOString(); t.reactivationCharge = amount;
  if (record.groupId) {
    const group = appState.releaseRecords.filter(r => r.groupId === record.groupId);
    if (group.every(r => r.status === 'returned')) {
      const week = appState.deserters.find(d => d.id === record.groupId);
      if (week) week.reversed = true;
    }
  } else if (record.kind === 'legacy') {
    const remaining = appState.tasks.some(x => x.fromDeserterId === record.personId &&
      (x.previousWeekStart || appState.weekStartDate) === record.weekStart);
    if (!remaining) {
      const week = appState.deserters.find(d => d.personId === record.personId && !d.reversed &&
        (d.weekStart ? d.weekStart === record.weekStart : d.weekVariant === appState.weekVariant));
      if (week) week.reversed = true;
    }
  }
  logAdminAdjustment('task_returned', { taskId: t.id, personId: record.personId, title: t.title, amount }, reason);
  addNotification(record.personId, 'schedule', 'Tarea devuelta',
    t.title + ' vuelve a tus pendientes. Tienes 2 horas para subir la foto.', t.id);
  modal = null; safeSave(); render(); showToast('Tarea devuelta con 2 horas adicionales.');
};

function papaRestDays(weekStart, anchor = '2026-12-25') {
  const dayMs = 86400000;
  const weeks = Math.round((Date.parse(weekStart + 'T12:00:00Z') - (Date.parse(anchor + 'T12:00:00Z') - 4 * dayMs)) / (7 * dayMs));
  const shift = ((weeks % 7) + 7) % 7;
  return [((2 + shift) % 7), ((3 + shift) % 7)];
}

function schedulesForDay(schedules, day, weekStart) {
  const rest = papaRestDays(weekStart, appState?.papaRotation?.anchor || '2026-12-25');
  const index = DAYS.indexOf(day);
  const papa = rest.includes(index)
    ? { m: true, t: true, n: true }
    : (appState?.papaRotation?.work || { m: false, t: true, n: false });
  const result = { ...schedules, papa: { ...schedules?.papa, ...papa } };
  if (appState?.familyWorkPattern && ['Sábado', 'Domingo'].includes(day)) {
    // Los turnos laborales de los fines de semana quedan libres.
    for (const id of ['beto', 'claudia', 'emmanuel']) {
      result[id] = { ...result[id], m: true, t: true, n: true };
    }
  }
  return result;
}

window.applyFamilySchedulePreset = async () => {
  if (!isSupervisor(currentUserId)) return;
  if (!(await askStyledDecision('Aplicar turnos familiares', 'Se recalcularán las tareas pendientes. Las realizadas y en revisión se conservan.')).confirmed) return;
  const schedules = { ...appState.schedules };
  schedules.beto = { m: false, t: true, n: true, note: 'Trabaja por la mañana, descansa fines de semana' };
  schedules.claudia = { m: true, t: false, n: true, note: 'Trabaja por la tarde, descansa fines de semana' };
  schedules.emmanuel = { m: true, t: false, n: false, note: 'Trabaja por la tarde, descansa fines de semana' };
  schedules.edwin = { m: true, t: true, n: true, note: 'Sin trabajo por ahora' };
  schedules.giovanni = { m: true, t: true, n: true, note: 'Vacaciones' };
  schedules.joshua = { m: true, t: true, n: true, note: 'Vacaciones' };
  appState.schedules = schedules;
  appState.familyWorkPattern = true;
  appState.familyScheduleApplied = true;
  const result = recalculateFromToday(schedules);
  logAdminAdjustment('family_schedule', { personId: currentUserId }, 'Turnos familiares');
  safeSave(); render(); showToast('Turnos guardados. ' + result.movedCount + ' tareas pendientes redistribuidas.');
};

function renderFamilySchedulePreset() {
  return `<section class="bg-white rounded-3xl border border-slate-200 p-4 space-y-2">
    <h3 class="font-bold">Turnos familiares</h3>
    <p class="text-xs text-slate-600">Beto trabaja por la mañana. Claudia y Emmanuel trabajan por la tarde. Edwin está disponible y Giovanni y Joshua están de vacaciones. Los fines de semana se consideran libres de trabajo para estos turnos.</p>
    <p class="text-xs text-slate-600">${appState.familyWorkPattern ? 'Patrón familiar activo.' : 'Puedes aplicar este patrón para actualizar los horarios guardados.'}</p>
    <button onclick="applyFamilySchedulePreset()" class="bg-teal-700 text-white rounded-xl px-3 py-2 text-xs font-bold">Aplicar turnos y recalcular</button>
    <form onsubmit="saveWeekendPattern(event)" class="space-y-2 border-t pt-2">
      <label class="flex gap-2 items-center text-xs">
        <input type="checkbox" name="weekends" ${appState.familyWorkPattern ? 'checked' : ''} />
        Considerar libres de trabajo los fines de semana de Beto, Claudia y Emmanuel
      </label>
      <button class="bg-slate-100 rounded-xl px-3 py-2 text-xs font-bold">Guardar y recalcular</button>
    </form>
  </section>`;
}

window.saveWeekendPattern = e => {
  e.preventDefault();
  if (!isSupervisor(currentUserId)) return;
  appState.familyWorkPattern = new FormData(e.target).has('weekends');
  const result = recalculateFromToday(appState.schedules);
  logAdminAdjustment('family_schedule', { personId: currentUserId }, 'Ajuste de fines de semana');
  safeSave(); render(); showToast('Patrón guardado. ' + result.movedCount + ' tareas pendientes redistribuidas.');
};

window.savePapaRotation = e => {
  e.preventDefault();
  if (!isSupervisor(currentUserId)) return;
  const form = new FormData(e.target);
  const anchor = String(form.get('anchor') || '');
  if (!/^\d{4}-\d{2}-\d{2}$/.test(anchor) || new Date(anchor + 'T12:00:00Z').getUTCDay() !== 5)
    return showToast('Elige el viernes de la semana en que descansó miércoles y jueves.', 'warning');
  const work = { m: form.has('m'), t: form.has('t'), n: form.has('n') };
  if (!work.m && !work.t && !work.n) return showToast('Elige al menos un turno disponible.', 'warning');
  appState.papaRotation = { anchor, work };
  const result = recalculateFromToday(appState.schedules);
  logAdminAdjustment('rotation', { personId: 'papa' }, 'Viernes de referencia: ' + anchor);
  safeSave(); render(); showToast('Rotación guardada. ' + result.movedCount + ' tareas pendientes redistribuidas.');
};

function renderPapaRotation() {
  const anchor = appState.papaRotation?.anchor || '2026-12-25';
  const work = appState.papaRotation?.work || { m: false, t: true, n: false };
  const rest = papaRestDays(appState.weekStartDate, anchor).map(i => DAYS[i]).join(' y ');
  return `<section class="bg-white rounded-3xl border border-slate-200 p-4 space-y-2">
    <h3 class="font-bold">Descanso rotativo de papá</h3>
    <p class="text-xs text-slate-600">Esta semana descansa ${rest}. El descanso avanza un día por semana.</p>
    <form onsubmit="savePapaRotation(event)" class="space-y-2">
      <label class="text-xs">Viernes de referencia con descanso miércoles y jueves
        <input class="block border rounded-xl p-2" type="date" name="anchor" value="${anchor}" required />
      </label>
      <div class="text-xs">Disponibilidad en días de trabajo</div>
      <div class="flex gap-3 text-xs">
        ${[['m','Mañana'],['t','Tarde'],['n','Noche']].map(([key,label]) => `<label><input type="checkbox" name="${key}" ${work[key] ? 'checked' : ''} /> ${label}</label>`).join('')}
      </div>
      <button class="bg-teal-700 text-white rounded-xl px-3 py-2 text-xs font-bold">Guardar rotación y recalcular</button>
    </form>
  </section>`;
}
function findReactivationTask(id) {
  return appState.tasks.find(t => t.id === id) ||
    (appState.weeklyHistory || []).flatMap(w =>
      (w.tasks || []).map(t => ({ ...t, previousWeekStart: t.previousWeekStart || w.startDate }))
    ).find(t => t.id === id);
}

window.requestReactivation = async () => {
  const t = findReactivationTask(modal?.data?.taskId);
  const ownOverdue = t && t.assigneeId === currentUserId && t.status === 'overdue' && !t.fromDeserterId;
  const ownReleased = t && !t.assigneeId && t.fromDeserterId === currentUserId && ['open_pool','failed_pool'].includes(t.status);
  if (!t || t.previousWeekStart || (!ownOverdue && !ownReleased)) return;
  if (appState.reactivationRequests.some(r => r.taskId === t.id && r.status === 'pending'))
    return showToast('Ya tienes una solicitud pendiente.', 'info');
  const decision = await askStyledDecision('Solicitar reactivación', 'Pide dos horas adicionales para ' + t.title + '.',
    {reason:true,label:'Enviar solicitud'});
  if (!decision.confirmed) return;
  const reason = decision.reason;
  appState.reactivationRequests.unshift({
    id: 'rr-' + Date.now() + '-' + Math.random().toString(36).slice(2, 7),
    taskId: t.id, personId: currentUserId, title: t.title, reason: reason.slice(0, 240),
    status: 'pending', createdAt: new Date().toISOString()
  });
  for (const supervisor of ['giovanni','mama','papa']) addNotification(supervisor, 'schedule', 'Solicitud de reactivación',
    getPersonName(currentUserId) + ' solicita reactivar ' + t.title + '.', t.id);
  modal = null; safeSave(); render(); showToast('Solicitud enviada a supervisión.');
};

window.respondReactivation = async (id, accept) => {
  if (!isSupervisor(currentUserId)) return;
  const r = appState.reactivationRequests.find(x => x.id === id && x.status === 'pending');
  if (!r) return;
  const source = findReactivationTask(r.taskId);
  if (source && !source.previousWeekStart && !source.assigneeId && source.fromDeserterId === r.personId &&
      ['open_pool','failed_pool'].includes(source.status)) {
    if (accept) {
      await window.adminReturnReleasedTask(source.id, r.reason || 'Solicitud aprobada');
      if (source.status !== 'pending' || source.assigneeId !== r.personId) return;
    }
    r.status = accept ? 'accepted' : 'rejected';
    r.resolvedBy = currentUserId; r.resolvedAt = new Date().toISOString();
    if (!accept) addNotification(r.personId,'schedule','Solicitud rechazada','No se devolvió ' + r.title + '.',r.taskId);
    modal = null; safeSave(); render(); return;
  }
  if (!source || source.previousWeekStart || source.status !== 'overdue' || source.assigneeId !== r.personId) {
    r.status = 'rejected'; safeSave(); render(); return showToast('La tarea ya cambió de estado.', 'warning');
  }
  if (accept) {
    if (appState.pendingTransfers.some(x => x.debtorId === r.personId && ['pending','scheduled'].includes(x.status)))
      return showToast('Resuelve primero el pago en revisión de este perfil.', 'warning');
    const linked = appState.obligations.filter(o => o.taskId === r.taskId && o.debtorId === r.personId);
    const debts = linked.filter(o => obligationRemaining(o) > 0 || scheduledDebtAmount(o) > 0);
    const amount = debts.reduce((sum, o) => sum + obligationRemaining(o) + scheduledDebtAmount(o), 0);
    const task = appState.tasks.find(t => t.id === r.taskId) || { ...source };
    if (!appState.tasks.includes(task)) appState.tasks.push(task);
    debts.forEach(o => {
      cancelScheduledDebt(o, scheduledDebtAmount(o));
      o.forgiven = (Number(o.forgiven) || 0) + obligationRemaining(o);
    });
    if (amount) addMovement(r.personId, 'forgiveness', amount, 'Condonación por reactivación: ' + r.title, currentUserId);
    // Si vuelve a vencer, solo se cobra el importe que quedó condonado.
    task.reactivationCharge = wholeAmount(amount);
    task.reopenedUntil = new Date(Date.now() + 120 * 60000).toISOString();
    task.status = 'pending'; task.photo = null; task.completedAt = null; task.rejectReason = null;
    logAdminAdjustment('task_reactivated', { taskId: task.id, personId: r.personId, title: task.title, amount }, r.reason);
  }
  modal = null;
  r.status = accept ? 'accepted' : 'rejected';
  r.resolvedBy = currentUserId; r.resolvedAt = new Date().toISOString();
  addNotification(r.personId, 'schedule', accept ? 'Tarea reactivada' : 'Solicitud rechazada',
    accept ? 'Tienes dos horas para enviar la foto de ' + r.title + '. Se condonó la deuda pendiente de esa tarea.' :
      'No se aprobó la reactivación de ' + r.title + '.', r.taskId);
  safeSave(); render(); showToast(accept ? 'Tarea reactivada por dos horas.' : 'Solicitud rechazada.');
};

window.adminReactivateTask = async taskId => {
  if (!isSupervisor(currentUserId)) return;
  const t = findReactivationTask(taskId);
  if (!t || t.previousWeekStart || t.status !== 'overdue' || t.fromDeserterId) return;
  const decision = await askStyledDecision('Reactivar tarea', t.title + ' tendrá dos horas adicionales. Se cancelará su cargo pendiente.',
    {reason:true,label:'Reactivar'});
  if (!decision.confirmed) return;
  const reason = decision.reason;
  if (appState.pendingTransfers.some(x => x.debtorId === t.assigneeId && ['pending','scheduled'].includes(x.status)))
    return showToast('Resuelve primero el pago en revisión de este perfil.', 'warning');
  let request = appState.reactivationRequests.find(r => r.taskId === taskId && r.status === 'pending');
  if (!request) {
    request = { id: 'rr-' + Date.now() + '-' + Math.random().toString(36).slice(2, 7), taskId,
      personId: t.assigneeId, title: t.title, reason: '', status: 'pending', createdAt: new Date().toISOString() };
    appState.reactivationRequests.unshift(request);
  }
  request.reason = reason.slice(0, 240);
  respondReactivation(request.id, true);
};

function renderReactivationRequests(admin = false) {
  const rows = (appState.reactivationRequests || []).filter(r => admin || r.personId === currentUserId);
  if (!rows.length) return '';
  return `<section class="bg-white rounded-2xl border border-slate-200 p-4 space-y-3">
    <h3 class="font-bold">Solicitudes de reactivación</h3>
    ${rows.map(r => `<div class="border-t pt-3 text-sm space-y-2">
      <p class="font-bold">${escapeHtml(r.title)} · ${escapeHtml(getPersonName(r.personId))}</p>
      <p>${escapeHtml(r.reason)}</p>
      <p class="text-xs text-slate-500">${({pending:'Pendiente', accepted:'Aceptada', rejected:'Rechazada'})[r.status] || ''}</p>
      ${admin && r.status === 'pending' ? `<button class="bg-emerald-700 text-white rounded-lg px-3 py-2" onclick="respondReactivation('${r.id}',true)">Aceptar · 2 horas</button>
        <button class="bg-slate-100 rounded-lg px-3 py-2" onclick="respondReactivation('${r.id}',false)">Rechazar</button>` : ''}
    </div>`).join('')}
  </section>`;
}

window.adminEditTask = e => {
  e.preventDefault();
  if (!isSupervisor(currentUserId)) return;
  const f = new FormData(e.target);
  const t = appState.tasks.find(x => x.id === f.get('task'));
  const reason = String(f.get('reason') || '').trim();
  const date = String(f.get('date') || '');
  const time = String(f.get('time') || '');
  const owner = String(f.get('owner') || '');
  if (!t || t.status !== 'pending' || t.reopenedUntil || !reason ||
      !/^\d{4}-\d{2}-\d{2}$/.test(date) || !/^\d{2}:\d{2}$/.test(time) ||
      !FAMILY.some(p => p.id === owner)) return showToast('Completa los datos de una tarea pendiente.', 'warning');
  const offset = Math.round((Date.parse(date + 'T12:00:00Z') - Date.parse(appState.weekStartDate + 'T12:00:00Z')) / 86400000);
  if (date < toLocalISODate() || offset < 0 || offset > 6 || t.previousWeekStart)
    return showToast('Elige hoy o una fecha futura de la semana actual.', 'warning');
  const [h, m] = time.split(':').map(Number);
  if (new Date(date + 'T' + time).getTime() <= Date.now())
    return showToast('Elige una hora futura para evitar un vencimiento inmediato.', 'warning');
  const title = String(f.get('title') || '').trim();
  const description = String(f.get('description') || '').trim();
  const checklist = String(f.get('checklist') || '').split('\n').map(x => x.trim()).filter(Boolean);
  if (title) t.title = title.slice(0, 100);
  if (description) t.description = description.slice(0, 1000);
  if (checklist.length) t.checklist = checklist.slice(0, 20).map(x => x.slice(0, 200));
  t.day = DAYS[offset]; t.dueTime = (h % 12 || 12) + ':' + String(m).padStart(2, '0') + (h >= 12 ? ' PM' : ' AM');
  t.slot = h < 12 ? 'Mañana' : h < 19 ? 'Tarde' : 'Noche';
  if (t.freeExtra && t.assigneeId !== owner) t.freeExtra = false;
  t.assigneeId = owner; t.manualAdjustment = true;
  const charge = String(f.get('failureAmount') ?? '').trim();
  if (charge === '') delete t.failureAmount;
  else if (Number.isSafeInteger(Number(charge)) && Number(charge) >= 0) t.failureAmount = Number(charge);
  logAdminAdjustment('task_edited', { taskId: t.id, personId: owner, title: t.title }, reason);
  addNotification(owner, 'schedule', 'Tarea ajustada', t.title + ' · ' + date + ' ' + time + ' · ' + reason, t.id);
  modal = null; safeSave(); render(); showToast('Tarea actualizada.');
};
