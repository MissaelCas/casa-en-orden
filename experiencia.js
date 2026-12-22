// Preferencias personales, ayuda y coordinación familiar.
const EXTRA_TEMPLATES = [
  {title:'Ordenar libros',desc:'Ordena los libros de una repisa accesible.',steps:['Separé los libros','Limpié la repisa','Acomodé los libros']},
  {title:'Organizar la mesa',desc:'Deja la mesa común limpia y despejada.',steps:['Guardé los objetos','Limpié la mesa']},
  {title:'Doblar toallas',desc:'Dobla y guarda las toallas limpias.',steps:['Doblé las toallas','Las guardé en su lugar']},
  {title:'Ordenar juegos',desc:'Organiza los juegos y sus piezas.',steps:['Clasifiqué las piezas','Guardé cada juego']}
];

window.fillExtraTemplate = select => {
  if (select.value === '') return;
  const t = EXTRA_TEMPLATES[Number(select.value)];
  if (!t) return;
  document.getElementById('extra-title').value = t.title;
  document.getElementById('extra-desc').value = t.desc;
  const steps = document.getElementById('extra-steps');
  if (steps) steps.value = t.steps.join('\n');
};

const PERSONAL_THEMES = [
  ['teal','Verde agua'],['purple','Morado'],['yellow','Amarillo'],['pastel','Pastel']
];

function personalPrefs() {
  return appState?.personalPrefs?.[currentUserId] || {theme:'teal',dark:false};
}

function applyPersonalTheme() {
  if (!currentUserId || !appState) { document.body.removeAttribute('data-family-theme'); document.body.classList.remove('family-dark'); return; }
  const prefs = personalPrefs();
  document.body.dataset.familyTheme = PERSONAL_THEMES.some(x => x[0] === prefs.theme) ? prefs.theme : 'teal';
  document.body.classList.toggle('family-dark', !!prefs.dark);
  if (document.getElementById('family-theme-style')) return;
  const style = document.createElement('style'); style.id = 'family-theme-style';
  style.textContent = `
    body[data-family-theme="teal"] {--family-accent:#0f766e;--family-bg:#faf8f5}
    body[data-family-theme="purple"] {--family-accent:#7e22ce;--family-bg:#f8f1ff}
    body[data-family-theme="yellow"] {--family-accent:#a16207;--family-bg:#fff9dd}
    body[data-family-theme="pastel"] {--family-accent:#9d4c81;--family-bg:#fff0f5}
    body[data-family-theme] {background:var(--family-bg)}
    body[data-family-theme]:not([data-family-theme="teal"]) .bg-teal-700 {background-color:var(--family-accent)!important}
    body[data-family-theme]:not([data-family-theme="teal"]) .bg-teal-600 {background-color:var(--family-accent)!important}
    body[data-family-theme]:not([data-family-theme="teal"]) .text-teal-700 {color:var(--family-accent)!important}
    body.family-dark {background:#111827!important;color:#e5e7eb;color-scheme:dark}
    body.family-dark .bg-white, body.family-dark [class~="bg-white/90"] {background:#1f2937!important}
    body.family-dark [class*="bg-slate-50"], body.family-dark [class*="bg-slate-100"],
    body.family-dark [class*="bg-teal-50"], body.family-dark [class*="bg-violet-50"],
    body.family-dark [class*="bg-amber-50"], body.family-dark [class*="bg-rose-50"],
    body.family-dark [class*="bg-indigo-50"], body.family-dark [class*="bg-emerald-50"],
    body.family-dark [class*="bg-purple-50"] {background:#263244!important}
    body.family-dark [class*="text-slate-"], body.family-dark [class*="text-teal-9"],
    body.family-dark [class*="text-violet-9"],body.family-dark [class*="text-amber-9"],
    body.family-dark [class*="text-rose-9"],body.family-dark [class*="text-indigo-9"],
    body.family-dark [class*="text-emerald-9"],body.family-dark [class*="text-purple-9"] {color:#e5e7eb!important}
    body.family-dark [class*="border-slate-"] {border-color:#475569!important}
    body.family-dark input,body.family-dark select,body.family-dark textarea {background:#1f2937;color:#f8fafc;border-color:#64748b}
    @media (prefers-reduced-motion:reduce) {body * {animation-duration:.01ms!important;transition-duration:.01ms!important}}
  `;
  document.head.appendChild(style);
}

function restoreLastSection(uid) {
  try {
    const tab = localStorage.getItem('casa-last-tab-' + uid);
    const allowed = ['mi-hoy','diaria','semanal','juego','perfiles','libres','cambios','notifs','preferencias','mi-perfil'];
    return allowed.includes(tab) || (tab === 'admin' && isSupervisor(uid)) ? tab : 'mi-hoy';
  } catch (_) { return 'mi-hoy'; }
}

function rememberPersonalView() {
  applyPersonalTheme();
  if (!currentUserId) return;
  try { localStorage.setItem('casa-last-tab-' + currentUserId,activeTab); } catch (_) {}
}

function renderPersonalSettings() {
  const p = personalPrefs();
  return `<section class="space-y-4">
    <div class="rounded-3xl bg-white border p-5 space-y-3">
      <div class="flex items-center gap-3">${avatar(currentUserId,'lg')}<div><h2 class="text-xl font-extrabold">Mi configuración</h2>
        <p class="text-sm text-slate-600">${escapeHtml(getPersonName(currentUserId))}</p></div></div>
      <button onclick="openProfileEditor()" class="rounded-xl bg-teal-700 text-white px-4 py-2 text-sm font-bold">Cambiar avatar o foto</button>
      <form onsubmit="savePersonalPrefs(event)" class="space-y-3">
        <label class="block text-sm font-bold">Estilo de color<select name="theme" class="block w-full border rounded-xl p-2 mt-1">
          ${PERSONAL_THEMES.map(([id,label]) => `<option value="${id}" ${p.theme === id ? 'selected' : ''}>${label}</option>`).join('')}
        </select></label>
        <label class="flex gap-2 items-center text-sm font-bold"><input type="checkbox" name="dark" ${p.dark ? 'checked' : ''}> Modo oscuro</label>
        <button class="rounded-xl bg-teal-700 text-white px-4 py-2 text-sm font-bold">Guardar preferencias</button>
      </form>
    </div>
    <div class="rounded-3xl bg-white border p-5 space-y-2">
      <h3 class="font-extrabold">Mi resumen</h3>${renderMemberSummary(currentUserId,currentUserId !== 'amisadai')}
      <button onclick="setTab('perfiles')" class="text-teal-700 text-sm font-bold">Ver familia</button>
      ${currentUserId !== 'amisadai' ? `<button onclick="openMyPayments()" class="text-teal-700 text-sm font-bold">Mis pagos</button>
      <button onclick="openBankAccountModal()" class="text-teal-700 text-sm font-bold">Mi cuenta de pago</button>` : ''}
    </div>
    ${renderMyWildcards()}
    ${renderRewardRequests(false)}
  </section>`;
}

