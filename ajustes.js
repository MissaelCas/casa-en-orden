// Solicitudes y ajustes manuales del calendario familiar.
function releaseCostForTask(t) {
  return getTaskCost(t.assigneeId);
}

function weeklyReleaseSummary(pid) {
  const tasks = appState.tasks.filter(t => !t.previousWeekStart && !t.fromDeserterId &&
    (t.assigneeId === pid || t.originalOwnerId === pid));
  const pending = tasks.filter(t => t.assigneeId === pid && t.status === 'pending');
  const total = tasks.length || 1;
  const unit = wholeAmount(BASE_POOL / total);
  return { total, unit, pending, debt: wholeAmount(pending.length * unit) };
}

window.releaseSingleTask = taskId => {
  const t = appState.tasks.find(x => x.id === taskId);
  if (!t || t.assigneeId !== currentUserId || t.status !== 'pending' || isTaskOverdue(t) ||
      ['mama', 'amisadai'].includes(currentUserId)) return;
  if (t.fromDeserterId) {
    if (!confirm('¿Devolver "' + t.title + '" a Libres? No se generará otra deuda.')) return;
    t.assigneeId = null; t.status = 'open_pool'; t.reopenedUntil = null;
    safeSave(); modal = null; render(); return showToast('La tarea volvió a Libres.');
  }
  const amount = releaseCostForTask(t);
  const balance = getBalance(currentUserId);
  const offset = Math.min(balance, amount);
  if (!confirm('¿Liberar "' + t.title + '"?\nCargo: ' + fmtMoney(amount) +
    '\nDescuento de balance: ' + fmtMoney(offset) + '\nDeuda pendiente nueva: ' + fmtMoney(amount - offset) +
    '\nLa tarea quedará disponible para otra persona.')) return;
  const res = createDebtWithAutoOffset(currentUserId, 'mama', amount,
    'Tarea liberada: ' + t.title, t.title, t.id);
  appState.releaseRecords.unshift({
    id: 'rel-' + Date.now() + '-' + t.id, taskId: t.id, personId: currentUserId,
    obligationId: res.obligationId || null, amount, kind: 'single', status: 'released',
    weekStart: t.previousWeekStart || appState.weekStartDate, createdAt: new Date().toISOString()
  });
  t.fromDeserterId = currentUserId; t.assigneeId = null; t.status = 'open_pool';
  t.bountyAmount = amount; t.reopenedUntil = null;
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

window.adminReturnReleasedTask = taskId => {
  if (!isSupervisor(currentUserId)) return;
  const t = appState.tasks.find(x => x.id === taskId);
  if (!t || t.status !== 'open_pool' || t.assigneeId || !t.fromDeserterId) return;
  const record = findReleaseRecord(t);
  const debt = appState.obligations.find(o => o.id === record.obligationId && o.debtorId === record.personId);
  if (!debt && record.amount > 0)
    return showToast('No se pudo identificar el cargo original. Revisa la deuda en Ajustes antes de devolver la tarea.', 'warning');
  if (appState.pendingTransfers.some(x => x.debtorId === record.personId && x.status === 'pending'))
    return showToast('Resuelve primero el pago en revisión de este perfil.', 'warning');
  const amount = Math.min(wholeAmount(record.amount), debt ? obligationRemaining(debt) : 0);
  const reason = (prompt('Motivo para devolver la tarea:') || '').trim();
  if (!reason) return;
  if (!confirm('¿Devolver "' + t.title + '" a ' + getPersonName(record.personId) +
    ' con 2 horas? Se condonarán ' + fmtMoney(amount) + ' de la deuda pendiente. Los pagos anteriores se conservan.')) return;
  if (debt && amount) {
    debt.forgiven = (Number(debt.forgiven) || 0) + amount;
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

window.applyFamilySchedulePreset = () => {
  if (!isSupervisor(currentUserId)) return;
  if (!confirm('¿Aplicar los turnos familiares y recalcular solo las tareas pendientes? Se conservarán las tareas realizadas y en revisión.')) return;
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

window.requestReactivation = () => {
  const t = findReactivationTask(modal?.data?.taskId);
  if (!t || t.assigneeId !== currentUserId || t.status !== 'overdue' || t.fromDeserterId) return;
  if (appState.reactivationRequests.some(r => r.taskId === t.id && r.status === 'pending'))
    return showToast('Ya tienes una solicitud pendiente.', 'info');
  const reason = (prompt('¿Qué pasó? Escribe el motivo para solicitar dos horas adicionales.') || '').trim();
  if (!reason) return;
  appState.reactivationRequests.unshift({
    id: 'rr-' + Date.now() + '-' + Math.random().toString(36).slice(2, 7),
    taskId: t.id, personId: currentUserId, title: t.title, reason: reason.slice(0, 240),
    status: 'pending', createdAt: new Date().toISOString()
  });
  addNotification('giovanni', 'schedule', 'Solicitud de reactivación',
    getPersonName(currentUserId) + ' solicita reactivar ' + t.title + '.', t.id);
  modal = null; safeSave(); render(); showToast('Solicitud enviada a supervisión.');
};

window.respondReactivation = (id, accept) => {
  if (!isSupervisor(currentUserId)) return;
  const r = appState.reactivationRequests.find(x => x.id === id && x.status === 'pending');
  if (!r) return;
  const source = findReactivationTask(r.taskId);
  if (!source || source.status !== 'overdue' || source.assigneeId !== r.personId) {
    r.status = 'rejected'; safeSave(); render(); return showToast('La tarea ya cambió de estado.', 'warning');
  }
  if (accept) {
    if (appState.pendingTransfers.some(x => x.debtorId === r.personId && x.status === 'pending'))
      return showToast('Resuelve primero el pago en revisión de este perfil.', 'warning');
    const linked = appState.obligations.filter(o => o.taskId === r.taskId && o.debtorId === r.personId);
    const debts = linked.filter(o => obligationRemaining(o) > 0);
    const amount = debts.reduce((sum, o) => sum + obligationRemaining(o), 0);
    const task = appState.tasks.find(t => t.id === r.taskId) || { ...source };
    if (!appState.tasks.includes(task)) appState.tasks.push(task);
    debts.forEach(o => { o.forgiven = (Number(o.forgiven) || 0) + obligationRemaining(o); });
    if (amount) addMovement(r.personId, 'forgiveness', amount, 'Condonación por reactivación: ' + r.title, currentUserId);
    // Si vuelve a vencer, solo se cobra el importe que quedó condonado.
    task.reactivationCharge = wholeAmount(amount);
    task.reopenedUntil = new Date(Date.now() + 120 * 60000).toISOString();
    task.status = 'pending'; task.photo = null; task.completedAt = null; task.rejectReason = null;
    logAdminAdjustment('task_reactivated', { taskId: task.id, personId: r.personId, title: task.title, amount }, r.reason);
  }
  r.status = accept ? 'accepted' : 'rejected';
  r.resolvedBy = currentUserId; r.resolvedAt = new Date().toISOString();
  addNotification(r.personId, 'schedule', accept ? 'Tarea reactivada' : 'Solicitud rechazada',
    accept ? 'Tienes dos horas para enviar la foto de ' + r.title + '. Se condonó la deuda pendiente de esa tarea.' :
      'No se aprobó la reactivación de ' + r.title + '.', r.taskId);
  safeSave(); render(); showToast(accept ? 'Tarea reactivada por dos horas.' : 'Solicitud rechazada.');
};

window.adminReactivateTask = taskId => {
  if (!isSupervisor(currentUserId)) return;
  const t = findReactivationTask(taskId);
  if (!t || t.status !== 'overdue' || t.fromDeserterId) return;
  const reason = (prompt('Motivo para reactivar durante dos horas:') || '').trim();
  if (!reason) return;
  if (appState.pendingTransfers.some(x => x.debtorId === t.assigneeId && x.status === 'pending'))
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
  t.assigneeId = owner; t.manualAdjustment = true;
  logAdminAdjustment('task_edited', { taskId: t.id, personId: owner, title: t.title }, reason);
  addNotification(owner, 'schedule', 'Tarea ajustada', t.title + ' · ' + date + ' ' + time + ' · ' + reason, t.id);
  safeSave(); render(); showToast('Tarea actualizada.');
};
