// Rotación familiar, comodines y herramientas de la semana.
function weeklyCookingPair(start) {
  const pairs = [
    ['joshua','giovanni'], ['beto','claudia'], ['mama','papa'],
    ['emmanuel','edwin'], ['edwin','joshua'], ['giovanni','emmanuel']
  ];
  const day = iso => Date.parse(iso + 'T12:00:00Z') / 86400000;
  const n = Math.floor((day(start) - day(DEFAULT_START_DATE)) / 7);
  const ids = pairs[((n % pairs.length) + pairs.length) % pairs.length];
  return {ids, label:ids.map(getPersonName).join(' y ')};
}


function renderWeeklySpecials() {
  const normal = t => !t.isExtra && (
    (t.title === 'Trastes grandes' && ['Mañana','Tarde','Noche'].includes(t.slot)) ||
    (t.title === 'Arena de gatos' && ['Mañana','Noche'].includes(t.slot)) ||
    ['Barrer','Sala y comedor','Baño diario','Lavar ropa','Comida','Comida del domingo','Juguetes'].includes(t.title));
  const tasks = appState.tasks.filter(t => !t.previousWeekStart && t.status !== 'excused' && !normal(t) && (!weeklyOnlyMine || t.assigneeId === currentUserId));
  const cooks = appState.tasks.filter(t => !t.previousWeekStart && t.day === 'Domingo' && t.title === 'Comida del domingo' && t.status !== 'excused');
  const pair = cooks.map(t => getPersonName(t.assigneeId || t.fromDeserterId)).join(' y ') || 'Sin asignar';
  return `<section class="bg-white rounded-3xl border p-4 space-y-2">
    <div class="rounded-xl bg-violet-50 text-violet-900 p-3 text-sm"><strong>Comida del domingo</strong> · ${escapeHtml(pair)}</div>
    <h3 class="font-extrabold">Tareas semanales y extras</h3>
    <div class="grid sm:grid-cols-2 gap-2">${tasks.map(t => `<button onclick="openTaskDetail('${t.id}')" class="text-left rounded-xl border bg-slate-50 p-3">
      <span class="block font-bold text-sm">${escapeHtml(t.title)}</span>
      <span class="text-xs text-slate-600">${DAY_SHORT[t.day]} · ${escapeHtml(t.dueTime)} · ${escapeHtml(getPersonName(t.assigneeId))}</span>
    </button>`).join('')}</div></section>`;
}
function canWorkTaskToday(t) {
  if (!t || t.previousWeekStart || !appState) return false;
  const today = toLocalISODate();
  if (today < appState.weekStartDate || today >= addDaysISO(appState.weekStartDate,7)) return false;
  if (t.isWildcard && t.wildcardDate) return t.wildcardDate === today;
  if (t.reopenedUntil || t.redistributedUntil) {
    const end = Date.parse(t.redistributedUntil || t.reopenedUntil);
    return Number.isFinite(end) && Date.now() <= end && getTaskDateISO(t.day) <= today;
  }
  return getTaskDateISO(t.day) === today;
}


