import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import http from 'node:http';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { spawn, spawnSync } from 'node:child_process';
import { once } from 'node:events';
import { photoDraft } from '../assets/photo-draft.mjs';

const root = fileURLToPath(new URL('../', import.meta.url));
const starter = path.join(root, 'assets/starter');

function temporary(t) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'oneshot-test-'));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  return dir;
}

function run(script, project, ...args) {
  return spawnSync(process.execPath, [path.join(root, 'scripts', script), project, ...args],
    { encoding: 'utf8', timeout: 15000 });
}

test('两个本机预览各有真实地址，固定端口冲突不改地址', async t => {
  const dir = temporary(t);
  const children = [];
  async function start(port) {
    const env = { HOST: '127.0.0.1', NODE_ENV: 'development', DATA_DIR: path.join(dir, String(children.length)) };
    if (port !== undefined) env.PORT = String(port);
    const proc = spawn(process.execPath, ['server/index.js'], { cwd: starter, env });
    children.push(proc);
    const href = await new Promise((resolve, reject) => {
      let log = '';
      const timer = setTimeout(() => reject(Error(log || '启动超时')), 5000);
      proc.once('error', reject);
      proc.once('exit', code => { clearTimeout(timer); reject(Error(code + ' ' + log)); });
      proc.stderr.on('data', chunk => { log += chunk; });
      proc.stdout.on('data', chunk => {
        log += chunk;
        const m = log.match(/http:\/\/127\.0\.0\.1:\d+(?=\s)/);
        if (m) { clearTimeout(timer); resolve(m[0]); }
      });
    });
    assert.equal((await fetch(href + '/healthz')).status, 200);
    return href;
  }
  try {
    const first = await start();
    const second = await start();
    assert.notEqual(first, second);
    assert.notEqual(new URL(second).port, '3000');
    assert.equal((await fetch(first + '/not-a-page')).status, 404);
    await assert.rejects(start(new URL(first).port), /1 .*已占用/s);
    assert.notEqual(new URL(await start(0)).port, '0');
  } finally {
    await Promise.all(children.filter(c => c.exitCode === null && !c.signalCode).map(c => {
      const exited = once(c, 'exit');
      c.kill('SIGTERM');
      return exited;
    }));
  }
});

test('别的程序监听所有地址时，不在同一端口上挡住它', async t => {
  const dir = temporary(t);
  // 模拟常见的开发服务器：监听 0.0.0.0。macOS 上之后再绑 127.0.0.1 的同一端口不会报错。
  const other = http.createServer((req, res) => res.end('other'));
  other.listen(0, '0.0.0.0');
  await once(other, 'listening');
  t.after(() => other.close());
  const port = String(other.address().port);
  const env = { HOST: '127.0.0.1', NODE_ENV: 'development', DATA_DIR: path.join(dir, 'data'), PORT: port };
  const proc = spawn(process.execPath, ['server/index.js'], { cwd: starter, env });
  t.after(() => { if (proc.exitCode === null) proc.kill('SIGTERM'); });
  let log = '';
  proc.stdout.on('data', c => { log += c; });
  proc.stderr.on('data', c => { log += c; });
  const [code] = await Promise.race([once(proc, 'exit'), new Promise(r => setTimeout(() => r(['仍在运行']), 4000))]);
  assert.equal(code, 1, log);
  assert.match(log, /已占用/);
  assert.equal(await (await fetch(`http://127.0.0.1:${port}/`)).text(), 'other');
});

test('清理正则只提示，普通字符串里的零宽空格仍然失败', t => {
  const dir = temporary(t);
  const hidden = String.fromCodePoint(0x200b);
  fs.writeFileSync(path.join(dir, 'clean.js'), "const clean = v => v.replace(/[" + hidden + "]/g, '')");
  assert.equal(run('check-source.mjs', dir).status, 0);
  fs.writeFileSync(path.join(dir, 'name.js'), "const name = '标" + hidden + "题'");
  const result = run('check-source.mjs', dir);
  assert.equal(result.status, 1);
  assert.match(result.stdout, /name.js:1:.*U\+200B/);
});

test('按真实路由检查 HTML，同时能识别缺失页面和未替换的模板', t => {
  const dir = temporary(t);
  const pub = path.join(dir, 'public');
  fs.mkdirSync(pub);
  fs.writeFileSync(path.join(pub, 'admin.html'), '<h1>管理</h1>');
  fs.writeFileSync(path.join(dir, 'app.cjs'), [
    "require('node:http').createServer((req,res)=>{",
    "res.setHeader('Content-Type','text/html');",
    "res.statusCode=['/','/admin','/broken'].includes(req.url)?200:404;",
    "res.end(req.url==='/broken'?'<h1>{{year}}</h1>':'<h1>正常</h1>');",
    "}).listen(Number(process.env.PORT),process.env.HOST);",
  ].join('\n'));
  const smoke = pages => run('smoke.mjs', dir, '--entry', 'app.cjs', '--paths', pages);
  assert.equal(smoke('/,/admin').status, 0);
  const bad = smoke('/missing,/broken');
  assert.equal(bad.status, 1);
  assert.match(bad.stdout, /missing.*404/);
  assert.match(bad.stdout, /broken.*占位符/);
});

test('刷新恢复白名单字段和照片顺序，换用户、删图和清空后不串用', t => {
  const map = new Map();
  const old = Object.getOwnPropertyDescriptor(globalThis, 'sessionStorage');
  Object.defineProperty(globalThis, 'sessionStorage', { configurable: true, value: {
    getItem: key => map.get(key) ?? null, setItem: (k, v) => map.set(k, v), removeItem: k => map.delete(k),
  } });
  t.after(() => {
    if (old) Object.defineProperty(globalThis, 'sessionStorage', old);
    else delete globalThis.sessionStorage;
  });
  const form = owner => photoDraft({ owner, form: 'sell', fields: ['title'] });
  const a = form('a');
  assert.ok(a.save({ title: '书', phone: '不可保存' }, ['b', 'a', 'b', 'blob:tmp', null]));
  assert.deepEqual(form('a').load(), { values: { title: '书' }, photoIds: ['b', 'a'] });
  assert.deepEqual(form('b').load().photoIds, []);
  assert.ok(![...map.values()].join('').includes('不可保存'));
  a.save({}, ['a']);
  assert.deepEqual(form('a').load().photoIds, ['a']);
  a.clear();
  assert.equal(a.save({}, ['b']), false);
  assert.deepEqual(form('a').load(), { values: {}, photoIds: [] });
});