window.savePersonalPrefs = e => {
  e.preventDefault(); const f = new FormData(e.target), theme = String(f.get('theme'));
  if (!currentUserId || !PERSONAL_THEMES.some(x => x[0] === theme)) return;
  if (!appState.personalPrefs) appState.personalPrefs = {};
  appState.personalPrefs[currentUserId] = {theme,dark:f.has('dark')};
  safeSave(); render(); showToast('Preferencias guardadas.');
};

function renderMemberSummary(pid, financial = false) {
  const tasks = appState.tasks.filter(t => !t.previousWeekStart && t.assigneeId === pid);
  const done = tasks.filter(t => t.status === 'completed').length;
  const covered = appState.tasks.filter(t => !t.previousWeekStart && t.coveredOwnerId === pid && t.status === 'completed').length;
  const pending = tasks.filter(t => t.status === 'pending').length;
  const review = tasks.filter(t => t.status === 'review').length;
  return `<div class="grid grid-cols-3 gap-2 text-center text-xs">
    <div class="rounded-xl bg-slate-100 p-3"><strong class="block text-lg">${done}</strong>Realizadas</div>
    <div class="rounded-xl bg-slate-100 p-3"><strong class="block text-lg">${pending}</strong>Pendientes</div>
    <div class="rounded-xl bg-slate-100 p-3"><strong class="block text-lg">${review}</strong>En revisión</div>
  </div>
  ${covered ? `<p class="text-xs text-slate-600">${covered} tareas cubiertas por otra persona.</p>` : ''}
  ${financial ? `<p class="text-sm">Saldo <strong>${fmtMoney(getBalance(pid))}</strong> · Deuda <strong>${fmtMoney(getPersonDebtUnpaid(pid))}</strong></p>` : ''}`;
}

window.openMemberProfile = pid => {
  if (!FAMILY.some(p => p.id === pid)) return;
  modal = {type:'member-profile',data:{pid}}; render();
};

function renderMemberProfile(pid) {
  const p = FAMILY.find(x => x.id === pid); if (!p) return '';
  const finance = pid !== 'amisadai' && (pid === currentUserId || isSupervisor(currentUserId));
  const today = appState.tasks.filter(t => !t.previousWeekStart && t.assigneeId === pid && t.day === getTodayName() && t.status !== 'excused');
  return `<div class="fixed inset-0 z-50 bg-slate-900/50 flex items-center justify-center p-4" onclick="closeModal()">
    <section role="dialog" class="bg-white rounded-3xl p-5 w-full max-w-md max-h-[90vh] overflow-y-auto space-y-3" onclick="event.stopPropagation()">
      <div class="flex gap-3 items-center">${avatar(pid,'lg')}<h3 class="font-extrabold text-xl">${escapeHtml(p.name)}</h3></div>
      ${renderMemberSummary(pid,finance)}
      <h4 class="font-bold text-sm">Tareas de hoy</h4>
      ${today.map(t => `<p class="text-sm border-t pt-2">${escapeHtml(t.title)} · ${escapeHtml(t.dueTime)} · ${statusBadge(t.status)}</p>`).join('') || '<p class="text-sm">Sin tareas para hoy.</p>'}
      <button onclick="closeModal()" class="w-full bg-slate-100 rounded-xl p-2 font-bold">Cerrar</button>
    </section></div>`;
}

window.openHelper = () => { modal = {type:'family-helper'}; render(); };
let helperQuestion = '';
function helperReply(question) {
  const q = String(question || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g,'').trim();
  if (!q) return 'Escribe una pregunta sobre tu calendario, saldo o premios.';
  const named = FAMILY.find(p => q.includes(p.name.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g,'')));
  if (named && named.id !== currentUserId && /saldo|deuda|pago|dinero|debe/.test(q)) {
    if (!isSupervisor(currentUserId)) return 'Ese detalle de pagos está disponible para la persona y sus supervisores.';
    return named.name + ' tiene saldo ' + fmtMoney(getBalance(named.id)) + ' y deuda registrada ' + fmtMoney(getPersonDebtUnpaid(named.id)) + '.';
  }
  if (named && named.id !== currentUserId && /tarea|quehacer|pendiente|hoy/.test(q)) {
    const list = appState.tasks.filter(t => !t.previousWeekStart && t.assigneeId === named.id &&
      t.day === getTodayName() && t.status === 'pending');
    return list.length ? 'Hoy ' + named.name + ' tiene: ' + list.map(t => t.title).join(', ') + '.' : named.name + ' no tiene pendientes registrados para hoy.';
  }
  const today = appState.tasks.filter(t => !t.previousWeekStart && t.assigneeId === currentUserId && t.day === getTodayName() && !t.isWildcard);
  const pending = today.filter(t => t.status === 'pending').sort((a,b) => taskDueTimestamp(a)-taskDueTimestamp(b));
  if (/saldo|deuda|pago|dinero/.test(q)) return 'Tu saldo disponible es ' + fmtMoney(getBalance(currentUserId)) + ' y tu deuda registrada es ' + fmtMoney(getPersonDebtUnpaid(currentUserId)) + '. Abre Familia → Mi perfil → Mis pagos para ver el detalle.';
  if (/premio|comodin|credito/.test(q)) return 'Tienes ' + extraCredits(currentUserId) + ' créditos. Cada extra libre aprobada da uno. En Mi configuración puedes canjear premios.';
  if (/siguiente|vence|hora|limite/.test(q)) return pending.length ? 'Tu siguiente pendiente es ' + pending[0].title + '. Su límite es ' + new Date(taskDueTimestamp(pending[0])).toLocaleTimeString('es-MX',{hour:'2-digit',minute:'2-digit'}) + '.' : 'No tienes pendientes para hoy.';
  if (/extra|libre/.test(q)) {
    const n = appState.tasks.filter(t => t.freeExtra && t.status === 'available_extra' && canWorkTaskToday(t)).length;
    return 'Hay ' + n + ' extras libres para hoy. Puedes tomarlas en Libres. Al aprobarse recibes su valor y un crédito.';
  }
  if (/manana|semana|lunes|martes|miercoles|jueves|viernes|sabado|domingo/.test(q)) {
    const names = ['lunes','martes','miercoles','jueves','viernes','sabado','domingo'];
    let day = names.findIndex(d => q.includes(d));
    if (q.includes('manana') && getTodayName() === 'Domingo') {
      const preview = appState.nextWeekPreview;
      if (!preview || preview.startDate !== addDaysISO(appState.weekStartDate,7))
        return 'Todavía no hay un calendario confirmado para mañana.';
      const next = preview.tasks.filter(t => t.assigneeId === currentUserId && t.day === 'Lunes');
      return next.length ? 'La vista previa de mañana incluye: ' + next.map(t => t.title).join(', ') + '.' : 'La vista previa no muestra tareas tuyas para mañana.';
    }
    if (q.includes('manana')) day = (DAYS.indexOf(getTodayName()) + 1) % 7;
    const list = appState.tasks.filter(t => !t.previousWeekStart && t.assigneeId === currentUserId &&
      t.status === 'pending' && (day < 0 || t.day === DAYS[day]));
    return list.length ? 'En esta semana tienes: ' + list.map(t => t.day + ' · ' + t.title).join(', ') + '.' : 'No encuentro pendientes tuyos para ese período de la semana actual.';
  }
  if (/hoy|tarea|quehacer|pendiente/.test(q)) return pending.length ? 'Hoy tienes ' + pending.length + ' pendientes: ' + pending.map(t => t.title).join(', ') + '.' : 'No tienes tareas pendientes de hoy.';
  if (/cambiar|organizar|administrar/.test(q)) return isSupervisor(currentUserId)
    ? 'En Admin → Perfiles abre una tarea y usa Planificar para cambiar responsable, fecha o límite.'
    : 'Puedes pedir un cambio desde una tarea normal de hoy. Tus administradores pueden ajustar el calendario.';
  return 'No tengo información suficiente para responder eso. Puedo revisar tus pendientes, límites, saldo, extras y premios.';
}

