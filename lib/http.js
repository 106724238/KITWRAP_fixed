'use strict';
/**
 * Small HTTP helpers shared by every serverless function:
 * JSON responses, body parsing, method guards, client IP, input
 * sanitisation and a best-effort in-memory rate limiter.
 */
require('./env'); // trims stray whitespace from configuration values first

class HttpError extends Error {
  constructor(status, message, code) {
    super(message);
    this.status = status;
    this.code = code || 'ERROR';
  }
}

function send(res, status, payload) {
  res.statusCode = status;
  res.setHeader('Content-Type', 'application/json; charset=utf-8');
  res.setHeader('Cache-Control', 'no-store');
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.end(JSON.stringify(payload));
}

function fail(res, status, message, code, extra) {
  send(res, status, { ok: false, error: message, code: code || 'ERROR', ...(extra || {}) });
}

function allow(req, res, methods) {
  if (methods.includes(req.method)) return true;
  res.setHeader('Allow', methods.join(', '));
  fail(res, 405, 'Method not allowed.', 'METHOD_NOT_ALLOWED');
  return false;
}

/** Vercel parses JSON bodies for us; the local dev server does the same. */
function body(req) {
  const b = req.body;
  if (b && typeof b === 'object' && !Array.isArray(b)) return b;
  if (typeof b === 'string' && b.length) {
    try {
      const parsed = JSON.parse(b);
      if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) return parsed;
    } catch { /* fall through */ }
    throw new HttpError(400, 'Request body must be valid JSON.', 'BAD_JSON');
  }
  return {};
}

function clientIp(req) {
  const fwd = String(req.headers['x-forwarded-for'] || '').split(',')[0].trim();
  return fwd || String(req.headers['x-real-ip'] || '') || (req.socket && req.socket.remoteAddress) || 'unknown';
}

/**
 * Normalises user text: removes control characters (keeps newlines/tabs),
 * collapses runs of blank lines, trims and enforces a maximum length.
 */
function cleanText(value, max, { multiline = false } = {}) {
  let s = String(value == null ? '' : value).normalize('NFC');
  s = s.replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F​-‏‪-‮⁦-⁩]/g, '');
  s = multiline ? s.replace(/\r\n?/g, '\n').replace(/\n{3,}/g, '\n\n') : s.replace(/\s+/g, ' ');
  s = s.trim();
  return s.length > max ? s.slice(0, max) : s;
}

/** Fixed-window limiter kept per serverless instance (first line of defence). */
const buckets = new Map();
function rateLimit(key, limit, windowMs) {
  const now = Date.now();
  const entry = buckets.get(key);
  if (!entry || now - entry.start >= windowMs) {
    buckets.set(key, { start: now, count: 1 });
    if (buckets.size > 5000) {
      for (const [k, v] of buckets) if (now - v.start >= windowMs) buckets.delete(k);
    }
    return { ok: true, retryAfter: 0 };
  }
  entry.count += 1;
  if (entry.count > limit) return { ok: false, retryAfter: Math.ceil((entry.start + windowMs - now) / 1000) };
  return { ok: true, retryAfter: 0 };
}

/** Wraps a handler so thrown HttpErrors become JSON and nothing leaks a stack trace. */
function handler(fn) {
  return async (req, res) => {
    try {
      await fn(req, res);
    } catch (err) {
      if (err instanceof HttpError) return fail(res, err.status, err.message, err.code);
      console.error('[api] unhandled error:', err && err.stack ? err.stack : err);
      return fail(res, 500, 'Unexpected server error. Please try again.', 'INTERNAL');
    }
  };
}

module.exports = { HttpError, send, fail, allow, body, clientIp, cleanText, rateLimit, handler };
