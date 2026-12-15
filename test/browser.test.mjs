// 可选的浏览器回归。独立的两页报名样例，每次只改一处，不需要安装到被测网站。
import test from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { spawnSync } from 'node:child_process';
import { once } from 'node:events';
import { fileURLToPath, pathToFileURL } from 'node:url';
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import { inspectPage } from '../scripts/check-page.mjs';

const require = createRequire(import.meta.url);
let chromium;
try {
  ({ chromium } = require('playwright'));
} catch (e) {
  if (e.code !== 'MODULE_NOT_FOUND') throw e;
}

// 正常对照中的说明页链接也留出 44px。用明确预期防止把无关告警算进命中数。
const cases = [
  ['正常对照', 'ok'],
  ['模块语法错误', 'syntax'],
  ['首页模块类型错误', 'mime'],
  ['样式表丢失', 'css'],
  ['标题残留模板', 'template'],
  ['说明页找不到', 'missing'],
  ['说明页模块类型错误', 'aboutType'],
  ['人数加错', 'count'],
  ['窄屏横向溢出', 'overflow'],
  ['按钮过矮', 'touch-target'],
  ['缺分享简介', 'share-missing'],
  ['文案里有零宽空格', 'invisible'],
  ['按钮文字和底色相同', 'same-color'],
];

function fixture(dir, fault) {
  const pub = path.join(dir, 'public');
  fs.mkdirSync(pub);
  const page = (title, body, js) => '<!doctype html><html lang="zh-CN"><head><meta charset="utf-8">' +
    '<meta name="viewport" content="width=device-width,initial-scale=1"><title>' + title + '</title>' +
    (fault === 'share-missing' ? '' : '<meta property="og:description" content="同学春游报名人数统计">') +
    '<link rel="icon" href="data:,"><link rel="stylesheet" href="/app.css"></head><body><main>' +
    body + '</main><script type="module" src="/' + js + '"></script></body></html>';
  const files = {
    'index.html': page('班级春游', '<h1>' + (fault === 'template' ? '{{year}}' : '2027') +
      ' 春游报名</h1><output>1</output><button>多带一人</button><p><a href="/about">报名须知</a></p>', 'app.mjs'),
    'about.html': page('报名须知', '<h1>报名须知</h1>', 'about.mjs'),
    'app.css': 'a{display:inline-flex;min-height:44px;min-width:44px}main{min-width:' +
      (fault === 'overflow' ? '500px' : '0') + '}button{min-width:128px;height:' +
      (fault === 'touch-target' ? 32 : 48) + 'px;background:#193463;color:' + (fault === 'same-color' ? '#193463' : 'white') + '}',
    'about.mjs': "document.querySelector('h1').textContent='仅作活动人数统计';",
    'app.mjs': fault === 'syntax' ? 'const n=;' :
      "let n=1; document.querySelector('button').onclick=()=>{n+=" + (fault === 'count' ? 2 : 1) +
      ";document.querySelector('output').textContent=n};" +
      (fault === 'invisible' ? "document.querySelector('a').textContent='报名" + String.fromCodePoint(0x200b) + "须知'" : ''),
  };
  for (const [file, value] of Object.entries(files)) fs.writeFileSync(path.join(pub, file), value);
  const urls = { '/': 'index.html', '/about': 'about.html', '/app.css': 'app.css', '/app.mjs': 'app.mjs', '/about.mjs': 'about.mjs' };
  if (fault === 'css') delete urls['/app.css'];
  if (fault === 'missing') delete urls['/about'];
  const wrongType = fault === 'mime' ? 'app.mjs' : fault === 'aboutType' ? 'about.mjs' : '';
  const server = [
    "import http from 'node:http'; import fs from 'node:fs';",
    "const urls = new Map(Object.entries(" + JSON.stringify(urls) + "));",
    "const server = http.createServer((req,res)=>{",
    "const file = urls.get(req.url); if (!file) return res.writeHead(404).end();",
    "const type = file===" + JSON.stringify(wrongType) + "?'text/plain':file.endsWith('.mjs')?'text/javascript':file.endsWith('.css')?'text/css':'text/html';",
    "res.writeHead(200,{'Content-Type':type+'; charset=utf-8'});",
    "res.end(fs.readFileSync(new URL('./public/'+file, import.meta.url)));",
    "}); export default server;",
  ].join('\n');
  fs.writeFileSync(path.join(dir, 'site.mjs'), server);
  fs.writeFileSync(path.join(dir, 'run.mjs'), "import server from './site.mjs'; server.listen(Number(process.env.PORT),process.env.HOST);");
}

function check(dir, script, ...args) {
  const file = fileURLToPath(new URL('../scripts/' + script, import.meta.url));
  const result = spawnSync(process.execPath, [file, dir, ...args], { encoding: 'utf8', timeout: 15000 });
  assert.ok([0, 1].includes(result.status), result.stderr || String(result.error));
  assert.equal(result.stderr, '');
  return result.status === 1 ? result.stdout : '';
}

test('报名页与说明页', { skip: chromium ? false : '需要可用的 Playwright' }, async t => {
  const browser = await chromium.launch({ channel: process.env.BROWSER_CHANNEL || undefined });
  t.after(() => browser.close());
  for (const [label, fault] of cases) await t.test(label, async () => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'oneshot-page-'));
    let page, server;
    try {
      fixture(dir, fault);
      const source = check(dir, 'check-source.mjs');
      const smoke = check(dir, 'smoke.mjs', '--entry', 'run.mjs', '--paths', '/,/about');
      ({ default: server } = await import(pathToFileURL(path.join(dir, 'site.mjs'))));
      server.listen(0, '127.0.0.1');
      await once(server, 'listening');
      page = await browser.newPage({ viewport: { width: 375, height: 812 }, locale: 'zh-CN' });
      const errors = [];
      page.on('pageerror', e => errors.push(e.message));
      page.on('response', r => { if (r.status() >= 400) errors.push(r.status()); });
      await page.goto('http://127.0.0.1:' + server.address().port);
      await page.getByRole('button').click();
      const count = await page.locator('output').innerText();
      const { findings } = await page.evaluate(inspectPage, { share: true });
      await page.locator('a').click();
      await page.waitForLoadState('load');
      const about = await page.locator('h1').allTextContents();
      switch (fault) {
        case 'ok':
          assert.deepEqual([source, smoke, count, findings, errors, about], ['', '', '2', [], [], ['仅作活动人数统计']]);
          break;
        case 'syntax': assert.match(source, /SyntaxError/); break;
        case 'invisible': assert.match(source, /U\+200B/); break;
        case 'mime': assert.match(smoke, /app.mjs.*text\/plain/); break;
        case 'css': assert.match(smoke, /app.css.*404/); break;
        case 'template': assert.match(smoke, /占位符/); break;
        case 'missing': assert.match(smoke, /about.*404/); break;
        case 'aboutType': assert.match(smoke, /about.mjs.*text\/plain/); break;
        case 'count': assert.equal(count, '3'); break;
        default: assert.ok(findings.some(f => f.rule === fault), JSON.stringify(findings));
      }
    } finally {
      await page?.close();
      if (server?.listening) await new Promise(resolve => server.close(resolve));
      fs.rmSync(dir, { recursive: true, force: true });
    }
  });
});