function balanceWeeklyAssignments(tasks, schedules, start) {
  const flexible = new Set(['Trastes grandes','Arena de gatos','Barrer','Sala y comedor','Baño diario','Trapear','Baño semanal']);
  const movable = tasks.filter(t => flexible.has(t.title));
  const weekly = Object.fromEntries(CORE_SIX.map(id => [id,0]));
  const daily = Object.fromEntries(DAYS.map(d => [d,Object.fromEntries(CORE_SIX.map(id => [id,0]))]));
  const assigned = new Set();
  const weight = t => TASK_WEIGHTS[t.title] || 2;
  const add = t => {
    if (weekly[t.assigneeId] == null) return;
    weekly[t.assigneeId] += weight(t);
    daily[t.day][t.assigneeId] += weight(t);
    assigned.add(t.day + '|' + t.title + '|' + t.assigneeId);
  };
  tasks.filter(t => !flexible.has(t.title)).forEach(add);
  const order = [...movable].sort((a,b) => weight(b)-weight(a) || DAYS.indexOf(a.day)-DAYS.indexOf(b.day));
  for (const t of order) {
    const availability = schedulesForDay(schedules,t.day,start);
    const pool = t.title === 'Arena de gatos' ? CAT_CARE :
      ['Baño diario','Baño semanal'].includes(t.title) ? BATH_SHARED : CORE_SIX;
    const fixedTime = ['Trastes grandes','Arena de gatos'].includes(t.title);
    const candidates = pool.filter(id => (id !== 'joshua' || weight(t) < 3) &&
      countAvailableSlots(availability,id) > 0 && (!fixedTime || isAvailable(availability,id,t.slot)));
    if (!candidates.length) { add(t); continue; }
    const rotation = Math.floor(Date.parse(start + 'T12:00:00Z') / 604800000) + DAYS.indexOf(t.day);
    const score = id => (daily[t.day][id] ? 0 : -45) + daily[t.day][id]*4 + weekly[id]/3 +
      (assigned.has(t.day + '|' + t.title + '|' + id) ? 30 : 0) +
      ((pool.indexOf(id) - rotation % pool.length + pool.length) % pool.length)/10;
    candidates.sort((a,b) => score(a)-score(b));
    const owner = candidates[0];
    if (!fixedTime) Object.assign(t,getPreferredSlot(availability,owner,t.slot,t.dueTime));
    t.assigneeId = owner; t.originalOwnerId = owner; add(t);
  }
  for (const day of DAYS) {
    const availability = schedulesForDay(schedules,day,start);
    const count = id => tasks.filter(t => t.day === day && t.assigneeId === id).length;
    for (const id of CORE_SIX.filter(id => !count(id))) {
      const options = movable.filter(t => {
        const pool = t.title === 'Arena de gatos' ? CAT_CARE :
          ['Baño diario','Baño semanal'].includes(t.title) ? BATH_SHARED : CORE_SIX;
        return t.day === day && pool.includes(id) && count(t.assigneeId) > 1 &&
          (id !== 'joshua' || weight(t) < 3) && countAvailableSlots(availability,id) > 0 &&
          (!['Trastes grandes','Arena de gatos'].includes(t.title) || isAvailable(availability,id,t.slot));
      }).sort((a,b) => weight(a)-weight(b) || count(b.assigneeId)-count(a.assigneeId));
      if (!options.length) continue;
      const t = options[0];
      if (!['Trastes grandes','Arena de gatos'].includes(t.title))
        Object.assign(t,getPreferredSlot(availability,id,t.slot,t.dueTime));
      t.assigneeId = id; t.originalOwnerId = id;
    }
    for (const id of ['mama','papa']) {
      if (count(id) || !countAvailableSlots(availability,id)) continue;
      const timing = getPreferredSlot(availability,id,'Tarde','5:30 PM');
      tasks.push({
        id:'t-ligera-' + start + '-' + day + '-' + id, day, ...timing,
        title:'Ordenar área común', description:'Ordena una superficie común y guarda los objetos fuera de lugar.',
        photoReq:'Foto del área ordenada.', checklist:['Guardé los objetos','Dejé limpia la superficie'],
        assigneeId:id, originalOwnerId:id, fromDeserterId:null, bountyAmount:0,
        isExtra:false, status:'pending', photo:null, completedAt:null
      });
    }
  }
  return tasks;
}

function taskFailureCost(t) {
  if (t.isWildcard) return 0;
  if (t.reopenedUntil && t.reactivationCharge != null) return wholeAmount(t.reactivationCharge);
  if (t.failureAmount != null && Number.isFinite(Number(t.failureAmount)))
    return wholeAmount(t.failureAmount);
  return getTaskCost(t.assigneeId);
}

