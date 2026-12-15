#!/usr/bin/env node
// 冒烟检查：用项目当前文件的临时副本和空数据目录起服务，逐个请求页面和静态文件。
// 能查出：漏提交的文件、只在本机数据目录下才成立的假设、静态文件类型不对
// （比如服务器不认识 .mjs，浏览器就拒绝执行）、入口页面里没替换掉的模板占位符。
//
// 用法：node smoke.mjs [项目目录] [--paths /,/about,/api/bootstrap] [--entry server/index.js] [--public public]
// 约定：服务读取环境变量 PORT、HOST、DATA_DIR。有问题时退出码为 1。

import fs from 'node:fs';
import net from 'node:net';
import os from 'node:os';
import path from 'node:path';
import { spawn, spawnSync } from 'node:child_process';

const args = process.argv.slice(2);
const opt = (name, def) => {
  const i = args.indexOf(`--${name}`);
  return i >= 0 ? args[i + 1] : def;
};
const flagValues = new Set(['paths', 'entry', 'public'].flatMap((n) => (args.includes(`--${n}`) ? [args[args.indexOf(`--${n}`) + 1]] : [])));
const positional = args.filter((a) => !a.startsWith('--') && !flagValues.has(a));
const root = path.resolve(positional[0] || '.');
const entry = opt('entry', 'server/index.js');
const publicDir = opt('public', 'public');
const extraPaths = opt('paths', '/').split(',').map((s) => s.trim()).filter(Boolean);

const EXPECT_TYPE = { '.js': 'javascript', '.mjs': 'javascript', '.css': 'text/css', '.html': 'text/html', '.svg': 'image/svg', '.json': 'json', '.woff2': 'font/woff2', '.png': 'image/png', '.jpg': 'image/jpeg', '.mp3': 'audio/', '.mp4': 'video/' };

function freePort() {
  return new Promise((resolve, reject) => {
    const s = net.createServer();
    s.once('error', reject);
    s.listen(0, '127.0.0.1', () => {
      const { port } = s.address();
      s.close(() => resolve(port));
    });
  });
}

// 1. 复制一份干净的副本：git 仓库里只复制“已提交或未忽略”的文件
const work = fs.mkdtempSync(path.join(os.tmpdir(), 'smoke-'));
const copyDir = path.join(work, 'site');
const git = spawnSync('git', ['-C', root, 'ls-files', '-co', '--exclude-standard', '-z'], { encoding: 'utf8', maxBuffer: 64 * 1024 * 1024 });
let files;
if (git.status === 0 && git.stdout) {
  files = git.stdout.split('\0').filter(Boolean);
} else {
  const skip = new Set(['node_modules', '.git', 'data', '.env']);
  files = [];
  const walk = (dir, rel = '') => {
    for (const ent of fs.readdirSync(dir, { withFileTypes: true })) {
      if (skip.has(ent.name)) continue;
      const r = path.join(rel, ent.name);
      if (ent.isDirectory()) walk(path.join(dir, ent.name), r);
      else if (ent.isFile()) files.push(r);
    }
  };
  walk(root);
}
for (const f of files) {
  if (f.split('/').some(part => ['data', '.git', 'node_modules', '.env'].includes(part) ||
      (part.startsWith('.env.') && part !== '.env.example'))) continue;
  const from = path.join(root, f);
  if (!fs.existsSync(from) || !fs.statSync(from).isFile()) continue;
  const to = path.join(copyDir, f);
  fs.mkdirSync(path.dirname(to), { recursive: true });
  fs.copyFileSync(from, to);
}
if (!fs.existsSync(path.join(copyDir, entry))) {
  console.log(`副本里找不到 ${entry}。入口文件没提交，或者用 --entry 指定别的入口。`);
  fs.rmSync(work, { recursive: true, force: true });
  process.exit(1);
}

// 2. 起服务
const port = await freePort();
const base = `http://127.0.0.1:${port}`;
let log = '';
const child = spawn(process.execPath, [entry], {
  cwd: copyDir,
  env: { ...process.env, PORT: String(port), HOST: '127.0.0.1', DATA_DIR: path.join(work, 'data'), NODE_ENV: 'production' },
  stdio: ['ignore', 'pipe', 'pipe'],
});
child.stdout.on('data', (d) => (log += d));
child.stderr.on('data', (d) => (log += d));
let exited = false;
child.on('exit', () => (exited = true));

const cleanup = () => {
  if (!exited) child.kill('SIGTERM');
  fs.rmSync(work, { recursive: true, force: true });
};

let up = false;
for (let i = 0; i < 50 && !exited; i++) {
  try {
    const probe = await fetch(base + '/', { signal: AbortSignal.timeout(1000), redirect: 'manual' });
    await probe.body?.cancel();
    up = true;
    break;
  } catch {
    await new Promise((r) => setTimeout(r, 200));
  }
}
if (!up) {
  console.log('服务没有起来。它的输出：\n' + (log.trim() || '（没有输出）'));
  cleanup();
  process.exit(1);
}

// 3. 逐个请求
const problems = [];
let count = 0;
async function check(p, { expectType } = {}) {
  count++;
  try {
    const res = await fetch(base + p, { signal: AbortSignal.timeout(10000), redirect: 'manual' });
    const type = res.headers.get('content-type') || '';
    const body = await res.arrayBuffer();
    if (res.status !== 200) problems.push(`${p}  状态码 ${res.status}`);
    else if (expectType && !type.includes(expectType)) problems.push(`${p}  类型是 ${type || '空'}，应该包含 ${expectType}`);
    else if (type.includes('text/html') && /\{\{\s*[\w.-]+\s*\}\}/u.test(Buffer.from(body).toString('utf8'))) {
      problems.push(`${p}  页面里还有没替换掉的 {{占位符}}`);
    }
  } catch (e) {
    problems.push(`${p}  请求失败：${e.message}`);
  }
}

for (const p of extraPaths) await check(p);

const pub = path.join(copyDir, publicDir);
if (fs.existsSync(pub)) {
  const staticFiles = [];
  const walk = (dir, rel = '') => {
    for (const ent of fs.readdirSync(dir, { withFileTypes: true })) {
      const r = rel + '/' + ent.name;
      if (ent.isDirectory()) walk(path.join(dir, ent.name), r);
      else if (ent.isFile()) staticFiles.push(r);
    }
  };
  walk(pub);
  // 字体分片这类成百上千的同类文件，每种类型抽查几个就够
  const perExt = new Map();
  for (const f of staticFiles) {
    const ext = path.extname(f).toLowerCase();
    // HTML 可能只供服务端渲染（admin.html 对外路径常是 /admin），用 --paths 指定真实页面。
    if (ext === '.html' || !EXPECT_TYPE[ext]) continue;
    const n = perExt.get(ext) || 0;
    const limit = ext === '.js' || ext === '.mjs' || ext === '.css' ? Infinity : 3;
    if (n >= limit) continue;
    perExt.set(ext, n + 1);
    await check(f.split('/').map(encodeURIComponent).join('/'), { expectType: EXPECT_TYPE[ext] });
  }
}

cleanup();
console.log(`在干净的副本上起了服务，请求了 ${count} 个地址。`);
if (problems.length) {
  console.log(`发现 ${problems.length} 处问题：`);
  for (const p of problems) console.log('  ' + p);
  process.exit(1);
}
console.log('全部正常。');