window.askHelper = e => {
  e.preventDefault(); helperQuestion = String(new FormData(e.target).get('question') || ''); render();
};
window.helperSuggestion = q => { helperQuestion = q; render(); };
window.openReminder = () => { modal = {type:'family-reminder'}; render(); };

function renderHelper() {
  return `<div class="fixed inset-0 z-50 bg-slate-900/50 flex items-center justify-center p-4" onclick="closeModal()">
    <section role="dialog" class="bg-white rounded-3xl p-5 w-full max-w-md shadow-xl space-y-3" onclick="event.stopPropagation()">
      <h3 class="text-xl font-extrabold">💬 Compa de casa</h3>
      <p class="text-xs text-slate-600">Consulto los datos actuales de esta página. Si no encuentro una respuesta, te lo digo.</p>
      <div class="flex flex-wrap gap-2">${['¿Qué tengo hoy?','¿Qué vence primero?','Mi saldo y deuda','Mis premios','Extras libres'].map(q =>
        `<button onclick="helperSuggestion('${q}')" class="rounded-xl bg-slate-100 text-xs p-2">${q}</button>`).join('')}</div>
      ${helperQuestion ? `<p class="rounded-xl bg-teal-50 p-3 text-sm" role="status">${escapeHtml(helperReply(helperQuestion))}</p>` : ''}
      <form onsubmit="askHelper(event)" class="flex gap-2"><input name="question" required maxlength="160" placeholder="Pregunta algo…" class="min-w-0 flex-1 border rounded-xl p-2 text-sm">
        <button class="bg-teal-700 text-white rounded-xl px-3 font-bold">Preguntar</button></form>
      <div class="flex justify-between text-sm font-bold"><button onclick="openReminder()" class="text-teal-700">Crear recordatorio</button><button onclick="closeModal()">Cerrar</button></div>
    </section></div>`;
}

function renderReminder() {
  const now = new Date(), local = toLocalISODate(now) + 'T' + String(now.getHours()).padStart(2,'0') + ':' + String(now.getMinutes()).padStart(2,'0');
  const list = (appState.personalReminders || []).filter(r => r.personId === currentUserId && !r.sent);
  return `<div class="fixed inset-0 z-50 bg-slate-900/50 flex items-center justify-center p-4" onclick="closeModal()">
    <form onsubmit="saveReminder(event)" class="bg-white rounded-3xl p-5 w-full max-w-md space-y-3" onclick="event.stopPropagation()">
      <h3 class="font-extrabold text-lg">Mis recordatorios</h3>
      <input name="text" required maxlength="160" placeholder="¿Qué quieres recordar?" class="w-full border rounded-xl p-2">
      <input name="at" type="datetime-local" min="${local}" required class="w-full border rounded-xl p-2">
      <p class="text-xs text-slate-600">El aviso aparece al abrir la página o mientras esté abierta.</p>
      ${list.map(r => `<div class="text-xs border-t pt-2 flex justify-between"><span>${escapeHtml(r.text)} · ${escapeHtml(r.at)}</span><button type="button" onclick="removeReminder('${r.id}')" class="text-rose-700 font-bold">Quitar</button></div>`).join('')}
      <div class="flex gap-2"><button type="button" onclick="closeModal()" class="flex-1 bg-slate-100 rounded-xl p-2">Cerrar</button>
      <button class="flex-1 bg-teal-700 text-white rounded-xl p-2 font-bold">Guardar</button></div>
    </form></div>`;
}

window.saveReminder = e => {
  e.preventDefault(); const f = new FormData(e.target), text = String(f.get('text') || '').trim(), at = String(f.get('at') || '');
  if (!text || !Number.isFinite(Date.parse(at)) || Date.parse(at) <= Date.now()) return showToast('Elige una fecha futura.','warning');
  if (!appState.personalReminders) appState.personalReminders = [];
  appState.personalReminders.push({id:'rem-' + Date.now() + '-' + Math.random().toString(36).slice(2,7),personId:currentUserId,text,at,sent:false});
  modal = null; safeSave(); render(); showToast('Recordatorio guardado.');
};
window.removeReminder = id => {
  appState.personalReminders = (appState.personalReminders || []).filter(r => !(r.id === id && r.personId === currentUserId && !r.sent));
  safeSave(); render();
};

function taskOriginalOwner(t) {
  return t.coveredOwnerId || t.fromDeserterId || t.assigneeId || t.originalOwnerId || null;
}

window.adminCompleteTask = (id,pid) => {
  const t = appState.tasks.find(x => x.id === id);
  if (!isSupervisor(currentUserId) || !t || t.previousWeekStart ||
      !['pending','review','overdue','open_pool','failed_pool'].includes(t.status) ||
      getTaskDateISO(t.day) > toLocalISODate()) return;
  modal = {type:'family-completion',data:{id,person:pid || taskOriginalOwner(t)}}; render();
};