function ensureDailyWildcards() {
  if (!appState?.tasks || isBeforeWeekStart()) return 0;
  const date = toLocalISODate();
  if (date >= addDaysISO(appState.weekStartDate,7)) return 0;
  let count = 0;
  for (const t of appState.tasks) {
    if (t.isWildcard && !t.wildcardType && t.status === 'pending') {
      t.status = 'excused'; t.excusedReason = 'Sustituido por los nuevos retos';
      count++;
    }
  }
  for (const id of CORE_SIX) {
    const key = 'reto-' + date + '-' + id;
    if (appState.tasks.some(t => t.id === key)) continue;
    appState.tasks.push({
      id:key, day:getTodayName(), slot:'Semanal', dueTime:'11:59 PM',
      title:'Reto de organización completa',
      description:'Reto opcional. Organiza una zona común amplia y documenta el resultado. Al aprobarse ganas un comodín Día libre.',
      photoReq:'Foto del resultado completo.',
      checklist:['Elegí una zona común con permiso','Separé los objetos por categoría',
        'Limpié las superficies accesibles','Organicé los objetos por uso',
        'Dejé despejadas las zonas de paso','Revisé que todo estuviera en su lugar',
        'Verifiqué el resultado con otra persona','Tomé una foto clara del resultado'],
      assigneeId:id, originalOwnerId:id, status:'pending', isExtra:true, isWildcard:true,
      wildcardType:'free_day', wildcardDate:date, photo:null
    });
    count++;
  }
  return count;
}

function awardWildcard(t) {
  if (t.wildcardType !== 'free_day') return;
  if (!appState.wildcardTokens) appState.wildcardTokens = [];
  const id = 'token-' + t.id;
  if (appState.wildcardTokens.some(x => x.id === id)) return;
  appState.wildcardTokens.push({id, personId:t.assigneeId, type:'free_day', status:'available'});
  addNotification(t.assigneeId,'extra','Comodín conseguido','Ganaste un Día libre. Puedes usar uno por día.');
}

function myWildcardCount(pid) {
  return (appState.wildcardTokens || []).filter(x => x.personId === pid && x.status === 'available').length;
}

function renderMyWildcards() {
  if (!currentUserId || !CORE_SIX.includes(currentUserId)) return '';
  const count = myWildcardCount(currentUserId), date = toLocalISODate();
  const used = (appState.wildcardTokens || []).some(x => x.personId === currentUserId && x.usedDate === date);
  return `<section class="rounded-3xl border border-violet-200 bg-violet-50 p-4 space-y-2 animate-pop">
    <div class="flex items-center justify-between gap-2"><h3 class="font-extrabold text-violet-950">🎟️ Comodines</h3>
      <span class="rounded-full bg-white px-3 py-1 text-sm font-bold text-violet-800">${count} disponibles</span></div>
    <p class="text-xs text-violet-900">Día libre cubre tus tareas pendientes de hoy. Se redistribuyen sin deuda para ti. Gana uno completando el reto de organización y enviando la foto.</p>
    <button onclick="useFreeDay()" ${!count || used ? 'disabled' : ''} class="w-full rounded-xl bg-violet-700 disabled:bg-slate-300 text-white p-2.5 text-sm font-bold">${used ? 'Ya usaste un comodín hoy' : 'Usar Día libre'}</button>
  </section>`;
}

