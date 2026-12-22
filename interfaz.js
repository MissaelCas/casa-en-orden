
// Navegación y perfil personal.
const FAMILY_NAV_ITEMS = [
  ['mi-hoy','Hoy','home'],['diaria','Día','calendar'],['semanal','Semana','week'],
  ['libres','Tareas libres','list'],['cambios','Cambios','swap'],['juego','Juego','game'],
  ['perfiles','Familia','people'],['notifs','Notificaciones','bell'],['mi-perfil','Mi perfil','person'],
  ['preferencias','Configuración','settings']
];
const FAMILY_NAV_MODES = [
  ['auto','Adaptable'],['top','Barra superior'],['bottom','Barra inferior'],
  ['side','Barra lateral'],['menu','Menú superior']
];
const FAMILY_ICONS = {
  home:'<path d="m3 10 9-7 9 7v10h-6v-6H9v6H3z"/>',
  calendar:'<rect x="3" y="5" width="18" height="16" rx="3"/><path d="M7 3v4m10-4v4M3 10h18"/>',
  week:'<rect x="3" y="5" width="18" height="16" rx="3"/><path d="M7 3v4m10-4v4M3 10h18m-13 4h2m4 0h2m-8 3h2"/>',
  list:'<path d="m3 7 2 2 3-4m-5 9 2 2 3-4m3-5h10m-10 7h10"/>',
  swap:'<path d="M3 8h16l-4-4m6 12H5l4 4"/>',
  game:'<path d="M7 7h10c4 0 6 11 3 12-2 1-4-3-6-3h-4c-2 0-4 4-6 3C1 18 3 7 7 7zM7 10v5m-2-2h5m5-1h1m2 2h1"/>',
  people:'<circle cx="9" cy="8" r="3"/><path d="M2 20v-2a7 7 0 0 1 14 0v2m0-15a3 3 0 0 1 0 6m2 3a5 5 0 0 1 4 5v1"/>',
  bell:'<path d="M18 9a6 6 0 0 0-12 0c0 6-3 7-3 8h18c0-1-3-2-3-8m-8 11a2 2 0 0 0 4 0"/>',
  person:'<circle cx="12" cy="8" r="4"/><path d="M4 21v-2a8 8 0 0 1 16 0v2"/>',
  settings:'<path d="M4 7h16M4 17h16"/><circle cx="9" cy="7" r="3" fill="currentColor"/><circle cx="15" cy="17" r="3" fill="currentColor"/>',
  menu:'<path d="M3 6h18M3 12h18M3 18h18"/>',
  more:'<circle cx="5" cy="12" r="1"/><circle cx="12" cy="12" r="1"/><circle cx="19" cy="12" r="1"/>',
  chat:'<path d="M21 11a9 9 0 0 1-9 9H4l2-4a9 9 0 1 1 15-5z"/><path d="M8 11h8"/>',
  wallet:'<rect x="3" y="5" width="18" height="15" rx="3"/><path d="M16 11h5v5h-5a2.5 2.5 0 0 1 0-5z"/>',
  logout:'<path d="M10 4H4v16h6m4-12 4 4-4 4m-6-4h10"/>',
  shield:'<path d="m12 3 8 3v6c0 5-4 8-8 10-4-2-8-5-8-10V6z"/>'
};
function familyIcon(name) {
  return `<svg class="family-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${FAMILY_ICONS[name] || FAMILY_ICONS.more}</svg>`;
}
function familyNavItems() {
  return isSupervisor(currentUserId) ? [...FAMILY_NAV_ITEMS,['admin','Administración','shield']] : FAMILY_NAV_ITEMS;
}
function familyNavButton(id,label,icon,compact = false) {
  return `<button type="button" class="family-nav-item ${activeTab === id ? 'is-active' : ''} ${compact ? 'compact' : ''}" ${activeTab === id ? 'aria-current="page"' : ''} onclick="setTab('${id}')">${familyIcon(icon)}<span>${label}</span></button>`;
}
const previousRememberFamilyView = rememberPersonalView;
rememberPersonalView = function() {
  previousRememberFamilyView();
  if (!currentUserId) { document.body.removeAttribute('data-family-nav'); return; }
  const mode = personalPrefs().nav;
  document.body.dataset.familyNav = FAMILY_NAV_MODES.some(x => x[0] === mode) ? mode : 'auto';
};
const previousSetFamilyTab = window.setTab;
window.setTab = t => { closeFamilyPopover(); previousSetFamilyTab(t); };
let familyPopover = null;
let familyPopoverKind = '';
function closeFamilyPopover() {
  if (familyPopover) familyPopover.remove();
  familyPopover = null; familyPopoverKind = '';
}
window.openFamilyPopover = kind => {
  if (familyPopoverKind === kind) { closeFamilyPopover(); return; }
  closeFamilyPopover();
  const layer = document.createElement('div');
  layer.className = 'family-menu-layer';
  const dismiss = document.createElement('button');
  dismiss.className = 'family-menu-dismiss'; dismiss.setAttribute('aria-label','Cerrar menú');
  dismiss.onclick = closeFamilyPopover;
  const panel = document.createElement('section');
  panel.className = 'family-menu-panel ' + (kind === 'avatar' ? 'is-avatar' : 'is-sections');
  panel.setAttribute('role','dialog'); panel.setAttribute('aria-label',kind === 'avatar' ? 'Menú de perfil' : 'Secciones');
  const items = kind === 'avatar'
    ? [['mi-perfil','Mi perfil','person'],['preferencias','Configuración','settings'],['perfiles','Familia','people']]
    : familyNavItems();
  panel.innerHTML = `<div class="family-menu-heading">${kind === 'avatar' ? escapeHtml(getPersonName(currentUserId)) : 'Secciones'}</div>
    <div class="family-menu-links">${items.map(([id,label,icon]) => familyNavButton(id,label,icon)).join('')}
    ${kind === 'avatar' ? `<button class="family-nav-item family-logout" type="button" onclick="closeFamilyPopover();logout()">${familyIcon('logout')}<span>Cerrar sesión</span></button>` : ''}</div>`;
  layer.append(dismiss,panel); document.body.appendChild(layer);
  familyPopover = layer; familyPopoverKind = kind;
  panel.querySelector('button')?.focus();
};
window.closeFamilyPopover = closeFamilyPopover;
document.addEventListener('keydown', e => { if (e.key === 'Escape' && familyPopover) closeFamilyPopover(); });
renderHeader = function() {
  const user = getPerson(currentUserId), unread = getUnreadNotificationsCount(user.id);
  const payments = appState.pendingTransfers.filter(x => x.status === 'pending' && x.beneficiaryId === user.id && x.debtorId !== user.id).length;
  const quick = FAMILY_NAV_ITEMS.slice(0,3);
  const status = ({connecting:'Conectando',synced:'Al día',saving:'Guardando',offline:'Sin conexión',conflict:'Revisar cambios',error:'Guardado pendiente'})[syncStatus] || 'Estado';
  return `<header class="family-header">
    <div class="family-header-inner">
      <button type="button" class="family-menu-trigger family-icon-button" onclick="openFamilyPopover('sections')" aria-label="Abrir secciones">${familyIcon('menu')}</button>
      <div class="family-brand">${renderAnimatedLogo(34,true)}<div><strong>Casa en Orden</strong><small>Semana ${appState.weekVariant}</small></div></div>
      <div class="family-header-actions">
        <button type="button" class="family-sync ${syncStatus === 'synced' ? 'is-synced' : ''}" onclick="openSyncDetails()" aria-label="Sincronización: ${status}"><i></i><span>${status}</span></button>
        ${payments ? `<button class="family-icon-button family-badged" onclick="openMyPayments()" aria-label="Pagos pendientes">${familyIcon('wallet')}<b>${payments}</b></button>` : ''}
        <button type="button" class="family-icon-button family-badged" onclick="setTab('notifs')" aria-label="Notificaciones">${familyIcon('bell')}${unread ? `<b>${unread > 99 ? '99+' : unread}</b>` : ''}</button>
        <button type="button" class="family-avatar-button" onclick="openFamilyPopover('avatar')" aria-label="Abrir menú de ${escapeHtml(user.name)}">${avatar(user.id)}<span class="family-avatar-name">${escapeHtml(user.name)}</span><i aria-hidden="true">⌄</i></button>
      </div>
    </div>
  </header>
  <nav class="family-quick" aria-label="Acceso rápido">
    ${quick.map(([id,label,icon]) => familyNavButton(id,label,icon,true)).join('')}
    <button type="button" class="family-nav-item compact" onclick="openFamilyPopover('sections')">${familyIcon('more')}<span>Más</span></button>
  </nav>
  <aside class="family-side"><div class="family-side-title">Navegación</div>
    ${familyNavItems().map(([id,label,icon]) => familyNavButton(id,label,icon)).join('')}
  </aside>
  <button type="button" class="family-helper-bubble" onclick="openHelper()" aria-label="Abrir Compa de casa">${familyIcon('chat')}<span>Compa</span></button>`;
};

