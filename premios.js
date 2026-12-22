// Extras libres y premios obtenidos por completarlas.
window.toggleExtraMode = () => {
  const mode = document.getElementById('extra-mode');
  const owner = document.getElementById('extra-assignee');
  if (mode && owner) owner.disabled = mode.value === 'free';
};

function renderFreeExtras() {
  const tasks = appState.tasks.filter(t => t.freeExtra && t.status === 'available_extra' && canWorkTaskToday(t));
  if (!tasks.length) return '';
  return `<section class="bg-violet-50 border border-violet-200 rounded-3xl p-4 space-y-3">
    <h3 class="font-extrabold text-violet-950">Extras libres de hoy</h3>
    <p class="text-xs text-violet-900">Tómalas si quieres. Al aprobarse, recibes el valor completo y un crédito de premio.</p>
    ${tasks.map(t => `<article class="bg-white rounded-xl p-3 space-y-2">
      <p class="font-bold">${escapeHtml(t.title)} · ${fmtMoney(t.adminValue || 0)}</p>
      <p class="text-xs text-slate-600">${escapeHtml(t.description)} · Hasta las 11:59 PM</p>
      ${currentUserId !== 'amisadai' ? `<button onclick="claimFreeExtra('${t.id}')" class="bg-violet-700 text-white rounded-xl px-4 py-2 text-xs font-bold">Tomar extra</button>` : ''}
    </article>`).join('')}
  </section>`;
}

window.claimFreeExtra = async id => {
  const find = () => appState.tasks.find(t => t.id === id && t.freeExtra && t.status === 'available_extra' && canWorkTaskToday(t));
  const t = find(), pid = currentUserId;
  if (!t || !pid || pid === 'amisadai') return;
  if (!(await askStyledDecision('Tomar extra libre',t.title + ' quedará a tu cargo hasta las 11:59 PM. Si se aprueba, recibirás ' +
    fmtMoney(t.adminValue || 0) + ' y un crédito de premio.',{label:'Tomar extra'})).confirmed) return;
  if (!find()) return showToast('Esta extra ya no está disponible.','warning');
  t.assigneeId = pid; t.originalOwnerId = pid; t.status = 'pending'; t.claimedAt = new Date().toISOString();
  addNotification('all','extra','Extra tomada',getPersonName(pid) + ' tomó ' + t.title + '.',t.id);
  safeSave(); render(); showToast('Extra añadida a Mi hoy.');
}

const FAMILY_REWARDS = [
  {id:'free_day',name:'Día libre',cost:10,desc:'Redistribuye tus pendientes de hoy sin cargo.'},
  {id:'extension',name:'Prórroga',cost:5,desc:'Añade dos horas a una tarea pendiente de hoy.'},
  {id:'reactivate',name:'Reactivar',cost:10,desc:'Recupera una tarea vencida de esta semana con dos horas y cancela su cargo pendiente.'},
  {id:'replace',name:'Cambiar tarea',cost:12,desc:'Sustituye una tarea flexible de hoy por otra de esfuerzo equivalente.'},
  {id:'schedule',name:'Elegir horario',cost:8,desc:'Elige una hora posterior para una tarea de hoy.'}
];

function ensureDailyWildcards() {
  let changed = 0;
  for (const t of appState.tasks || []) {
    if (t.isWildcard && t.status === 'pending') {
      t.status = 'excused'; t.excusedReason = 'Reto anterior retirado'; changed++;
    }
  }
  return changed;
}

function extraCredits(pid) {
  return (appState.extraCredits || []).filter(x => x.personId === pid).length -
    (appState.wildcardTokens || []).filter(x => x.personId === pid).reduce((s,x) => s + (x.creditCost || 0),0);
}

function rewardUsedToday(pid) {
  return (appState.wildcardTokens || []).some(x => x.personId === pid && x.usedDate === toLocalISODate());
}

function awardFreeExtraCredit(t) {
  if (!t.freeExtra || !t.assigneeId || t.status !== 'completed') return;
  if (!appState.extraCredits) appState.extraCredits = [];
  const id = 'credit-' + t.id;
  if (appState.extraCredits.some(x => x.id === id)) return;
  appState.extraCredits.push({id,personId:t.assigneeId,taskId:t.id});
  addNotification(t.assigneeId,'extra','Avance de comodines','Completaste una extra libre. Ganaste un crédito.',t.id,'credit-' + t.id);
}

function awardExtraPayment(t) {
  if (!t.isExtra || t.isWildcard || t.allocationAwarded || t.fromDeserterId || !t.assigneeId) return;
  const amount = wholeAmount(t.adminValue);
  if (!amount) return;
  t.allocationAwarded = true;
  queueDailyReward(t.assigneeId,amount,'Extra completada: ' + t.title,null,'extra-pay-' + t.id);
}

function myWildcardCount(pid) {
  return (appState.wildcardTokens || []).filter(x => x.personId === pid && x.status === 'available').length;
}