function renderCompletion(id, selected) {
  const t = appState.tasks.find(x => x.id === id);
  if (!t || !isSupervisor(currentUserId)) return '';
  return `<div class="fixed inset-0 z-50 bg-slate-900/50 flex items-center justify-center p-4" onclick="closeModal()">
    <form onsubmit="saveCompletion(event)" onclick="event.stopPropagation()" class="bg-white rounded-3xl p-5 w-full max-w-md space-y-3">
      <h3 class="font-extrabold text-lg">Registrar cooperación</h3><p class="text-sm">${escapeHtml(t.title)} · Encargado: ${escapeHtml(getPersonName(taskOriginalOwner(t)))}</p>
      <label class="block text-sm font-bold">¿Quién la realizó?<select name="performer" class="w-full border rounded-xl p-2">
        ${FAMILY.map(p => `<option value="${p.id}" ${p.id === selected ? 'selected' : ''}>${escapeHtml(p.name)}</option>`).join('')}
      </select></label>
      <label class="block text-sm font-bold">Cargo del encargado original<select name="debt" class="w-full border rounded-xl p-2">
        <option value="forgive">Cancelar cargo pendiente</option><option value="keep">Conservar o aplicar cargo configurado</option></select></label>
      <label class="block text-sm font-bold">Nota<input name="reason" required maxlength="240" class="w-full border rounded-xl p-2"></label>
      <p class="text-xs text-slate-600">Si la hizo el encargado, se cancela su cargo pendiente. Los pagos anteriores se conservan.</p>
      <div class="flex gap-2"><button type="button" onclick="closeModal()" class="flex-1 bg-slate-100 rounded-xl p-2">Cancelar</button>
        <button class="flex-1 bg-teal-700 text-white rounded-xl p-2 font-bold">Confirmar</button></div>
    </form></div>`;
}

window.saveCompletion = e => {
  e.preventDefault(); if (!isSupervisor(currentUserId)) return;
  const f = new FormData(e.target), t = appState.tasks.find(x => x.id === modal?.data?.id);
  const performer = String(f.get('performer')), reason = String(f.get('reason') || '').trim();
  if (!t || t.previousWeekStart || !['pending','review','overdue','open_pool','failed_pool'].includes(t.status) ||
      getTaskDateISO(t.day) > toLocalISODate() || !FAMILY.some(p => p.id === performer) || !reason) return;
  const original = taskOriginalOwner(t);
  if (appState.pendingTransfers.some(p => p.debtorId === original && ['pending','scheduled'].includes(p.status)))
    return showToast('Resuelve primero los pagos pendientes del encargado.','warning');
  const record = (appState.releaseRecords || []).find(r => r.taskId === t.id && r.personId === original && r.status === 'released');
  const debts = appState.obligations.filter(o => o.taskId === t.id && o.debtorId === original);
  const grouped = record && appState.obligations.find(o => o.id === record.obligationId && o.debtorId === original);
  const forgive = performer === original || f.get('debt') === 'forgive';
  if (original && forgive) {
    const cancel = (o,limit) => {
      const scheduled = cancelScheduledDebt(o,limit);
      const remaining = Math.min(Math.max(0,limit - scheduled),obligationRemaining(o));
      o.forgiven = (Number(o.forgiven) || 0) + remaining;
      if (remaining) addMovement(original,'forgiveness',remaining,'Cooperación: ' + t.title,currentUserId);
    };
    debts.forEach(o => cancel(o,scheduledDebtAmount(o) + obligationRemaining(o)));
    if (grouped && !debts.includes(grouped)) cancel(grouped,wholeAmount(record.amount));
  } else if (original && !debts.length && !grouped && !['mama','amisadai'].includes(original)) {
    createDebtWithAutoOffset(original,'mama',taskFailureCost({...t,assigneeId:original}),'Cargo confirmado: ' + t.title,t.title,t.id);
  }
  t.coveredOwnerId = original !== performer ? original : null;
  t.assigneeId = performer; t.status = 'completed'; t.completedAt = nowStamp();
  t.fromDeserterId = null; t.reopenedUntil = null; t.redistributedUntil = null;
  t.adminCompletedBy = currentUserId; t.adminCompletionReason = reason;
  if (t.freeExtra && original !== performer) t.freeExtra = false;
  if (record) record.status = 'completed';
  for (const r of appState.helpRequests || []) if (r.taskId === t.id && r.status === 'pending')
    r.status = r.personId === performer ? 'accepted' : 'closed';
  recordBoardMove(t); awardFreeExtraCredit(t); awardExtraPayment(t);
  logAdminAdjustment('task_completed',{taskId:t.id,personId:performer,title:t.title},reason);
  for (const pid of new Set([original,performer].filter(Boolean)))
    addNotification(pid,'schedule','Cooperación registrada',getPersonName(performer) + ' realizó ' + t.title + '.',t.id);
  modal = null; safeSave(); render(); showToast('Realización registrada.');
};

window.adminPlanTask = id => {
  const t = appState.tasks.find(x => x.id === id);
  if (!isSupervisor(currentUserId) || !t || t.previousWeekStart || t.status !== 'pending' || getTaskDateISO(t.day) < toLocalISODate()) return;
  modal = {type:'family-plan',data:{id}}; render();
};

function renderTaskPlan(id) {
  const t = appState.tasks.find(x => x.id === id);
  if (!t || !isSupervisor(currentUserId)) return '';
  const date = getTaskDateISO(t.day), mins = parseTimeToMinutes(t.dueTime);
  const time = t.extraDate ? '23:59' : String(Math.floor(mins/60)).padStart(2,'0') + ':' + String(mins%60).padStart(2,'0');
  const others = appState.tasks.filter(x => x.id !== id && !x.previousWeekStart && x.status === 'pending' &&
    x.day === t.day && !x.extraDate && !t.extraDate && x.assigneeId && x.assigneeId !== t.assigneeId);
  return `<div class="fixed inset-0 z-50 bg-slate-900/50 flex items-center justify-center p-4" onclick="closeModal()">
    <form onsubmit="saveTaskPlan(event)" onclick="event.stopPropagation()" class="bg-white rounded-3xl p-5 w-full max-w-md space-y-3">
      <h3 class="font-extrabold text-lg">Planificar tarea</h3><p class="text-sm">${escapeHtml(t.title)}</p>
      <label class="block text-xs font-bold">Responsable<select name="owner" class="w-full border rounded-xl p-2">
        ${FAMILY.filter(p => p.id !== 'amisadai' || t.assigneeId === 'amisadai').map(p => `<option value="${p.id}" ${p.id === t.assigneeId ? 'selected' : ''}>${escapeHtml(p.name)}</option>`).join('')}
      </select></label>
      <div class="grid grid-cols-2 gap-2"><label class="text-xs font-bold">Fecha<input name="date" type="date" value="${date}" required class="w-full border rounded-xl p-2"></label>
        <label class="text-xs font-bold">Hora<input name="time" type="time" value="${time}" ${t.extraDate ? 'readonly' : ''} required class="w-full border rounded-xl p-2"></label></div>
      ${others.length ? `<label class="block text-xs font-bold">Intercambiar con una tarea del mismo día<select name="swap" class="w-full border rounded-xl p-2">
        <option value="">Sin intercambio</option>${others.map(x => `<option value="${x.id}">${escapeHtml(getPersonName(x.assigneeId) + ' · ' + x.title)}</option>`).join('')}
      </select></label>` : ''}
      <label class="block text-xs font-bold">Motivo<input name="reason" required maxlength="240" class="w-full border rounded-xl p-2"></label>
      <div class="flex gap-2"><button type="button" onclick="closeModal()" class="flex-1 bg-slate-100 rounded-xl p-2">Cancelar</button>
        <button class="flex-1 bg-teal-700 text-white rounded-xl p-2 font-bold">Guardar ajuste</button></div>
    </form></div>`;
}

