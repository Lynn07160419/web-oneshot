#!/usr/bin/env node
// 检查项目源码里两类“看不见”的问题：
//   1. 混进源码的不可见字符（零宽字符、行分隔符、文件中间的 BOM）。
//      它们会让正则、字符串比较、甚至整个文件的语法悄悄出错，肉眼看不出来。
//   2. JS 文件的语法错误（逐个 node --check）。
//
// 用法：node check-source.mjs [项目目录]
// 有问题时退出码为 1。

import fs from 'node:fs';
import path from 'node:path';
import { spawnSync } from 'node:child_process';

const root = path.resolve(process.argv[2] || '.');
const SKIP_DIRS = new Set(['node_modules', '.git', 'data', 'dist', 'build', 'vendor', '.next', 'coverage']);
const TEXT_EXT = new Set(['.js', '.mjs', '.cjs', '.ts', '.css', '.html', '.json', '.md', '.svg', '.txt', '.yml', '.yaml']);
const JS_EXT = new Set(['.js', '.mjs', '.cjs']);

// 用码点写，免得这个脚本自己也带上不可见字符
const INVISIBLE = new Map([
  [0x200b, '零宽空格'],
  [0x200c, '零宽不连字'],
  [0x200d, '零宽连字'],
  [0x200e, '从左到右标记'],
  [0x200f, '从右到左标记'],
  [0x2028, '行分隔符'],
  [0x2029, '段分隔符'],
  [0x2060, '词连接符'],
  [0xfeff, 'BOM'],
]);

function* walk(dir) {
  for (const ent of fs.readdirSync(dir, { withFileTypes: true })) {
    if (ent.name.startsWith('.') && ent.name !== '.env.example') continue;
    const p = path.join(dir, ent.name);
    if (ent.isDirectory()) {
      if (!SKIP_DIRS.has(ent.name)) yield* walk(p);
    } else if (ent.isFile()) {
      yield p;
    }
  }
}

const problems = [];
let cleanupChars = 0;
let checked = 0;
let syntaxChecked = 0;

for (const file of walk(root)) {
  const ext = path.extname(file).toLowerCase();
  if (!TEXT_EXT.has(ext)) continue;
  const rel = path.relative(root, file);
  const text = fs.readFileSync(file, 'utf8');
  checked++;

  const lines = text.split('\n');
  lines.forEach((line, i) => {
    for (let j = 0; j < line.length; j++) {
      const cp = line.charCodeAt(j);
      if (!INVISIBLE.has(cp)) continue;
      // 文件开头的 BOM 在 .txt、.md 里是正常用法（让 Windows 记事本认出 UTF-8）
      if (cp === 0xfeff && i === 0 && j === 0 && !JS_EXT.has(ext) && ext !== '.json') continue;
      // emoji 里的零宽连字是正常的
      if (cp === 0x200d && /\p{Extended_Pictographic}/u.test(line.slice(Math.max(0, j - 2), j + 3))) continue;
      // 清理函数常用 .replace(/[...]/g, '') 剔除这些字符。仍提示，但不把显式删除当成界面文案出错。
      if (JS_EXT.has(ext) && /\.replace(?:All)?\(\s*\/\[(?:\\.|[^\]\\])*$/.test(line.slice(0, j)) &&
          /^(?:\\.|[^\]\\])*\]\/[gimu]*\s*,\s*(['"])\1\s*\)/.test(line.slice(j))) {
        cleanupChars++;
        continue;
      }
      problems.push(`${rel}:${i + 1}:${j + 1}  不可见字符 U+${cp.toString(16).toUpperCase().padStart(4, '0')}（${INVISIBLE.get(cp)}）`);
    }
  });

  if (JS_EXT.has(ext)) {
    syntaxChecked++;
    const r = spawnSync(process.execPath, ['--check', file], { encoding: 'utf8' });
    if (r.status !== 0) {
      const first = (r.stderr || '').split('\n').find((l) => /Error/.test(l)) || '语法错误';
      problems.push(`${rel}  ${first.trim()}`);
    }
  }
}

console.log(`检查了 ${checked} 个文本文件，其中 ${syntaxChecked} 个 JS 文件做了语法检查。`);
if (cleanupChars) console.log('提示：正则清理表达式中有 ' + cleanupChars + ' 个不可见字符，建议用 Unicode 转义写清楚。');
if (problems.length) {
  console.log(`发现 ${problems.length} 处问题：`);
  for (const p of problems) console.log('  ' + p);
  console.log('\n不可见字符的修法：需要这些字符时，用码点生成（String.fromCharCode(0x200b)、new RegExp 拼出来），不要直接写在源码里。');
  process.exit(1);
}
console.log('没有发现问题。');