function freeDayPlan(pid) {
  const date = toLocalISODate(), now = Date.now();
  if (now + 7200000 > Date.parse(nextLocalMidnight())) return {error:'Ya no quedan dos horas antes de medianoche.'};
  const tasks = appState.tasks.filter(t => t.assigneeId === pid && t.status === 'pending' &&
    !t.isWildcard && !t.fromDeserterId && canWorkTaskToday(t) && !isTaskOverdue(t));
  if (!tasks.length) return {error:'No tienes tareas pendientes de hoy para cubrir.'};
  const recipients = CORE_SIX.filter(id => id !== pid &&
    !(appState.wildcardTokens || []).some(x => x.personId === id && x.usedDate === date));
  if (!recipients.length) return {error:'No hay personas disponibles para cubrir las tareas.'};
  const loads = Object.fromEntries(recipients.map(id => [id, appState.tasks.filter(t =>
    t.assigneeId === id && !t.isWildcard && !t.previousWeekStart && t.day === getTodayName() &&
    ['pending','review','completed','swap_pending'].includes(t.status)
  ).reduce((sum,t) => sum + (TASK_WEIGHTS[t.title] || 2), 0)]));
  const plan = [];
  const added = Object.fromEntries(recipients.map(id => [id,0]));
  const daily = schedulesForDay(appState.schedules, getTodayName(), appState.weekStartDate);
  const endOfDay = Date.parse(nextLocalMidnight()) - 1;
  const midnight = new Date(now); midnight.setHours(0,0,0,0);
  const earliest = id => {
    const av = daily[id] || {};
    for (const [key, hour, end] of [['m',0,12],['t',12,19],['n',19,24]]) {
      const start = Math.max(now, midnight.getTime() + hour*3600000);
      if (av[key] && start < midnight.getTime() + end*3600000 && start + 7200000 <= endOfDay) return start;
    }
    return Infinity;
  };
  for (const t of tasks.sort((a,b) => (TASK_WEIGHTS[b.title] || 2) - (TASK_WEIGHTS[a.title] || 2))) {
    const candidates = recipients.filter(id => Number.isFinite(earliest(id)) && added[id] < 2 && (!added[id] || (TASK_WEIGHTS[t.title] || 2) < 3)).sort((a,b) => {
      const penalty = id => isAvailable(daily,id,t.slot) ? 0 : 2;
      return loads[a] + penalty(a) - loads[b] - penalty(b) || a.localeCompare(b);
    });
    const owner = candidates[0];
    if (!owner) return {error:'No hay suficiente capacidad para repartir todas las tareas sin sobrecargar a alguien.'};
    added[owner]++;
    loads[owner] += TASK_WEIGHTS[t.title] || 2;
    plan.push({task:t, owner, until:new Date(Math.min(endOfDay, Math.max(taskDueTimestamp(t),earliest(owner)+7200000))).toISOString()});
  }
  return {plan};
}

window.useFreeDay = async () => {
  const pid = currentUserId, date = toLocalISODate();
  const available = () => (appState.wildcardTokens || []).find(x => x.personId === pid && x.status === 'available' && x.type === 'free_day');
  if (!available() || (appState.wildcardTokens || []).some(x => x.personId === pid && x.usedDate === date)) return;
  const preview = freeDayPlan(pid);
  if (preview.error) return showToast(preview.error,'warning');
  const decision = await askStyledDecision('Usar Día libre', 'Se cubrirán ' + preview.plan.length +
    ' tareas pendientes de hoy. Tendrán al menos dos horas para realizarlas. No se generará deuda para ti.', {label:'Usar comodín'});
  if (!decision.confirmed || !available() || date !== toLocalISODate() ||
      (appState.wildcardTokens || []).some(x => x.personId === pid && x.usedDate === date)) return;
  const result = freeDayPlan(pid);
  if (result.error) return showToast(result.error,'warning');
  const token = available(); token.status = 'used'; token.usedDate = date;
  for (const {task:t,owner,until} of result.plan) {
    t.assigneeId = owner; t.originalOwnerId = owner; t.redistributedUntil = until; t.manualAdjustment = true;
    delete t.reopenedUntil; delete t.reactivationCharge;
    t.freeDayCoveredFor = pid;
    addNotification(owner,'schedule','Tarea redistribuida',getPersonName(pid) +
      ' usó Día libre. Ahora te toca ' + t.title + '. Límite con tolerancia: ' + new Date(until).toLocaleTimeString('es-MX',{hour:'2-digit',minute:'2-digit'}) + '.',t.id);
  }
  addNotification('all','schedule','Día libre',getPersonName(pid) + ' utilizó Día libre. Sus tareas de hoy se redistribuyeron.');
  safeSave(); render(); showToast('Día libre activado. Tareas redistribuidas.');
};

