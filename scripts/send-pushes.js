const { initializeApp, cert } = require('firebase-admin/app');
const { getFirestore } = require('firebase-admin/firestore');
const { getMessaging } = require('firebase-admin/messaging');

const serviceAccount = JSON.parse(process.env.FIREBASE_SERVICE_ACCOUNT);
initializeApp({ credential: cert(serviceAccount) });

const db = getFirestore();
const messaging = getMessaging();

const DAYS = ['Domingo', 'Lunes', 'Martes', 'Miércoles', 'Jueves', 'Viernes', 'Sábado'];
const TZ = 'America/Mexico_City';

function getLocalNow() {
  const str = new Date().toLocaleString('en-US', { timeZone: TZ });
  return new Date(str);
}

function toISODate(d) {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

function parseTimeToMinutes(timeStr) {
  if (!timeStr) return 23 * 60 + 59;
  const m = String(timeStr).trim().match(/^(\d{1,2}):(\d{2})\s*(AM|PM)$/i);
  if (!m) return 23 * 60 + 59;
  let h = parseInt(m[1], 10);
  const min = parseInt(m[2], 10);
  const ampm = m[3].toUpperCase();
  if (ampm === 'PM' && h !== 12) h += 12;
  if (ampm === 'AM' && h === 12) h = 0;
  return h * 60 + min;
}

const SASSY_SOON = [
  (task, min) => [`¡Ejem! 🤨`, `"${task}" no se va a hacer sola... te quedan ${min} min.`],
  (task, min) => [`Tic-tac ⏳`, `En ${min} min vence "${task}". Yo nomás te aviso antes de que Mamá saque la libreta.`],
  (task, min) => [`Alerta de flojera 🚨`, `En ${min} min se vence "${task}". ¿Ya empezaste o sigues en el cel?`]
];

const SASSY_GRACE = [
  (task) => [`¡Ya te pasaste! 😬`, `Se acabó el tiempo para "${task}". Estás en tolerancia... todavía te salvas de la deuda.`],
  (task) => [`A Mamá no le tiembla la mano 💸`, `"${task}" ya entró en tolerancia. Hazla ahorita antes de que te cueste.`]
];

const pick = (arr, ...args) => arr[Math.floor(Math.random() * arr.length)](...args);

async function sendToUser(tokensMap, userId, title, body, url = './') {
  const targets = userId === 'all' ? Object.values(tokensMap) : [tokensMap[userId]].filter(Boolean);
  for (const token of targets) {
    try {
      await messaging.send({
        token,
        notification: { title, body },
        data: { title, body, url }
      });
    } catch (err) {
      console.warn('Error enviando push:', err.message);
    }
  }
}

async function main() {
  const stateSnap = await db.doc('casa_en_orden/state').get();
  if (!stateSnap.exists) return console.log('No hay estado aún.');

  const state = JSON.parse(stateSnap.data().payload);
  const tokensSnap = await db.collection('pushTokens').get();
  const tokensMap = {};
  tokensSnap.forEach(d => {
    if (d.data().token) tokensMap[d.id] = d.data().token;
  });

  if (Object.keys(tokensMap).length === 0) return console.log('Sin tokens registrados.');

  // Registro de alertas ya enviadas para no repetir
  const sentRef = db.doc('casa_en_orden/pushSent');
  const sentSnap = await sentRef.get();
  const sent = sentSnap.exists ? sentSnap.data() : {};

  const now = getLocalNow();
  const todayISO = toISODate(now);
  const todayName = DAYS[now.getDay()];
  const nowMins = now.getHours() * 60 + now.getMinutes();

  const tasks = state.tasks || [];
  let changed = false;

  // 1) Aviso diario al iniciar el día (solo una vez por usuario)
  for (const uid of Object.keys(tokensMap)) {
    const dailyKey = `daily_${todayISO}_${uid}`;
    if (sent[dailyKey]) continue;

    const myToday = tasks
      .filter(t => t.assigneeId === uid && t.day === todayName && t.status === 'pending')
      .sort((a, b) => parseTimeToMinutes(a.dueTime) - parseTimeToMinutes(b.dueTime));

    if (myToday.length > 0 && (!state.weekStartDate || todayISO >= state.weekStartDate)) {
      const listTxt = myToday.map(t => `${t.title} (${t.dueTime})`).join(', ');
      await sendToUser(tokensMap, uid, `Tus quehaceres de hoy (${todayName})`, `Hoy tienes ${myToday.length}: ${listTxt}.`, './?go=schedule');
      sent[dailyKey] = Date.now();
      changed = true;
    }
  }

  // 2) Avisos de 30 min antes y al entrar en tolerancia
  if (!state.weekStartDate || todayISO >= state.weekStartDate) {
    for (const t of tasks) {
      if (t.day !== todayName || t.status !== 'pending' || !t.assigneeId || !tokensMap[t.assigneeId]) continue;
      const dueMins = parseTimeToMinutes(t.dueTime);
      const diff = dueMins - nowMins;

      if (diff > 0 && diff <= 30) {
        const key = `soon_${todayISO}_${t.id}`;
        if (!sent[key]) {
          const [title, body] = pick(SASSY_SOON, t.title, diff);
          await sendToUser(tokensMap, t.assigneeId, title, body, `./?go=overdue&taskId=${encodeURIComponent(t.id)}`);
          sent[key] = Date.now();
          changed = true;
        }
      }

      if (diff <= 0 && diff > -120) {
        const key = `grace_${todayISO}_${t.id}`;
        if (!sent[key]) {
          const [title, body] = pick(SASSY_GRACE, t.title);
          await sendToUser(tokensMap, t.assigneeId, title, body, `./?go=overdue&taskId=${encodeURIComponent(t.id)}`);
          sent[key] = Date.now();
          changed = true;
        }
      }
    }
  }

  // 3) Reenviar notificaciones nuevas creadas por acciones (tareas extra, cambios, horario publicado, libres)
  const notifs = (state.notifications || []).slice(0, 15);
  for (const n of notifs) {
    const key = `nt_${n.id}`;
    if (sent[key]) continue;
    // Ignorar las que ya son de tipo overdue generadas por el cliente para no duplicar
    if (n.type === 'overdue') {
      sent[key] = Date.now();
      changed = true;
      continue;
    }
    await sendToUser(tokensMap, n.userId, n.title, n.message, `./?go=${n.type}${n.taskId ? `&taskId=${encodeURIComponent(n.taskId)}` : ''}`);
    sent[key] = Date.now();
    changed = true;
  }

  if (changed) {
    await sentRef.set(sent, { merge: true });
  }
}

main().catch(err => {
  console.error(err);
  process.exit(1);
});