function renderMyWildcards() {
  if (!currentUserId || currentUserId === 'amisadai') return '';
  const credits = extraCredits(currentUserId), used = rewardUsedToday(currentUserId);
  return `<section class="rounded-3xl border border-violet-200 bg-violet-50 p-4 space-y-3 animate-pop">
    <div class="flex justify-between gap-2"><h3 class="font-extrabold text-violet-950">🎟️ Premios familiares</h3>
      <span class="bg-white rounded-full px-3 py-1 text-xs font-bold">${credits} créditos</span></div>
    <p class="text-xs text-violet-900">Cada extra libre completada y aprobada da un crédito. Las extras asignadas no dan créditos. Puedes solicitar un premio al día. Supervisión confirma los cambios.</p>
    <details><summary class="cursor-pointer font-bold text-sm text-violet-900">Ver los 5 premios</summary>
      <div class="space-y-2 mt-2">${FAMILY_REWARDS.map(r => {
        const count = (appState.wildcardTokens || []).filter(x => x.personId === currentUserId && x.type === r.id && x.status === 'available').length;
        return `<div class="bg-white rounded-xl p-3 space-y-2">
          <p class="font-bold text-sm">${r.name} · ${r.cost} créditos · ${count} disponibles</p>
          <p class="text-xs text-slate-600">${r.desc}</p>
          <div class="flex gap-2">
            <button onclick="redeemFamilyReward('${r.id}')" ${credits < r.cost ? 'disabled' : ''} class="flex-1 rounded-lg bg-violet-100 disabled:bg-slate-100 disabled:text-slate-400 text-xs font-bold p-2">Canjear</button>
            <button onclick="openFamilyReward('${r.id}')" ${!count || used ? 'disabled' : ''} class="flex-1 rounded-lg bg-violet-700 disabled:bg-slate-300 text-white text-xs font-bold p-2">Solicitar uso</button>
          </div></div>`;
      }).join('')}</div>
    </details>
    ${used ? '<p class="text-xs font-bold text-violet-900">Ya usaste un premio hoy.</p>' : ''}
  </section>`;
}

window.redeemFamilyReward = async type => {
  const r = FAMILY_REWARDS.find(x => x.id === type), pid = currentUserId;
  if (!r || !pid || pid === 'amisadai' || extraCredits(pid) < r.cost) return;
  if (!(await askStyledDecision('Canjear ' + r.name,'Se usarán ' + r.cost + ' créditos. El premio quedará disponible para usarlo.',{label:'Canjear'})).confirmed) return;
  if (extraCredits(pid) < r.cost) return;
  if (!appState.wildcardTokens) appState.wildcardTokens = [];
  appState.wildcardTokens.push({id:'reward-' + Date.now() + '-' + Math.random().toString(36).slice(2,8),
    personId:pid,type,status:'available',creditCost:r.cost});
  safeSave(); render(); showToast('Premio disponible.');
};

function availableFamilyReward(type) {
  return (appState.wildcardTokens || []).find(x => x.personId === currentUserId && x.type === type && x.status === 'available');
}

function rewardTasks(type) {
  return appState.tasks.filter(t => !t.previousWeekStart && !t.isWildcard && !t.extraDate &&
    (type === 'reactivate' ? getTaskDateISO(t.day) <= toLocalISODate() &&
      ((t.assigneeId === currentUserId && t.status === 'overdue' && !t.fromDeserterId) ||
       (t.status === 'open_pool' && !t.assigneeId && t.fromDeserterId === currentUserId)) :
      t.assigneeId === currentUserId &&
      t.status === 'pending' && canWorkTaskToday(t) && !isTaskOverdue(t)) &&
    (type !== 'replace' || (!t.isExtra && ['Barrer','Trastes grandes','Sala y comedor','Trapear','Baño semanal'].includes(t.title))));
}

function replacementTitles(t) {
  return ['Barrer','Trastes grandes','Sala y comedor','Trapear','Baño semanal'].filter(title =>
    title !== t.title && TASK_WEIGHTS[title] === TASK_WEIGHTS[t.title] &&
    !appState.tasks.some(x => x.day === t.day && x.assigneeId === t.assigneeId && x.title === title && x.status !== 'excused'));
}

window.openFamilyReward = type => {
  if (!availableFamilyReward(type) || rewardUsedToday(currentUserId)) return;
  if (type === 'free_day') return useFreeDay();
  const tasks = rewardTasks(type);
  if (!tasks.length) return showToast('No tienes una tarea compatible para este premio.','info');
  modal = {type:'family-reward',data:{reward:type}}; render();
};

