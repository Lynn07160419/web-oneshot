// 所有接口。下面的“便签”只是示例，用来演示：校验输入、限流、读写数据库。开工后换成自己的。
import { config } from './config.js';
import { q } from './db.js';
import { route, sendJson, readJson } from './http.js';
import { bad, rid, charLen, cleanText, rateLimit, clientIp } from './util.js';

const MIN = 60 * 1000;

route('GET', '/healthz', (req, res) => sendJson(res, 200, { ok: true }));

// 页面一打开就取一次：站点信息、各种上限、当前登录的人
route('GET', '/api/bootstrap', (req, res) => {
  sendJson(res, 200, { site: { name: config.siteName, limits: { noteMax: config.noteMax } }, user: null });
});

route('GET', '/api/notes', (req, res) => {
  const notes = q('SELECT id, text, created_at AS createdAt FROM notes ORDER BY created_at DESC LIMIT 50').all();
  sendJson(res, 200, { notes });
});

route('POST', '/api/notes', async (req, res) => {
  // 按网络地址的限制要宽：校园网、手机网络下很多人共用一个出口地址
  rateLimit(`note:${clientIp(req)}`, 120, 10 * MIN, '写得太快了，歇一会儿再来');
  const body = await readJson(req);
  const text = cleanText(body.text);
  if (!text) throw bad('先写点什么', { field: 'text' });
  if (charLen(text) > config.noteMax) throw bad(`最多 ${config.noteMax} 个字`, { field: 'text' });
  const note = { id: rid(), text, createdAt: Date.now() };
  q('INSERT INTO notes (id, text, created_at) VALUES (?, ?, ?)').run(note.id, note.text, note.createdAt);
  sendJson(res, 201, { note });
});

/**
 * 每个地址在分享卡片、搜索结果里显示的标题和简介。
 * 返回 null 表示这个地址不存在（页面照常输出，状态码 404）。
 */
export function pageMeta(pathname) {
  const site = config.siteName;
  if (pathname === '/') return { title: site, desc: '一句话说清这个网站是做什么的。', index: true };
  if (pathname === '/about') return { title: `关于｜${site}`, desc: `关于${site}。`, index: true };
  return { title: site, desc: '', index: false };
}
