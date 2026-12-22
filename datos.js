// Copia local de los datos familiares y cambios pendientes.
let familyDiskSnapshot = null;
let familyDiskQueue = Promise.resolve();
let familyDiskDb = null;
window.__familyOutbox = null;
window.__familyDiskReady = new Promise(resolve => {
  if (!('indexedDB' in window)) return resolve();
  try {
    const req = indexedDB.open('casa-en-orden-local', 1);
    req.onupgradeneeded = () => req.result.createObjectStore('family');
    req.onerror = () => resolve();
    req.onblocked = () => resolve();
    req.onsuccess = () => {
      familyDiskDb = req.result;
      const read = familyDiskDb.transaction('family').objectStore('family').get('snapshot');
      read.onsuccess = () => {
        familyDiskSnapshot = read.result || null;
        window.__familyOutbox = familyDiskSnapshot?.outbox || null;
        resolve();
      };
      read.onerror = () => resolve();
    };
  } catch (e) { resolve(); }
});
window.__familyDiskWrite = (state, outbox, pending) => {
  if (!familyDiskDb || !state) return;
  let snapshot;
  try { snapshot = JSON.parse(JSON.stringify({state,outbox:outbox || null,pending:!!pending})); }
  catch (e) { return; }
  familyDiskSnapshot = snapshot;
  familyDiskQueue = familyDiskQueue.catch(() => {}).then(() => new Promise(resolve => {
    try {
      const tx = familyDiskDb.transaction('family','readwrite');
      tx.objectStore('family').put(snapshot,'snapshot');
      tx.oncomplete = tx.onerror = tx.onabort = () => resolve();
    } catch (e) { resolve(); }
  }));
};
window.__familyDiskLoad = () => familyDiskSnapshot?.state ? JSON.parse(JSON.stringify(familyDiskSnapshot.state)) : null;
window.__familyDiskFlush = () => familyDiskQueue;
