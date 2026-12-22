// Aviso de versión por integrante y dispositivo.
let familyReleaseDialog = null;
let familyReleaseTimer = null;
let familyUpdateBanner = null;
window.__showFamilyRelease = uid => {
  if (!uid || syncStatus !== 'synced' || !window.__familyRelease || familyReleaseDialog || familyReleaseTimer) return;
  const release = window.__familyRelease;
  if (appState?.releaseSeenBy?.[uid] === release.version) return;
  familyReleaseTimer = setTimeout(() => {
    familyReleaseTimer = null;
    if (!currentUserId || currentUserId !== uid || modal) return;
    if (syncStatus !== 'synced' || appState?.releaseSeenBy?.[uid] === release.version) return;
    const overlay = document.createElement('div');
    overlay.className = 'fixed inset-0 z-[100] bg-slate-900/60 flex items-center justify-center p-4';
    const box = document.createElement('section');
    box.className = 'bg-white rounded-3xl p-6 w-full max-w-md space-y-4 shadow-xl animate-pop';
    box.setAttribute('role','dialog'); box.setAttribute('aria-modal','true'); box.setAttribute('aria-label','Actualización de Casa en Orden');
    const title = document.createElement('h2'); title.className = 'font-extrabold text-xl'; title.textContent = 'Casa en Orden · v' + release.version;
    const description = document.createElement('p'); description.className = 'text-sm text-slate-600'; description.textContent = 'Estos son los cambios de esta versión.';
    const list = document.createElement('ul'); list.className = 'list-disc pl-5 space-y-2 text-sm';
    release.changes.forEach(change => { const li = document.createElement('li'); li.textContent = String(change); list.appendChild(li); });
    const button = document.createElement('button'); button.className = 'bg-teal-700 text-white rounded-xl px-4 py-2 font-bold w-full'; button.textContent = 'Entendido';
    button.onclick = () => {
      overlay.remove(); familyReleaseDialog = null;
      if (currentUserId !== uid) return;
      if (!appState.releaseSeenBy) appState.releaseSeenBy = {};
      appState.releaseSeenBy[uid] = release.version;
      safeSave(); render();
    };
    box.append(title,description,list,button); overlay.appendChild(box); document.body.appendChild(overlay);
    familyReleaseDialog = overlay; button.focus();
  }, 250);
};
async function checkFamilyRelease() {
  try {
    const response = await fetch('./version.json?check=' + Date.now(), {cache:'no-store'});
    if (!response.ok) return;
    const release = await response.json();
    if (!/^\d+\.\d+\.\d+$/.test(release.version) || release.version === window.__familyRelease?.version) return;
    if (familyUpdateBanner) return;
    const banner = document.createElement('div');
    banner.className = 'fixed bottom-4 left-4 right-4 z-[90] bg-teal-800 text-white rounded-2xl p-4 shadow-xl flex items-center justify-between gap-3';
    const label = document.createElement('span'); label.textContent = 'Nueva versión disponible · ' + release.version;
    const button = document.createElement('button'); button.className = 'bg-white text-teal-900 rounded-xl px-3 py-2 font-bold text-sm'; button.textContent = 'Actualizar';
    button.onclick = async () => {
      if (syncStatus !== 'synced') { label.textContent = 'Espera a que los cambios se sincronicen.'; return; }
      if (modal && !confirm('Hay una ventana abierta. ¿Actualizar y cerrar esa ventana?')) return;
      if (window.__familyDiskFlush) await window.__familyDiskFlush();
      const url = new URL(location.href); url.searchParams.set('version',release.version); location.replace(url.href);
    };
    banner.append(label,button); document.body.appendChild(banner); familyUpdateBanner = banner;
    if (syncStatus === 'synced' && !modal && !document.activeElement?.matches('input,textarea,select,[contenteditable]')) {
      setTimeout(() => {
        if (syncStatus === 'synced' && !modal && !document.activeElement?.matches('input,textarea,select,[contenteditable]')) button.click();
      }, 1500);
    }
  } catch (e) {}
}
setInterval(checkFamilyRelease, 300000);
document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') checkFamilyRelease(); });

checkFamilyRelease();