window.saveTaskPlan = async e => {
  e.preventDefault(); if (!isSupervisor(currentUserId)) return;
  const f = new FormData(e.target), t = appState.tasks.find(x => x.id === modal?.data?.id);
  const owner = String(f.get('owner') || ''), date = String(f.get('date') || ''), time = String(f.get('time') || '');
  const reason = String(f.get('reason') || '').trim(), swap = String(f.get('swap') || '');
  if (!t || t.previousWeekStart || t.status !== 'pending' || !reason || !FAMILY.some(p => p.id === owner) ||
      !/^\d{4}-\d{2}-\d{2}$/.test(date) || !/^\d{2}:\d{2}$/.test(time) ||
      date < toLocalISODate() || date < appState.weekStartDate || date >= addDaysISO(appState.weekStartDate,7) ||
      new Date(date + 'T' + time).getTime() <= Date.now()) return showToast('Elige una fecha y hora futuras de esta semana.','warning');
  if (owner === 'amisadai' && t.assigneeId !== 'amisadai') return showToast('Asigna a Amisadai solo tareas apropiadas con supervisión.','warning');
  const other = swap && appState.tasks.find(x => x.id === swap);
  if (swap && (!other || other.status !== 'pending' || other.previousWeekStart || other.day !== t.day ||
      date !== getTaskDateISO(t.day) || other.extraDate || t.extraDate || !other.assigneeId))
    return showToast('El intercambio ya no está disponible.','warning');
  const old = t.assigneeId, nextOwner = other ? other.assigneeId : owner;
  const dayOffset = Math.round((Date.parse(date + 'T12:00:00Z') - Date.parse(appState.weekStartDate + 'T12:00:00Z'))/86400000);
  const slot = Number(time.slice(0,2)) < 12 ? 'Mañana' : Number(time.slice(0,2)) < 19 ? 'Tarde' : 'Noche';
  const daily = schedulesForDay(appState.schedules,DAYS[dayOffset],appState.weekStartDate);
  const load = appState.tasks.filter(x => x.id !== t.id && x.id !== other?.id && !x.previousWeekStart && x.assigneeId === nextOwner && x.day === DAYS[dayOffset] && ['pending','review','completed'].includes(x.status)).reduce((sum,x) => sum + (TASK_WEIGHTS[x.title] || 2),0);
  const warning = !isAvailable(daily,nextOwner,slot) ? ' Puede coincidir con su trabajo.' : load + (TASK_WEIGHTS[t.title] || 2) > 8 ? ' Revisa su carga de ese día.' : '';
  const decision = await askStyledDecision('Confirmar planificación',t.title + ' · ' + getPersonName(old) + ' → ' +
    getPersonName(nextOwner) + ' · ' + date + ' ' + time + (other ? '. Intercambio con ' + other.title + '.' : '.'));
  if (!decision.confirmed || t.status !== 'pending' || (other && other.status !== 'pending')) return;
  const offset = Math.round((Date.parse(date + 'T12:00:00Z') - Date.parse(appState.weekStartDate + 'T12:00:00Z'))/86400000);
  const [h,m] = time.split(':').map(Number);
  if (other) { other.assigneeId = old; other.originalOwnerId = old; other.manualAdjustment = true; }
  t.assigneeId = nextOwner; t.originalOwnerId = nextOwner; t.day = DAYS[offset]; t.manualAdjustment = true;
  if (t.extraDate) { t.extraDate = date; t.dueTime = '11:59 PM'; }
  else { t.dueTime = (h%12 || 12) + ':' + String(m).padStart(2,'0') + (h >= 12 ? ' PM' : ' AM'); t.slot = h < 12 ? 'Mañana' : h < 19 ? 'Tarde' : 'Noche'; }
  if (t.freeExtra && old !== nextOwner) t.freeExtra = false;
  for (const pid of new Set([old,nextOwner].filter(Boolean))) addNotification(pid,'schedule','Calendario actualizado',
    t.title + ' · ' + date + ' ' + time + ' · ' + reason + (other ? ' · Intercambio con ' + other.title : ''),t.id);
  logAdminAdjustment('task_planned',{taskId:t.id,personId:nextOwner,title:t.title},reason);
  modal = null; safeSave(); render(); showToast('Calendario actualizado.');
};


window.openFamilyReward = type => {
  if (!availableFamilyReward(type) || rewardUsedToday(currentUserId) ||
      (appState.rewardRequests || []).some(r => r.personId === currentUserId && r.status === 'pending')) return;
  modal = {type:'reward-request',data:{reward:type}}; render();
};

function renderRewardRequest(type) {
  const r = FAMILY_REWARDS.find(x => x.id === type);
  if (!r || !availableFamilyReward(type)) return '';
  const tasks = type === 'free_day' ? [] : rewardTasks(type);
  return `<div class="fixed inset-0 z-50 bg-slate-900/50 flex items-center justify-center p-4" onclick="closeModal()">
    <form onsubmit="requestFamilyReward(event)" onclick="event.stopPropagation()" class="bg-white rounded-3xl p-5 w-full max-w-md space-y-3">
      <h3 class="font-extrabold text-lg">Solicitar ${r.name}</h3><p class="text-sm">${r.desc} Supervisión confirmará el cambio.</p>
      ${type !== 'free_day' ? `<label class="block text-sm font-bold">Tarea<select name="task" onchange="updateRewardReplacement(this)" required class="w-full border rounded-xl p-2">
        <option value="">Selecciona</option>${tasks.map(t => `<option value="${t.id}">${escapeHtml(t.title)}</option>`).join('')}</select></label>` : ''}
      ${type === 'schedule' ? '<label class="block text-sm">Hora propuesta<input name="time" type="time" required class="w-full border rounded-xl p-2"></label>' : ''}
      ${type === 'replace' ? `<label class="block text-sm">Tarea propuesta<select name="replacement" required class="w-full border rounded-xl p-2">
        <option value="">Selecciona primero la tarea</option></select></label>` : ''}
      <div class="flex gap-2"><button type="button" onclick="closeModal()" class="flex-1 bg-slate-100 rounded-xl p-2">Cancelar</button>
        <button class="flex-1 bg-teal-700 text-white rounded-xl p-2 font-bold">Enviar solicitud</button></div>
    </form></div>`;
}