renderPersonalSettings = function() {
  const p = personalPrefs();
  return `<section class="family-page">
    <div class="family-page-heading"><span class="family-eyebrow">Personal</span><h2>Configuración</h2><p>Tu apariencia y navegación se guardan en tu perfil.</p></div>
    <form onsubmit="savePersonalPrefs(event)" class="family-settings-form">
      <fieldset class="family-panel"><legend>Apariencia</legend>
        <p class="family-muted">Elige un color para tu espacio.</p>
        <div class="family-theme-grid">${PERSONAL_THEMES.map(([id,label]) => `<label class="family-choice">
          <input type="radio" name="theme" value="${id}" ${(p.theme || 'teal') === id ? 'checked' : ''}>
          <i class="family-swatch theme-${id}"></i><span>${label}</span></label>`).join('')}</div>
        <label class="family-setting-row"><span><strong>Modo oscuro</strong><small>Reduce el brillo de la página.</small></span><input type="checkbox" name="dark" ${p.dark ? 'checked' : ''}></label>
      </fieldset>
      <fieldset class="family-panel"><legend>Navegación</legend>
        <p class="family-muted">Adaptable usa una barra superior en pantallas grandes y una inferior en móviles.</p>
        <div class="family-nav-choices">${FAMILY_NAV_MODES.map(([id,label]) => `<label class="family-choice">
          <input type="radio" name="nav" value="${id}" ${(p.nav || 'auto') === id ? 'checked' : ''}>
          <i class="family-layout-preview preview-${id}" aria-hidden="true"></i><span>${label}</span></label>`).join('')}</div>
      </fieldset>
      <button class="family-primary" type="submit">Guardar preferencias</button>
    </form>
    <section class="family-panel"><h3>Alertas del dispositivo</h3>
      <p class="family-muted">Los permisos de notificación dependen de este dispositivo.</p>
      <button type="button" class="family-secondary" onclick="requestNotificationPermission()">Activar o revisar alertas</button>
      <button type="button" class="family-secondary" onclick="openReminder()">Mis recordatorios</button>
    </section>
  </section>`;
};
const FAMILY_EXTRA_THEMES = [['sky','Cielo'],['forest','Bosque'],['coral','Coral']];
PERSONAL_THEMES.push(...FAMILY_EXTRA_THEMES);
window.savePersonalPrefs = e => {
  e.preventDefault(); const f = new FormData(e.target), theme = String(f.get('theme')), nav = String(f.get('nav'));
  if (!currentUserId || !PERSONAL_THEMES.some(x => x[0] === theme) || !FAMILY_NAV_MODES.some(x => x[0] === nav)) return;
  if (!appState.personalPrefs) appState.personalPrefs = {};
  appState.personalPrefs[currentUserId] = {...personalPrefs(),theme,nav,dark:f.has('dark')};
  safeSave(); render(); showToast('Preferencias guardadas.');
};

