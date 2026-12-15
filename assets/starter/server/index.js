import fs from 'node:fs';
import http from 'node:http';
import net from 'node:net';
import path from 'node:path';
import { config } from './config.js';
import { match, sendJson, serveStatic, compressed } from './http.js';
import { HttpError, escapeHtml, baseUrl } from './util.js';
import { pageMeta } from './routes.js';

const SECURITY_HEADERS = {
  'X-Content-Type-Options': 'nosniff',
  'Referrer-Policy': 'same-origin',
  'X-Frame-Options': 'DENY',
  'Content-Security-Policy': [
    "default-src 'self'",
    "img-src 'self' data: blob:",
    "media-src 'self' blob:",
    "style-src 'self' 'unsafe-inline'",
    "script-src 'self'",
    "connect-src 'self'",
    "font-src 'self'",
    "base-uri 'none'",
    "form-action 'self'",
    "frame-ancestors 'none'",
  ].join('; '),
};

let template = null;
let templateMtime = 0;
function loadTemplate() {
  const file = path.join(config.publicDir, 'index.html');
  const mtime = fs.statSync(file).mtimeMs;
  if (!template || mtime !== templateMtime) {
    template = fs.readFileSync(file, 'utf8');
    templateMtime = mtime;
  }
  return template;
}

/** 输出入口页面。标题和简介在服务端填好，分享到微信、QQ 时才显示得出来 */
function servePage(req, res, pathname) {
  const origin = baseUrl(req);
  const meta = pageMeta(pathname);
  const { title, desc, index } = meta || { title: config.siteName, desc: '', index: false };
  const html = loadTemplate()
    .replaceAll('{{TITLE}}', escapeHtml(title))
    .replaceAll('{{DESC}}', escapeHtml(desc.replace(/\s+/g, ' ').slice(0, 120)))
    .replaceAll('{{URL}}', escapeHtml(origin + pathname))
    .replaceAll('{{SITE}}', escapeHtml(config.siteName))
    .replaceAll('{{ROBOTS}}', index ? 'index,follow' : 'noindex');
  const { body, enc } = compressed(`page:${html.length}:${title}:${desc}:${origin}${pathname}`, Buffer.from(html), String(req.headers['accept-encoding'] || ''));
  const headers = {
    ...SECURITY_HEADERS,
    'Content-Type': 'text/html; charset=utf-8',
    'Cache-Control': 'no-cache',
    Vary: 'Accept-Encoding',
    'Content-Length': body.length,
  };
  if (enc) headers['Content-Encoding'] = enc;
  res.writeHead(meta ? 200 : 404, headers);
  res.end(req.method === 'HEAD' ? undefined : body);
}

function sameOrigin(req) {
  const origin = req.headers.origin;
  if (!origin || origin === 'null') return !origin;
  try {
    const host = (config.trustProxy && req.headers['x-forwarded-host']) || req.headers.host;
    return new URL(origin).host === String(host).split(',')[0].trim();
  } catch {
    return false;
  }
}

async function handle(req, res) {
  const url = new URL(req.url, 'http://x');
  const pathname = url.pathname.replace(/\/{2,}/g, '/');
  const method = req.method === 'HEAD' ? 'GET' : req.method;

  if (!['GET', 'POST', 'PUT', 'PATCH', 'DELETE'].includes(method)) {
    throw new HttpError(405, '不支持的请求');
  }
  // 写操作必须来自本站页面发出的请求，防止别的网站冒用登录状态
  if (method !== 'GET' && (!req.headers['x-requested-with'] || !sameOrigin(req))) {
    throw new HttpError(403, '请求来源不对，请刷新页面再试');
  }

  const m = match(method, pathname);
  if (m?.handler) return m.handler(req, res, { params: m.params, query: url.searchParams });
  if (m?.methodNotAllowed) throw new HttpError(405, '不支持的请求');
  if (pathname.startsWith('/api/')) throw new HttpError(404, '没有这个接口');
  if (method !== 'GET') throw new HttpError(405, '不支持的请求');

  if (pathname !== '/' && (await serveStatic(req, res, pathname))) return;
  if (/\.[a-z0-9]{2,5}$/i.test(pathname)) throw new HttpError(404, '文件不存在');
  servePage(req, res, pathname);
}

export const server = http.createServer((req, res) => {
  handle(req, res).catch((err) => {
    const status = err instanceof HttpError ? err.status : 500;
    if (status >= 500) console.error('[error]', req.method, req.url, err);
    if (res.headersSent) return res.destroy();
    // 请求体可能还没读完，读掉它再回应，避免连接被重置
    if (!req.readableEnded) req.resume();
    sendJson(res, status, {
      error: status >= 500 ? '服务器出了点问题，请稍后再试' : err.message,
      ...(err.extra || {}),
    });
  });
});
server.headersTimeout = 60 * 1000;
server.keepAliveTimeout = 65 * 1000;

function answers(port) {
  const hosts = config.host === '127.0.0.1' || config.host === 'localhost' || ['0.0.0.0', '::'].includes(config.host)
    ? ['127.0.0.1', '::1'] : [config.host];
  return Promise.all(hosts.map(host => new Promise(resolve => {
    const socket = net.connect({ port, host });
    const done = ok => { socket.destroy(); resolve(ok); };
    socket.setTimeout(500, () => done(false));
    socket.once('connect', () => done(true));
    socket.once('error', () => done(false));
  }))).then(r => r.some(Boolean));
}

// 测试时由测试自己决定监听哪个端口
if (process.env.NODE_ENV !== 'test') {
  function failed(err) {
    if (err.code !== 'EADDRINUSE') throw err;
    if (config.autoPort && config.port !== 0) {
      console.warn(`默认端口 ${config.port} 已占用，正在另选本机端口。`);
      config.port = 0;
      server.once('error', failed);
      server.listen(0, config.host);
      return;
    }
    console.error(`端口 ${config.port} 已占用，请检查服务或指定其他端口，例如 PORT=3100 npm start。`);
    process.exitCode = 1;
  }
  server.once('error', failed);
  server.once('listening', () => {
    server.off('error', failed);
    config.port = server.address().port;
    const host = ['0.0.0.0', '::'].includes(config.host) ? 'localhost' : config.host;
    const address = host.includes(':') ? `[${host}]` : host;
    console.log(`${config.siteName} 已启动：http://${address}:${config.port}`);
    console.log(`数据目录：${config.dataDir}`);
  });
  // macOS 等系统允许别的程序占着 0.0.0.0:端口 时再绑 127.0.0.1:同一端口，listen 不报错，
  // 新服务会悄悄挡在原服务前面。所以先连一下，有程序应答就按已占用处理。
  if (config.port !== 0 && await answers(config.port)) failed({ code: 'EADDRINUSE' });
  else server.listen(config.port, config.host);
  for (const sig of ['SIGINT', 'SIGTERM']) {
    process.on(sig, () => {
      server.close(() => process.exit(0));
      setTimeout(() => process.exit(0), 3000).unref();
    });
  }
}