window.requestFamilyReward = e => {
  e.preventDefault();
  const type = modal?.data?.reward, token = availableFamilyReward(type), f = new FormData(e.target);
  if (!token || rewardUsedToday(currentUserId) || (appState.rewardRequests || []).some(r => r.personId === currentUserId && r.status === 'pending')) return;
  const taskId = String(f.get('task') || '');
  if (type !== 'free_day' && !rewardTasks(type).some(t => t.id === taskId)) return showToast('Selecciona una tarea compatible.','warning');
  if (!appState.rewardRequests) appState.rewardRequests = [];
  appState.rewardRequests.push({id:'rrp-' + Date.now() + '-' + Math.random().toString(36).slice(2,6),
    personId:currentUserId,tokenId:token.id,type,taskId,time:String(f.get('time') || ''),
    replacement:String(f.get('replacement') || ''),date:toLocalISODate(),status:'pending'});
  token.status = 'requested';
  addNotification('all','extra','Solicitud de premio',getPersonName(currentUserId) + ' solicitó ' + FAMILY_REWARDS.find(r => r.id === type).name + '.');
  modal = null; safeSave(); render(); showToast('Solicitud enviada a supervisión.');
};

function renderRewardRequests(admin = false) {
  const rows = (appState.rewardRequests || []).filter(r => r.status === 'pending' && (admin || r.personId === currentUserId));
  if (!rows.length) return '';
  return `<details class="bg-white border rounded-2xl p-3"><summary class="cursor-pointer font-bold text-sm">Solicitudes de premios · ${rows.length}</summary>
    ${rows.map(r => `<div class="border-t mt-2 pt-2 space-y-2 text-sm"><p>${escapeHtml(getPersonName(r.personId))} · ${escapeHtml(FAMILY_REWARDS.find(x => x.id === r.type)?.name || '')}</p>
      <p class="text-xs text-slate-600">${escapeHtml(appState.tasks.find(t => t.id === r.taskId)?.title || 'Día libre')}${r.time ? ' · ' + escapeHtml(r.time) : ''}${r.replacement ? ' · ' + escapeHtml(r.replacement) : ''}</p>
      ${admin ? `<button onclick="resolveRewardRequest('${r.id}',true)" class="bg-teal-700 text-white rounded-lg px-3 py-2">Aprobar</button>
        <button onclick="resolveRewardRequest('${r.id}',false)" class="bg-slate-100 rounded-lg px-3 py-2">Rechazar</button>` : ''}</div>`).join('')}
  </details>`;
}

window.resolveRewardRequest = async (id, accept) => {
  if (!isSupervisor(currentUserId)) return;
  const r = (appState.rewardRequests || []).find(x => x.id === id && x.status === 'pending');
  if (!r) return;
  const token = (appState.wildcardTokens || []).find(x => x.id === r.tokenId && x.status === 'requested');
  if (!token) return;
  if (!(await askStyledDecision(accept ? 'Aprobar premio' : 'Rechazar premio',getPersonName(r.personId) + ' · ' +
      (FAMILY_REWARDS.find(x => x.id === r.type)?.name || ''),{label:'Confirmar'})).confirmed) return;
  if (!accept) { token.status = 'available'; r.status = 'rejected'; }
  else {
    const pid = r.personId, now = Date.now(), end = Date.parse(nextLocalMidnight()) - 1;
    if (r.date !== toLocalISODate() || rewardUsedToday(pid)) {
      token.status = 'available'; r.status = 'expired';
    } else if (r.type === 'free_day') {
      const plan = freeDayPlan(pid);
      if (plan.error) return showToast(plan.error,'warning');
      for (const {task:t,owner,until} of plan.plan) {
        t.assigneeId = owner; t.originalOwnerId = owner; t.redistributedUntil = until;
        t.manualAdjustment = true; t.freeDayCoveredFor = pid; delete t.reopenedUntil; delete t.reactivationCharge;
        addNotification(owner,'schedule','Tarea redistribuida',getPersonName(pid) + ' usó Día libre. Ahora te toca ' + t.title + '. Límite ' + new Date(until).toLocaleTimeString('es-MX',{hour:'2-digit',minute:'2-digit'}),t.id);
      }
      token.status = 'used'; token.usedDate = r.date; r.status = 'accepted';
    } else {
      const t = appState.tasks.find(x => x.id === r.taskId && !x.previousWeekStart && !x.extraDate &&
        (r.type === 'reactivate' ? ((x.assigneeId === pid && x.status === 'overdue' && !x.fromDeserterId) ||
          (x.status === 'open_pool' && !x.assigneeId && x.fromDeserterId === pid)) :
        x.assigneeId === pid && x.status === 'pending' && canWorkTaskToday(x) && !isTaskOverdue(x)));
      if (!t) return showToast('La tarea ya no admite este premio. Rechaza la solicitud para devolverlo.','warning');
      if (r.type === 'extension') {
        const until = Math.min(end,taskDueTimestamp(t) + 7200000);
        if (until <= taskDueTimestamp(t)) return showToast('No queda tiempo adicional hoy.','warning');
        t.redistributedUntil = new Date(until).toISOString();
      } else if (r.type === 'schedule') {
        const until = Date.parse(toLocalISODate() + 'T' + r.time + ':00');
        if (!Number.isFinite(until) || until <= Math.max(now,taskDueTimestamp(t)) || until > end)
          return showToast('La hora propuesta ya no es válida.','warning');
        t.redistributedUntil = new Date(until).toISOString();
      } else if (r.type === 'replace') {
        if (!replacementTitles(t).includes(r.replacement)) return showToast('La sustitución ya no es válida.','warning');
        const spec = TASK_SPECS[r.replacement]; t.title = r.replacement; t.description = spec.desc;
        t.photoReq = spec.photoReq; t.checklist = [...spec.checklist]; t.manualAdjustment = true;
      } else if (r.type === 'reactivate') {
        if (now + 7200000 > end || appState.pendingTransfers.some(p => p.debtorId === pid && ['pending','scheduled'].includes(p.status)))
          return showToast('No hay dos horas disponibles o hay pagos pendientes.','warning');
        let amount = 0;
        const linked = appState.obligations.filter(o => o.taskId === t.id && o.debtorId === pid);
        const record = t.status === 'open_pool' ? findReleaseRecord(t) : null;
        const grouped = record && appState.obligations.find(o => o.id === record.obligationId && o.debtorId === pid);
        if (record && record.amount && !grouped) return showToast('Primero identifica el cargo original.','warning');
        for (const o of linked) {
          amount += cancelScheduledDebt(o,scheduledDebtAmount(o));
          const rem = obligationRemaining(o); o.forgiven = (Number(o.forgiven) || 0) + rem; amount += rem;
        }
        if (grouped && !linked.includes(grouped)) {
          const portion = Math.min(wholeAmount(record.amount),scheduledDebtAmount(grouped) + obligationRemaining(grouped));
          const cancelled = cancelScheduledDebt(grouped,portion);
          const rem = Math.min(portion - cancelled,obligationRemaining(grouped));
          grouped.forgiven = (Number(grouped.forgiven) || 0) + rem; amount += cancelled + rem;
          const stored = appState.releaseRecords.find(x => x.id === record.id);
          if (stored) stored.status = 'returned';
        }
        t.assigneeId = pid; t.fromDeserterId = null; t.bountyAmount = 0;
        t.status = 'pending'; t.reactivationCharge = amount; delete t.redistributedUntil;
        t.reopenedUntil = new Date(now + 7200000).toISOString();
      } else return;
      token.status = 'used'; token.usedDate = r.date; r.status = 'accepted';
    }
  }
  addNotification(r.personId,'extra','Solicitud de premio',r.status === 'accepted' ? 'Tu premio fue aprobado.' : 'Tu premio quedó disponible de nuevo.');
  safeSave(); render(); showToast('Solicitud resuelta.');
};