function renderMyFamilyProfile() {
  const uid = currentUserId, user = getPerson(uid);
  const tasks = appState.tasks.filter(t => !t.previousWeekStart && t.assigneeId === uid && t.status !== 'excused');
  const done = tasks.filter(t => t.status === 'completed').length;
  const pct = tasks.length ? Math.round(done * 100 / tasks.length) : 0;
  return `<section class="family-page">
    <div class="family-profile-head">${avatar(uid,'lg')}<div><span class="family-eyebrow">Mi perfil</span><h2>${escapeHtml(user.name)}</h2></div>
      <button class="family-secondary" onclick="openProfileEditor()">Cambiar avatar</button>
    </div>
    <section class="family-panel"><h3>Actividad semanal</h3>
      <div class="family-metrics"><div><strong>${done}</strong><span>Realizadas</span></div>
      <div><strong>${tasks.filter(t => t.status === 'pending').length}</strong><span>Pendientes</span></div>
      <div><strong>${tasks.filter(t => t.status === 'review').length}</strong><span>En revisión</span></div></div>
      <div class="family-progress" role="progressbar" aria-label="Progreso semanal" aria-valuenow="${pct}" aria-valuemin="0" aria-valuemax="100"><i style="width:${pct}%"></i></div>
      <p class="family-muted">${pct}% de tareas completadas esta semana.</p>
    </section>
    ${uid !== 'amisadai' ? `<section class="family-panel"><h3>Balance y pagos</h3>
      <div class="family-metrics"><div><strong>${fmtMoney(getBalance(uid))}</strong><span>Saldo</span></div>
      <div><strong>${fmtMoney(getPersonDebtUnpaid(uid))}</strong><span>Deuda</span></div></div>
      <div class="family-inline-actions"><button class="family-secondary" onclick="openMyPayments()">Mis pagos</button>
      <button class="family-secondary" onclick="openBankAccountModal()">Cuenta de pago</button>
      ${getPersonDebtUnpaid(uid) > 0 ? '<button class="family-primary" onclick="openDebtTransferModal()">Registrar abono</button>' : ''}</div>
      ${renderPersonalPayments()}
    </section>` : ''}
    ${renderMyWildcards()}
    ${renderRewardRequests(false)}
    <div class="family-inline-actions"><button class="family-secondary" onclick="setTab('preferencias')">${familyIcon('settings')} Configuración</button>
      <button class="family-secondary" onclick="setTab('perfiles')">${familyIcon('people')} Ver familia</button></div>
  </section>`;
}