window.adminCompleteTask = async (id,pid) => {
  if (!isSupervisor(currentUserId)) return;
  const t = appState.tasks.find(x => x.id === id);
  if (!t || !['pending','overdue','open_pool','failed_pool','review'].includes(t.status) ||
      (t.assigneeId !== pid && t.fromDeserterId !== pid)) return;
  if (t.previousWeekStart) return showToast('Solo se corrigen tareas de la semana actual.','warning');
  if (getTaskDateISO(t.day) > toLocalISODate()) return showToast('Todavía no corresponde a ese día.','warning');
  const decision = await askStyledDecision('Marcar completada', t.title + ' · ' + getPersonName(pid) +
    '. Se cancelará el cargo pendiente vinculado a esta tarea.', {reason:true,label:'Confirmar realización'});
  if (!decision.confirmed) return;
  if (appState.pendingTransfers.some(p => p.debtorId === pid && ['pending','scheduled'].includes(p.status)))
    return showToast('Resuelve primero los pagos pendientes del perfil.','warning');
  const debts = appState.obligations.filter(o => o.taskId === id && o.debtorId === pid);
  const record = (appState.releaseRecords || []).find(r => r.taskId === id && r.personId === pid && r.status === 'released');
  const grouped = record && appState.obligations.find(o => o.id === record.obligationId && o.taskId !== id);
  if (grouped && !debts.includes(grouped)) {
    const amount = Math.min(wholeAmount(record.amount), scheduledDebtAmount(grouped) + obligationRemaining(grouped));
    const cancelled = cancelScheduledDebt(grouped, amount);
    const forgiven = Math.min(amount - cancelled, obligationRemaining(grouped));
    grouped.forgiven = (Number(grouped.forgiven) || 0) + forgiven;
    if (forgiven) addMovement(pid,'forgiveness',forgiven,'Realización confirmada: ' + t.title,currentUserId);
  }
  for (const o of debts) {
    cancelScheduledDebt(o, scheduledDebtAmount(o));
    const remaining = obligationRemaining(o);
    if (remaining) {
      o.forgiven = (Number(o.forgiven) || 0) + remaining;
      addMovement(pid,'forgiveness',remaining,'Realización confirmada: ' + t.title,currentUserId);
    }
  }
  t.assigneeId = pid; t.status = 'completed'; t.completedAt = nowStamp();
  t.adminCompletedBy = currentUserId; t.adminCompletionReason = decision.reason;
  t.fromDeserterId = null; t.reopenedUntil = null;
  for (const r of appState.releaseRecords.filter(r => r.taskId === id && r.personId === pid && r.status === 'released')) r.status = 'completed';
  recordBoardMove(t);
  if (t.isWildcard) awardWildcard(t);
  if (t.adminValue > 0 && !t.isWildcard) awardExtraAllocation(t);
  logAdminAdjustment('task_completed',{taskId:id,personId:pid,title:t.title},decision.reason);
  addNotification(pid,'photo','Tarea completada por supervisión',t.title + ' quedó completada. Se canceló su cargo pendiente.',id);
  safeSave(); render(); showToast('Tarea completada y cargo pendiente cancelado.');
};

window.adminRemoveExtra = async id => {
  if (!isSupervisor(currentUserId)) return;
  const t = appState.tasks.find(x => x.id === id && x.isExtra && !x.isWildcard && x.status === 'pending');
  if (!t) return;
  if (!(await askStyledDecision('Eliminar extra',t.title + ' se archivará sin cargo. Los registros anteriores se conservan.',{label:'Eliminar extra'})).confirmed) return;
  t.status = 'excused'; t.excusedReason = 'Extra eliminada por supervisión';
  logAdminAdjustment('extra_removed',{taskId:id,personId:t.assigneeId,title:t.title},t.excusedReason);
  addNotification(t.assigneeId,'schedule','Extra eliminada',t.title + ' fue retirada.',id);
  safeSave(); render(); showToast('Extra retirada.');
};

