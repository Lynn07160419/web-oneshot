// 接口测试：用临时数据目录起一个真的服务，照浏览器的方式发请求。
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

// 必须在加载服务代码之前设好环境变量
const dataDir = fs.mkdtempSync(path.join(os.tmpdir(), 'site-test-'));
process.env.DATA_DIR = dataDir;
process.env.NODE_ENV = 'test';
process.env.SITE_URL = '';

let server;
let base;

before(async () => {
  ({ server } = await import('../server/index.js'));
  await new Promise((r) => server.listen(0, '127.0.0.1', r));
  base = `http://127.0.0.1:${server.address().port}`;
});

after(async () => {
  await new Promise((r) => server.close(r));
  fs.rmSync(dataDir, { recursive: true, force: true });
});

/** 带 cookie 的小客户端：每个 client() 相当于一个独立的浏览器 */
function client() {
  let cookie = '';
  return async (method, url, body, opts = {}) => {
    const headers = { ...(opts.headers || {}) };
    if (cookie) headers.Cookie = cookie;
    if (method !== 'GET' && !opts.noCsrf) headers['X-Requested-With'] = 'fetch';
    let payload;
    if (body !== undefined) {
      payload = JSON.stringify(body);
      headers['Content-Type'] = 'application/json';
    }
    const res = await fetch(base + url, { method, headers, body: payload, redirect: 'manual' });
    const set = res.headers.get('set-cookie');
    if (set) cookie = set.split(';')[0];
    const type = res.headers.get('content-type') || '';
    const data = type.includes('json') ? await res.json() : await res.text();
    return { status: res.status, data, headers: res.headers };
  };
}

test('页面输出时已经填好标题和简介', async () => {
  const call = client();
  const home = await call('GET', '/');
  assert.equal(home.status, 200);
  assert.match(home.data, /<title>[^{<]+<\/title>/);
  // 生成具体网站时，还应核对分享摘要是否写清主体和用途。
  const description = home.data.match(/<meta name="description" content="([^"]+)"/)?.[1];
  assert.ok(description?.trim());
  assert.equal(home.data.match(/<meta property="og:description" content="([^"]+)"/)?.[1], description);
  assert.ok(!home.data.includes('{{'), '模板里的占位符都应该被替换掉');
  assert.match(home.headers.get('content-security-policy'), /default-src 'self'/);
});

test('静态文件：类型正确，不能越出 public 目录', async () => {
  const call = client();
  const js = await call('GET', '/js/app.js');
  assert.equal(js.status, 200);
  assert.match(js.headers.get('content-type'), /javascript/);
  assert.equal((await call('GET', '/..%2f..%2fpackage.json')).status, 404);
  assert.equal((await call('GET', '/js/nope.js')).status, 404);
});

test('写操作必须带本站的请求头，别的网站发来的请求被拒绝', async () => {
  const call = client();
  assert.equal((await call('POST', '/api/notes', { text: 'x' }, { noCsrf: true })).status, 403);
  assert.equal((await call('POST', '/api/notes', { text: 'x' }, { headers: { Origin: 'https://evil.example' } })).status, 403);
});

test('便签：校验、保存、读出', async () => {
  const call = client();
  const empty = await call('POST', '/api/notes', { text: '   ' });
  assert.equal(empty.status, 400);
  assert.equal(empty.data.field, 'text');
  assert.equal((await call('POST', '/api/notes', { text: '字'.repeat(201) })).status, 400);

  const ok = await call('POST', '/api/notes', { text: '  第一张便签  ' });
  assert.equal(ok.status, 201);
  assert.equal(ok.data.note.text, '第一张便签');

  const list = await call('GET', '/api/notes');
  assert.equal(list.data.notes[0].id, ok.data.note.id);
});

test('不存在的接口返回 404，而不是页面', async () => {
  const call = client();
  const r = await call('GET', '/api/nope');
  assert.equal(r.status, 404);
  assert.ok(r.data.error);
});