FAMILY_NAV_MODES.push(['drawer','Menú lateral']);
renderHelper = function() {
  return `<div class="family-helper-overlay" onclick="closeModal()">
    <section role="dialog" aria-modal="true" aria-label="Compa de casa" class="family-helper-panel" onclick="event.stopPropagation()">
      <div class="family-helper-heading"><h3 class="font-extrabold text-lg">${familyIcon('chat')} Compa de casa</h3>
        <button type="button" class="family-secondary" onclick="closeModal()" aria-label="Cerrar asistente">Cerrar</button></div>
      <p class="family-muted">Consulto tus datos actuales. Si no encuentro una respuesta, te lo digo.</p>
      <div class="family-inline-actions">${['¿Qué tengo hoy?','¿Qué vence primero?','Mi saldo y deuda','Mis premios','Extras libres'].map(q =>
        `<button type="button" class="family-chip" onclick="helperSuggestion('${q}')">${q}</button>`).join('')}</div>
      ${helperQuestion ? `<p class="family-helper-answer" role="status">${escapeHtml(helperReply(helperQuestion))}</p>` : ''}
      <form onsubmit="askHelper(event)" class="family-helper-form"><input name="question" required maxlength="160" placeholder="Pregunta algo…" aria-label="Tu pregunta">
        <button class="family-primary" type="submit">Enviar</button></form>
      <button type="button" class="family-secondary" onclick="openReminder()">Mis recordatorios</button>
    </section></div>`;
};


function renderMobileFamilyWeek(rows) {
  return `<div class="family-week-mobile" aria-label="Semana por días">
    ${DAYS.map(day => {
      const tasks = appState.tasks.filter(t => !t.previousWeekStart && !t.isExtra && t.status !== 'excused' &&
        t.day === day && (!weeklyOnlyMine || t.assigneeId === currentUserId) && rows.some(r => r.match(t)));
      return `<details class="family-week-day" ${day === getTodayName() ? 'open' : ''}>
        <summary><strong>${day}</strong><span>${day === getTodayName() ? 'Hoy · ' : ''}${tasks.length} tareas</span></summary>
        <div class="family-week-day-content">${renderGroupedTasks(tasks,true)}</div>
      </details>`;
    }).join('')}
  </div>`;
}