function renderFamilyReward(type) {
  const r = FAMILY_REWARDS.find(x => x.id === type), tasks = rewardTasks(type);
  if (!r || !tasks.length || !availableFamilyReward(type)) return '';
  return `<div class="fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-sm flex items-center justify-center p-4" onclick="closeModal()">
    <form onsubmit="applyFamilyReward(event,'${type}')" onclick="event.stopPropagation()" class="bg-white rounded-3xl p-6 w-full max-w-md shadow-xl space-y-3">
      <h3 class="font-extrabold text-lg">Usar ${r.name}</h3>
      <label class="block text-xs font-bold">Tarea<select name="task" onchange="updateRewardReplacement(this)" class="block w-full border rounded-xl p-2">
        ${tasks.map(t => `<option value="${t.id}">${escapeHtml(t.title)}</option>`).join('')}
      </select></label>
      ${type === 'schedule' ? '<label class="block text-xs font-bold">Nueva hora<input type="time" name="time" required class="block w-full border rounded-xl p-2"></label>' : ''}
      ${type === 'replace' ? `<label class="block text-xs font-bold">Sustituir por<select name="replacement" class="block w-full border rounded-xl p-2">
        ${replacementTitles(tasks[0]).map(x => `<option>${escapeHtml(x)}</option>`).join('')}</select></label>` : ''}
      <p class="text-xs text-slate-600">${r.desc}</p>
      <div class="flex gap-2"><button type="button" onclick="closeModal()" class="flex-1 bg-slate-100 rounded-xl p-2">Cancelar</button>
        <button class="flex-1 bg-violet-700 text-white rounded-xl p-2 font-bold">Confirmar uso</button></div>
    </form></div>`;
}

window.updateRewardReplacement = select => {
  const field = select.form?.elements.replacement;
  if (!field) return;
  const t = appState.tasks.find(x => x.id === select.value);
  field.replaceChildren(...(t ? replacementTitles(t) : []).map(title => {
    const option = document.createElement('option'); option.value = title; option.textContent = title; return option;
  }));
};

window.applyFamilyReward = e => {
  e.preventDefault();
  const type = modal?.data?.reward, token = availableFamilyReward(type);
  if (!token || rewardUsedToday(currentUserId)) return;
  const f = new FormData(e.target), t = rewardTasks(type).find(x => x.id === f.get('task'));
  if (!t) return showToast('La tarea ya cambió.','warning');
  const now = Date.now(), end = Date.parse(nextLocalMidnight()) - 1;
  if (type === 'extension') {
    const until = Math.min(end,Math.max(now,taskDueTimestamp(t)) + 7200000);
    if (until <= taskDueTimestamp(t)) return showToast('No queda tiempo adicional hoy.','warning');
    t.redistributedUntil = new Date(until).toISOString();
  } else if (type === 'schedule') {
    const time = String(f.get('time') || ''), until = Date.parse(toLocalISODate() + 'T' + time + ':00');
    if (!/^\d{2}:\d{2}$/.test(time) || !Number.isFinite(until) || until <= now || until <= taskDueTimestamp(t) || until > end)
      return showToast('Elige una hora posterior al límite actual y dentro de hoy.','warning');
    t.redistributedUntil = new Date(until).toISOString();
  } else if (type === 'replace') {
    const title = String(f.get('replacement') || '');
    if (!replacementTitles(t).includes(title)) return showToast('No hay sustitución válida.','warning');
    const spec = TASK_SPECS[title];
    t.title = title; t.description = spec.desc; t.photoReq = spec.photoReq; t.checklist = [...spec.checklist];
    t.manualAdjustment = true;
  } else if (type === 'reactivate') {
    if (now + 7200000 > end) return showToast('Ya no quedan dos horas de hoy.','warning');
    const debts = appState.obligations.filter(o => o.taskId === t.id && o.debtorId === currentUserId);
    const record = t.status === 'open_pool' ? findReleaseRecord(t) : null;
    const grouped = record && appState.obligations.find(o => o.id === record.obligationId && o.debtorId === currentUserId);
    if (record && record.amount && !grouped) return showToast('Supervisión debe identificar primero el cargo.','warning');
    if (appState.pendingTransfers.some(p => p.debtorId === currentUserId && ['pending','scheduled'].includes(p.status)))
      return showToast('Resuelve primero tus pagos pendientes.','warning');
    let amount = 0;
    for (const o of debts) {
      amount += cancelScheduledDebt(o,scheduledDebtAmount(o));
      const remaining = obligationRemaining(o); o.forgiven = (Number(o.forgiven) || 0) + remaining; amount += remaining;
    }
    if (grouped && !debts.includes(grouped)) {
      const portion = Math.min(wholeAmount(record.amount),scheduledDebtAmount(grouped) + obligationRemaining(grouped));
      const cancelled = cancelScheduledDebt(grouped,portion);
      const remaining = Math.min(portion - cancelled,obligationRemaining(grouped));
      grouped.forgiven = (Number(grouped.forgiven) || 0) + remaining; amount += cancelled + remaining;
      const stored = appState.releaseRecords.find(r => r.id === record.id);
      if (stored) stored.status = 'returned';
    }
    t.assigneeId = currentUserId; t.fromDeserterId = null; t.bountyAmount = 0;
    delete t.redistributedUntil;
    t.status = 'pending'; t.photo = null; t.completedAt = null;
    t.reactivationCharge = amount; t.reopenedUntil = new Date(Math.min(end,now + 7200000)).toISOString();
  } else return;
  token.status = 'used'; token.usedDate = toLocalISODate();
  addNotification(currentUserId,'extra','Premio utilizado',FAMILY_REWARDS.find(x => x.id === type).name + ' aplicado a ' + t.title,t.id);
  modal = null; safeSave(); render(); showToast('Premio aplicado.');
};

