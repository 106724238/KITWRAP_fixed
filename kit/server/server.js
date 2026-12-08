// KITWRAP backend - Node.js 18+ / Express
// Chức năng: lưu danh sách người thân, nhận cảnh báo từ app, gửi tin nhắn Telegram (miễn phí).
// Nếu chưa có TELEGRAM_BOT_TOKEN thì chạy "chế độ demo": chỉ in tin nhắn ra console.

const express = require('express');
const fs = require('fs');
const path = require('path');

const PORT = process.env.PORT || 3000;
const BOT_TOKEN = process.env.TELEGRAM_BOT_TOKEN || '';
const DB_FILE = path.join(__dirname, 'data.json');
const MIN_GAP_MS = 20 * 1000; // chống spam: tối thiểu 20s giữa 2 cảnh báo của cùng một người

const LABELS = {
  SOS: 'Người dùng nhấn nút SOS',
  FALL: 'Phát hiện té ngã',
  HR_HIGH: 'Nhịp tim quá nhanh',
  HR_LOW: 'Nhịp tim quá chậm',
  HR_IRREGULAR: 'Nhịp tim không đều',
};

const app = express();
app.use(express.json({ limit: '50kb' }));
app.use(express.static(path.join(__dirname, '..', 'public')));

// ---------- "Cơ sở dữ liệu" bằng file JSON (đủ cho demo) ----------
function loadDB() {
  try {
    return JSON.parse(fs.readFileSync(DB_FILE, 'utf8'));
  } catch {
    return { users: {}, alerts: [] };
  }
}
function saveDB(db) {
  fs.writeFileSync(DB_FILE, JSON.stringify(db, null, 2));
}

// Mỗi thiết bị tự sinh một userId ngẫu nhiên, gửi kèm header x-user-id.
function getUser(req, res) {
  const id = req.get('x-user-id');
  if (!id || id.length < 16 || id.length > 64) {
    res.status(401).json({ error: 'Thiếu hoặc sai x-user-id' });
    return null;
  }
  const db = loadDB();
  if (!db.users[id]) db.users[id] = { name: '', contacts: [], lastAlertAt: 0 };
  return { id, db, user: db.users[id] };
}

// ---------- Telegram ----------
async function tg(method, payload) {
  if (!BOT_TOKEN) {
    console.log('[DEMO]', method, JSON.stringify(payload));
    return { ok: true, demo: true };
  }
  const r = await fetch(`https://api.telegram.org/bot${BOT_TOKEN}/${method}`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  });
  const j = await r.json();
  if (!j.ok) throw new Error(j.description || 'Telegram error');
  return j;
}

async function notifyAll(contacts, text, loc) {
  const results = await Promise.allSettled(
    contacts.map(async (c) => {
      await tg('sendMessage', { chat_id: c.chatId, text });
      if (loc) await tg('sendLocation', { chat_id: c.chatId, latitude: loc.lat, longitude: loc.lng });
    })
  );
  results.forEach((r) => { if (r.status === 'rejected') console.error('Telegram lỗi:', r.reason.message); });
  const sent = results.filter((r) => r.status === 'fulfilled').length;
  return { sent, failed: results.length - sent, demo: !BOT_TOKEN };
}

const nowVN = () => new Date().toLocaleString('vi-VN', { timeZone: 'Asia/Ho_Chi_Minh' });
const validLoc = (lat, lng) =>
  typeof lat === 'number' && typeof lng === 'number' &&
  lat >= -90 && lat <= 90 && lng >= -180 && lng <= 180;

// ---------- API ----------
app.get('/health', (req, res) => res.json({ ok: true, telegram: !!BOT_TOKEN }));

app.get('/api/profile', (req, res) => {
  const u = getUser(req, res);
  if (!u) return;
  res.json({ name: u.user.name, contacts: u.user.contacts });
});

app.put('/api/profile', (req, res) => {
  const u = getUser(req, res);
  if (!u) return;
  const name = String(req.body.name || '').slice(0, 60);
  const contacts = (Array.isArray(req.body.contacts) ? req.body.contacts : [])
    .map((c) => ({ name: String(c.name || '').slice(0, 60), chatId: String(c.chatId || '').trim() }))
    .filter((c) => /^-?\d{5,20}$/.test(c.chatId))
    .slice(0, 5);
  u.user.name = name;
  u.user.contacts = contacts;
  saveDB(u.db);
  res.json({ ok: true, contacts: contacts.length });
});

app.post('/api/alert', async (req, res) => {
  const u = getUser(req, res);
  if (!u) return;
  const { type, bpm, lat, lng } = req.body || {};
  if (!LABELS[type]) return res.status(400).json({ error: 'type không hợp lệ' });
  if (!u.user.contacts.length) return res.status(400).json({ error: 'Chưa có người thân nào' });

  const t = Date.now();
  if (t - (u.user.lastAlertAt || 0) < MIN_GAP_MS) {
    return res.status(429).json({ error: 'Vừa gửi cảnh báo, vui lòng đợi vài giây' });
  }
  u.user.lastAlertAt = t;

  const loc = validLoc(lat, lng) ? { lat, lng } : null;
  const lines = [
    '🚨 CẢNH BÁO KITWRAP',
    `${u.user.name || 'Người dùng'} có thể cần giúp đỡ!`,
    `Lý do: ${LABELS[type]}`,
  ];
  if (typeof bpm === 'number' && bpm > 0) lines.push(`Nhịp tim gần nhất: ${bpm} bpm`);
  lines.push(loc ? `Vị trí: https://maps.google.com/?q=${loc.lat},${loc.lng}` : 'Vị trí: không lấy được GPS');
  lines.push(`Thời gian: ${nowVN()}`);

  try {
    const result = await notifyAll(u.user.contacts, lines.join('\n'), loc);
    u.db.alerts.push({ userId: u.id, type, bpm: bpm || null, loc, at: new Date().toISOString(), ...result });
    u.db.alerts = u.db.alerts.slice(-200);
    saveDB(u.db);
    res.json({ ok: true, ...result });
  } catch (e) {
    res.status(502).json({ error: e.message });
  }
});

app.post('/api/cancel', async (req, res) => {
  const u = getUser(req, res);
  if (!u) return;
  u.user.lastAlertAt = 0;
  saveDB(u.db);
  const text = `✅ ${u.user.name || 'Người dùng'} báo nhầm - hiện đang an toàn. (${nowVN()})`;
  const result = await notifyAll(u.user.contacts, text, null);
  res.json({ ok: true, ...result });
});

app.post('/api/test', async (req, res) => {
  const u = getUser(req, res);
  if (!u) return;
  const text = `Tin nhắn thử từ KITWRAP. ${u.user.name || 'Người dùng'} đã thêm bạn làm người liên hệ khẩn cấp.`;
  const result = await notifyAll(u.user.contacts, text, null);
  res.json({ ok: true, ...result });
});

app.get('/api/alerts', (req, res) => {
  const u = getUser(req, res);
  if (!u) return;
  res.json(u.db.alerts.filter((a) => a.userId === u.id).slice(-20).reverse());
});

app.listen(PORT, '0.0.0.0', () => {
  console.log(`KITWRAP server chạy ở cổng ${PORT} (${BOT_TOKEN ? 'Telegram thật' : 'chế độ demo'})`);
});
