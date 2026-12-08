'use strict';
/**
 * Telegram Bot API client (server-side only — the token never leaves the server).
 * Messages are sent with parse_mode=HTML, so every user-supplied value must go
 * through escapeHtml() before being interpolated.
 */

const API = 'https://api.telegram.org';
const TIMEOUT_MS = 8000;

class TelegramError extends Error {
  constructor(message, { status = 0, retryAfter = 0, permanent = false } = {}) {
    super(message);
    this.status = status;
    this.retryAfter = retryAfter;
    this.permanent = permanent; // e.g. chat not found / bot blocked
  }
}

function hasToken() {
  return Boolean(process.env.TELEGRAM_BOT_TOKEN);
}

function escapeHtml(s) {
  return String(s == null ? '' : s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
}

async function call(method, payload) {
  const token = process.env.TELEGRAM_BOT_TOKEN;
  if (!token) throw new TelegramError('TELEGRAM_BOT_TOKEN is not configured.', { permanent: true });
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), TIMEOUT_MS);
  let response;
  try {
    response = await fetch(`${API}/bot${token}/${method}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
      signal: ctrl.signal,
    });
  } catch (err) {
    throw new TelegramError(err.name === 'AbortError' ? 'Telegram did not respond in time.' : 'Could not reach Telegram.');
  } finally {
    clearTimeout(timer);
  }
  const json = await response.json().catch(() => ({}));
  if (!json.ok) {
    const code = json.error_code || response.status;
    // Never echo the URL (it contains the token); only Telegram's description.
    throw new TelegramError(json.description || `Telegram error ${code}`, {
      status: code,
      retryAfter: (json.parameters && json.parameters.retry_after) || 0,
      permanent: code === 400 || code === 401 || code === 403 || code === 404,
    });
  }
  return json.result;
}

function sendMessage(chatId, html) {
  return call('sendMessage', {
    chat_id: chatId,
    text: html,
    parse_mode: 'HTML',
    link_preview_options: { is_disabled: true },
  });
}

function sendLocation(chatId, latitude, longitude) {
  return call('sendLocation', { chat_id: chatId, latitude, longitude });
}

/** Human-readable timestamp in Vietnam time (the project's home time zone) plus ISO UTC. */
function timestamp(date = new Date()) {
  const local = date.toLocaleString('en-GB', {
    timeZone: 'Asia/Ho_Chi_Minh', day: '2-digit', month: 'short', year: 'numeric',
    hour: '2-digit', minute: '2-digit', second: '2-digit', hour12: false,
  });
  return `${local} (ICT, UTC+7)`;
}

/** Sends one message to many chats; never throws, returns per-chat outcome counts. */
async function broadcast(chatIds, html, location) {
  const outcomes = await Promise.allSettled(chatIds.map(async (chatId) => {
    await sendMessage(chatId, html);
    if (location) await sendLocation(chatId, location.lat, location.lng);
  }));
  const errors = outcomes.filter((o) => o.status === 'rejected').map((o) => o.reason && o.reason.message);
  errors.forEach((e) => console.error('[telegram] delivery failed:', e));
  return { sent: outcomes.length - errors.length, failed: errors.length, errors };
}

module.exports = { TelegramError, call, hasToken, escapeHtml, sendMessage, sendLocation, broadcast, timestamp };