function awardExtraAllocation(t) {
  if (t.allocationAwarded) return;
  t.allocationAwarded = true;
  const total = wholeAmount(t.adminValue), worker = Math.round(total * 0.15), mama = total - worker;
  const key = 'extra-allocation-' + t.id;
  if (worker && t.assigneeId !== 'mama') queueDailyReward(t.assigneeId,worker,'Parte de extra: ' + t.title,'mama',key + '-worker');
  if (mama || t.assigneeId === 'mama') queueDailyReward('mama',t.assigneeId === 'mama' ? total : mama,'Parte de extra: ' + t.title,t.assigneeId,key + '-mama');
}


function renderAdminFund() {
  const obligations = appState.obligations.filter(o => o.beneficiaryId === 'mama');
  const owed = obligations.reduce((s,o) => s + obligationRemaining(o),0);
  const scheduled = obligations.reduce((s,o) => s + scheduledDebtAmount(o),0);
  const totalDebt = FAMILY.reduce((s,p) => s + getPersonDebtUnpaid(p.id),0);
  const rows = FAMILY.filter(p => p.id !== 'amisadai').map(p => `<div class="flex justify-between gap-2 border-t py-2 text-xs">
    <span>${escapeHtml(p.name)}</span><span>Saldo ${fmtMoney(getBalance(p.id))} · Deuda ${fmtMoney(getPersonDebtUnpaid(p.id))}</span></div>`).join('');
  const payees = FAMILY.filter(p => p.id !== 'mama' && p.id !== 'amisadai').map(p => `<div class="flex justify-between text-xs py-1">
    <span>${escapeHtml(p.name)}</span><strong>${fmtMoney(getBalance(p.id))}</strong></div>`).join('');
  return `<details class="bg-white rounded-xl border border-teal-200 px-3 py-2 text-sm">
    <summary class="cursor-pointer font-bold text-teal-900">Fondo de administración · ${fmtMoney(owed + scheduled)}</summary>
    <div class="pt-3 space-y-2 max-w-lg">
      <p class="font-bold">Mamá · ${fmtMoney(owed)} pendientes + ${fmtMoney(scheduled)} al cierre</p>
      <p class="text-xs text-slate-600">Incluye cargos registrados y programados para Mamá. Los saldos son pagos pendientes de retiro.</p>
      <p class="text-xs font-bold">Deuda total registrada de la familia · ${fmtMoney(totalDebt)}</p>
      ${rows}<p class="font-bold text-xs">Saldos por pagar a integrantes</p>${payees}
    </div>
  </details>`;
}
function renderFamilyAdminTools() {
  const mamaDebt = appState.obligations.filter(o => o.beneficiaryId === 'mama').reduce((s,o) => s + obligationRemaining(o) + scheduledDebtAmount(o),0);
  const totalDebt = FAMILY.reduce((s,p) => s + getPersonDebtUnpaid(p.id),0);
  const rows = FAMILY.filter(p => p.id !== 'amisadai').map(p => `<div class="flex justify-between gap-2 border-t py-2 text-sm">
    <span>${escapeHtml(p.name)}</span><span>Saldo ${fmtMoney(getBalance(p.id))} · Deuda ${fmtMoney(getPersonDebtUnpaid(p.id))}</span></div>`).join('');
  return `<section class="space-y-3">
    <details class="bg-white rounded-3xl border border-teal-200 p-4">
      <summary class="cursor-pointer font-extrabold text-teal-900">Fondo de administración · Deudas a Mamá ${fmtMoney(mamaDebt)}</summary>
      <p class="text-xs text-slate-600 my-2">Deudas a Mamá, incluidos cargos programados. Es un registro de obligaciones, no dinero cobrado.</p>
      <p class="text-sm font-bold">Deuda total registrada ${fmtMoney(totalDebt)}</p>${rows}
    </details>
    <div class="rounded-3xl border border-rose-200 bg-rose-50 p-4 space-y-2">
      <h3 class="font-extrabold text-rose-900">Reorganizar semana</h3>
      <p class="text-xs text-rose-900">Regenera pendientes futuros y retira extras pendientes. Conserva realizadas, revisiones, deudas y saldos.</p>
      <button onclick="resetFamilyWeek()" class="bg-rose-700 text-white rounded-xl px-4 py-2 text-sm font-bold">Reiniciar pendientes</button>
    </div>
    <details class="bg-white rounded-2xl border p-4">
      <summary class="cursor-pointer font-bold">Extras pendientes</summary>
      ${appState.tasks.filter(t => t.isExtra && !t.isWildcard && t.status === 'pending' && !t.previousWeekStart).map(t =>
        `<div class="flex justify-between items-center border-t py-2 text-sm"><span>${escapeHtml(t.title)} · ${escapeHtml(getPersonName(t.assigneeId))}</span>
        <button onclick="adminRemoveExtra('${t.id}')" class="text-rose-700 font-bold">Eliminar</button></div>`).join('') || '<p class="text-xs mt-2">Sin extras pendientes.</p>'}
    </details>
  </section>`;
}