function renderFamilyDirectory() {
  return `<section class="space-y-4">
    <div class="bg-white border rounded-3xl p-5 space-y-3">
      <div class="flex items-center gap-3">${avatar(currentUserId,'lg')}<div><h2 class="text-xl font-extrabold">Mi perfil</h2>
        <p class="text-sm text-slate-600">${escapeHtml(getPersonName(currentUserId))}</p></div></div>
      <button onclick="setTab('preferencias')" class="bg-teal-700 text-white rounded-xl px-4 py-2 text-sm font-bold">Abrir mi perfil y premios</button>
    </div>
    <div><h3 class="font-extrabold text-lg">Familia</h3><p class="text-xs text-slate-600">Abre un perfil para ver su resumen.</p></div>
    <div class="grid sm:grid-cols-2 gap-3">${FAMILY.map(p => `<button onclick="openMemberProfile('${p.id}')" class="text-left bg-white border rounded-2xl p-3 flex items-center gap-3">
      ${avatar(p.id,'lg')}<span><strong class="block">${escapeHtml(p.name)}</strong><span class="text-xs text-slate-600">Ver resumen</span></span>
    </button>`).join('')}</div>
  </section>`;
}

window.offerTaskHelp = async id => {
  const t = appState.tasks.find(x => x.id === id);
  if (!t || !currentUserId || currentUserId === 'amisadai' || !canWorkTaskToday(t) ||
      !['pending','open_pool','overdue'].includes(t.status) || t.assigneeId === currentUserId) return;
  if ((appState.helpRequests || []).some(r => r.taskId === id && r.personId === currentUserId && r.status === 'pending')) return;
  const decision = await askStyledDecision('Registrar ayuda', 'Solicitarás que supervisión confirme que realizaste ' + t.title +
    '. El cargo del encargado se decidirá al revisar.',{reason:true,label:'Enviar solicitud'});
  if (!decision.confirmed) return;
  if (!appState.helpRequests) appState.helpRequests = [];
  appState.helpRequests.push({id:'help-' + Date.now() + '-' + Math.random().toString(36).slice(2,7),
    taskId:id,personId:currentUserId,reason:decision.reason,status:'pending',date:toLocalISODate()});
  addNotification('all','schedule','Ayuda solicitada',getPersonName(currentUserId) + ' informa que realizó ' + t.title + '.',id);
  safeSave(); render(); showToast('Solicitud enviada.');
};

function renderHelpRequests() {
  if (!isSupervisor(currentUserId)) return '';
  const rows = (appState.helpRequests || []).filter(r => r.status === 'pending');
  if (!rows.length) return '';
  return `<details class="bg-white border rounded-2xl p-3"><summary class="font-bold cursor-pointer">Ayuda por revisar · ${rows.length}</summary>
    ${rows.map(r => {
      const t = appState.tasks.find(x => x.id === r.taskId);
      return `<div class="border-t pt-2 mt-2 space-y-2 text-sm"><p><strong>${escapeHtml(getPersonName(r.personId))}</strong> · ${escapeHtml(t?.title || 'Tarea anterior')}</p>
        <p>${escapeHtml(r.reason)}</p>
        ${t && !t.previousWeekStart && ['pending','review','overdue','open_pool','failed_pool'].includes(t.status) ?
          `<button onclick="adminCompleteTask('${t.id}','${r.personId}')" class="rounded-lg bg-teal-700 text-white px-3 py-2">Revisar realización</button>` : ''}
        <button onclick="rejectHelpRequest('${r.id}')" class="rounded-lg bg-slate-100 px-3 py-2">Cerrar solicitud</button></div>`;
    }).join('')}</details>`;
}

window.rejectHelpRequest = async id => {
  if (!isSupervisor(currentUserId)) return;
  const r = (appState.helpRequests || []).find(x => x.id === id && x.status === 'pending');
  if (!r || !(await askStyledDecision('Cerrar solicitud','La solicitud de ayuda quedará rechazada.',{label:'Cerrar solicitud'})).confirmed) return;
  r.status = 'rejected'; addNotification(r.personId,'schedule','Solicitud cerrada','Supervisión cerró tu solicitud de ayuda.');
  safeSave(); render();
};

