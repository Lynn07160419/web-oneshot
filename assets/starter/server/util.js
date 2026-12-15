import crypto from 'node:crypto';
import { config } from './config.js';

export class HttpError extends Error {
  constructor(status, message, extra) {
    super(message);
    this.status = status;
    this.extra = extra;
  }
}
export const bad = (msg, extra) => new HttpError(400, msg, extra);

export const rid = (bytes = 12) => crypto.randomBytes(bytes).toString('base64url');

const SLUG_CHARS = 'abcdefghjkmnpqrstuvwxyz23456789';
export function newSlug(len = 7) {
  const buf = crypto.randomBytes(len);
  let s = '';
  for (let i = 0; i < len; i++) s += SLUG_CHARS[buf[i] % SLUG_CHARS.length];
  return s;
}

export const sha256 = (s) => crypto.createHash('sha256').update(s).digest('hex');

export function scrypt(secret, salt) {
  return new Promise((resolve, reject) => {
    crypto.scrypt(secret.normalize('NFKC'), salt, 64, { N: 16384, r: 8, p: 1 }, (err, key) =>
      err ? reject(err) : resolve(key.toString('hex')),
    );
  });
}

export function safeEqualHex(a, b) {
  const x = Buffer.from(a, 'hex');
  const y = Buffer.from(b, 'hex');
  return x.length === y.length && crypto.timingSafeEqual(x, y);
}

/** 密保答案不区分大小写、空格和全半角 */
export const normAnswer = (s) => s.normalize('NFKC').toLowerCase().replace(/\s+/g, '');

export const charLen = (s) => [...s].length;

// 控制字符、零宽字符、行分隔符（用码点写，避免源码里出现不可见字符）
const CONTROL_CHARS = new RegExp('[' + [[0, 8], [0xb, 0x1f], [0x7f, 0x7f], [0x200b, 0x200b], [0x2028, 0x2029], [0xfeff, 0xfeff]]
  .map(([a, b]) => `\\u{${a.toString(16)}}-\\u{${b.toString(16)}}`).join('') + ']', 'gu');

/** 去掉控制字符，统一换行，压掉多余的空行 */
export function cleanText(s, { multiline = true } = {}) {
  if (typeof s !== 'string') return '';
  let t = s.replace(/\r\n?/g, '\n').replace(CONTROL_CHARS, '');
  if (!multiline) t = t.replace(/\s+/g, ' ');
  else t = t.replace(/[ \t]+\n/g, '\n').replace(/\n{3,}/g, '\n\n');
  return t.trim();
}

// ---- 简单的内存限流：固定时间窗 ----
const buckets = new Map();
export function rateLimit(key, max, windowMs, msg = '操作太频繁了，歇一会儿再试') {
  const t = Date.now();
  let b = buckets.get(key);
  if (!b || t > b.reset) {
    b = { n: 0, reset: t + windowMs };
    buckets.set(key, b);
  }
  b.n++;
  if (b.n > max) throw new HttpError(429, msg);
}
setInterval(() => {
  const t = Date.now();
  for (const [k, b] of buckets) if (t > b.reset) buckets.delete(k);
}, 60_000).unref();

export function clientIp(req) {
  if (config.trustProxy) {
    const xf = req.headers['x-forwarded-for'];
    if (xf) return String(xf).split(',')[0].trim();
  }
  return req.socket.remoteAddress || 'unknown';
}

export function isHttps(req) {
  if (config.siteUrl) return config.siteUrl.startsWith('https://');
  if (config.trustProxy && req.headers['x-forwarded-proto']) {
    return String(req.headers['x-forwarded-proto']).split(',')[0].trim() === 'https';
  }
  return Boolean(req.socket.encrypted);
}

export function baseUrl(req) {
  if (config.siteUrl) return config.siteUrl;
  const host = (config.trustProxy && req.headers['x-forwarded-host']) || req.headers.host || `localhost:${config.port}`;
  return `${isHttps(req) ? 'https' : 'http'}://${String(host).split(',')[0].trim()}`;
}

export const escapeHtml = (s) =>
  String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);

/** 按配置的时区把时间戳拆成年月日时分 */
export function localParts(ts) {
  const d = new Date(ts + config.tzOffsetHours * 3600 * 1000);
  return {
    y: d.getUTCFullYear(),
    m: d.getUTCMonth() + 1,
    d: d.getUTCDate(),
    h: d.getUTCHours(),
    min: d.getUTCMinutes(),
  };
}
export function fmtDate(ts, withTime = false) {
  const p = localParts(ts);
  const base = `${p.y}年${p.m}月${p.d}日`;
  return withTime ? `${base} ${String(p.h).padStart(2, '0')}:${String(p.min).padStart(2, '0')}` : base;
}