window.resetFamilyWeek = async () => {
  if (!isSupervisor(currentUserId)) return;
  const decision = await askStyledDecision('Reiniciar pendientes de la semana',
    'Se reorganizarán las tareas futuras pendientes y se archivarán las extras pendientes. Se conservan realizadas, fotos en revisión, historial, saldos y deudas.',
    {reason:true,label:'Reiniciar pendientes'});
  if (!decision.confirmed) return;
  const today = toLocalISODate();
  const protectedTasks = [], available = new Map();
  for (const t of appState.tasks) {
    if (t.previousWeekStart || t.status !== 'pending' || t.reopenedUntil || t.redistributedUntil ||
        getTaskDateISO(t.day) < today) { protectedTasks.push(t); continue; }
    if (t.isWildcard) { protectedTasks.push(t); continue; }
    if (t.isExtra) {
      t.status = 'excused'; t.excusedReason = 'Reinicio de pendientes'; protectedTasks.push(t); continue;
    }
    const key = [t.day,t.title,t.slot].join('|');
    if (!available.has(key)) available.set(key,[]);
    available.get(key).push(t);
  }
  const fresh = generateWeeklyTasks(appState.weekVariant,appState.schedules,appState.weekStartDate);
  const protectedKeys = new Map();
  for (const t of protectedTasks.filter(t => !t.previousWeekStart && !t.isExtra && !t.isWildcard && t.status !== 'excused')) {
    const key = [t.day,t.title,t.slot].join('|');
    protectedKeys.set(key,(protectedKeys.get(key) || 0)+1);
  }
  const next = [];
  for (const t of fresh) {
    if (getTaskDateISO(t.day) < today) continue;
    const key = [t.day,t.title,t.slot].join('|');
    if (protectedKeys.get(key)) { protectedKeys.set(key,protectedKeys.get(key)-1); continue; }
    const old = available.get(key)?.shift();
    next.push({...t,id:old?.id || 'reset-' + Date.now() + '-' + t.id,
      ...(old?.failureAmount != null ? {failureAmount:old.failureAmount} : {})});
  }
  for (const list of available.values()) for (const t of list) {
    t.status = 'excused'; t.excusedReason = 'Pendiente sustituido al reorganizar'; protectedTasks.push(t);
  }
  appState.tasks = [...protectedTasks,...next];
  appState.nextWeekPreview = null;
  logAdminAdjustment('week_reorganized',{personId:currentUserId},decision.reason);
  addNotification('all','schedule','Semana reorganizada','Se actualizaron los pendientes. Tus avances y saldos se conservaron.');
  safeSave(); render(); showToast('Pendientes reorganizados.');
};