window.openExtraProposal = () => { if (!currentUserId || currentUserId === 'amisadai') return; modal = {type:'extra-proposal'}; render(); };
window.fillProposalTemplate = select => {
  if (select.value === '') return;
  const t = EXTRA_TEMPLATES[Number(select.value)]; if (!t) return;
  const f = select.form.elements;
  f.namedItem('title').value = t.title; f.namedItem('desc').value = t.desc; f.namedItem('steps').value = t.steps.join(String.fromCharCode(10));
};
function renderExtraProposal() {
  return `<div class="fixed inset-0 z-50 bg-slate-900/50 flex items-center justify-center p-4" onclick="closeModal()">
    <form onsubmit="saveExtraProposal(event)" onclick="event.stopPropagation()" class="bg-white rounded-3xl p-5 w-full max-w-md max-h-[90vh] overflow-y-auto space-y-3">
      <h3 class="font-extrabold text-lg">Proponer una extra libre</h3>
      <p class="text-xs text-slate-600">Supervisión revisará la propuesta antes de publicarla.</p>
      <label class="block text-xs font-bold">Plantilla<select onchange="fillProposalTemplate(this)" class="w-full border rounded-xl p-2">
        <option value="">Personalizada</option>${EXTRA_TEMPLATES.map((t,i) => `<option value="${i}">${escapeHtml(t.title)}</option>`).join('')}</select></label>
      <label class="block text-xs font-bold">Nombre<input name="title" required maxlength="100" class="w-full border rounded-xl p-2"></label>
      <label class="block text-xs font-bold">Especificaciones opcionales<textarea name="desc" maxlength="1000" class="w-full border rounded-xl p-2"></textarea></label>
      <label class="block text-xs font-bold">Pasos opcionales, uno por línea<textarea name="steps" class="w-full border rounded-xl p-2"></textarea></label>
      <label class="block text-xs font-bold">Día<input name="date" type="date" value="${toLocalISODate()}" min="${toLocalISODate()}" max="${addDaysISO(appState.weekStartDate,6)}" required class="w-full border rounded-xl p-2"></label>
      <label class="flex gap-2 text-sm"><input name="photo" type="checkbox" checked> Pedir foto</label>
      <div class="flex gap-2"><button type="button" onclick="closeModal()" class="flex-1 bg-slate-100 rounded-xl p-2">Cancelar</button>
        <button class="flex-1 bg-teal-700 text-white rounded-xl p-2 font-bold">Enviar propuesta</button></div>
    </form></div>`;
}
window.saveExtraProposal = e => {
  e.preventDefault(); if (!currentUserId || currentUserId === 'amisadai') return;
  const f = new FormData(e.target), title = String(f.get('title') || '').trim(), date = String(f.get('date') || '');
  if (!title || date < toLocalISODate() || date < appState.weekStartDate || date > addDaysISO(appState.weekStartDate,6))
    return showToast('Elige un nombre y una fecha de esta semana.','warning');
  if (!appState.extraProposals) appState.extraProposals = [];
  appState.extraProposals.push({id:'prop-' + Date.now() + '-' + Math.random().toString(36).slice(2,6),
    personId:currentUserId,title,date,desc:String(f.get('desc') || '').trim().slice(0,1000),
    steps:String(f.get('steps') || '').split(String.fromCharCode(10)).map(x => x.trim()).filter(Boolean).slice(0,20),
    photo:f.has('photo'),status:'pending'});
  addNotification('all','extra','Nueva propuesta',getPersonName(currentUserId) + ' propuso ' + title + '.');
  modal = null; safeSave(); render(); showToast('Propuesta enviada.');
};
function renderExtraProposals() {
  if (!isSupervisor(currentUserId)) return '';
  const rows = (appState.extraProposals || []).filter(p => p.status === 'pending');
  if (!rows.length) return '';
  return `<details class="bg-white border rounded-2xl p-3"><summary class="cursor-pointer font-bold">Propuestas de extras · ${rows.length}</summary>
    ${rows.map(p => `<form onsubmit="reviewExtraProposal(event,'${p.id}',true)" class="border-t mt-2 pt-3 space-y-2 text-sm">
      <strong>${escapeHtml(p.title)} · ${escapeHtml(getPersonName(p.personId))}</strong>
      <p>${escapeHtml(p.desc)} · ${escapeHtml(p.date)}</p><p class="text-xs">${escapeHtml(p.steps.join(' · '))}</p>
      <label class="block text-xs">Valor para quien la complete<input type="number" name="value" min="0" step="1" value="0" required class="border rounded-lg p-2 w-full"></label>
      <button class="bg-teal-700 text-white rounded-lg px-3 py-2 font-bold">Publicar libre</button>
      <button type="button" onclick="reviewExtraProposal(event,'${p.id}',false)" class="bg-slate-100 rounded-lg px-3 py-2">Rechazar</button>
    </form>`).join('')}</details>`;
}
window.reviewExtraProposal = async (e,id,accept) => {
  e.preventDefault(); if (!isSupervisor(currentUserId)) return;
  const p = (appState.extraProposals || []).find(x => x.id === id && x.status === 'pending');
  if (!p) return;
  const form = e.target.closest('form') || e.target, value = wholeAmount(new FormData(form).get('value') || 0);
  if (accept && (p.date < toLocalISODate() || p.date >= addDaysISO(appState.weekStartDate,7)))
    return showToast('La fecha de la propuesta ya pasó.','warning');
  if (!(await askStyledDecision(accept ? 'Publicar extra libre' : 'Rechazar propuesta',p.title,{label:'Confirmar'})).confirmed || p.status !== 'pending') return;
  p.status = accept ? 'accepted' : 'rejected';
  if (accept) {
    const offset = Math.round((Date.parse(p.date + 'T12:00:00Z') - Date.parse(appState.weekStartDate + 'T12:00:00Z'))/86400000);
    appState.tasks.push({id:'extra-' + p.id,day:DAYS[offset],slot:'Semanal',dueTime:'11:59 PM',extraDate:p.date,
      title:p.title,description:p.desc,checklist:p.steps,photoOptional:!p.photo,photoReq:p.photo ? 'Foto del resultado.' : 'Foto opcional.',
      assigneeId:null,originalOwnerId:null,fromDeserterId:null,isExtra:true,freeExtra:true,adminValue:value,status:'available_extra'});
  }
  addNotification(p.personId,'extra','Propuesta revisada',accept ? 'Tu extra se publicó.' : 'Tu propuesta no se publicó.');
  safeSave(); render(); showToast('Propuesta revisada.');
};
function processPersonalReminders() {
  let n = 0;
  for (const r of appState.rewardRequests || []) {
    if (r.status !== 'pending' || r.date === toLocalISODate()) continue;
    r.status = 'expired'; n++;
    const token = (appState.wildcardTokens || []).find(t => t.id === r.tokenId && t.status === 'requested');
    if (token) token.status = 'available';
    addNotification(r.personId,'extra','Solicitud vencida','Tu premio volvió a estar disponible.');
  }
  for (const r of appState.personalReminders || []) {
    if (r.sent || Date.parse(r.at) > Date.now()) continue;
    r.sent = true; n++;
    addNotification(r.personId,'schedule','Recordatorio personal',r.text,null,'reminder-' + r.id);
  }
  return n;
}

