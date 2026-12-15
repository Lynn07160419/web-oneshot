// 入口：顶栏、页面和路由。下面的“便签”页面只是示例，开工后换成自己的。
import { h, toast, openSheet, field, busy, fmtDateTime } from './dom.js';
import { state, bootstrap, get, post } from './api.js';
import { addRoute, startRouter } from './router.js';

function header() {
  return h('header', { class: 'topbar' },
    h('a', { class: 'brand', href: '/' }, state.site.name),
    h('a', { class: 'link-btn', href: '/about' }, '关于'));
}

async function homeView() {
  const { notes } = await get('/api/notes');
  const list = h('ul', { class: 'stack' });
  const draw = () =>
    list.replaceChildren(
      ...(notes.length
        ? notes.map((n) => h('li', { class: 'card' }, h('p', null, n.text), h('time', { class: 'muted' }, fmtDateTime(n.createdAt))))
        : [h('li', { class: 'muted' }, '还没有便签。写第一张吧。')]),
    );
  draw();

  function write() {
    const text = field({ label: '便签', name: 'text', multiline: true, rows: 4, maxLength: state.site.limits.noteMax, hint: `最多 ${state.site.limits.noteMax} 个字` });
    text.input.dataset.autofocus = '';
    const submit = h('button', { class: 'btn btn-primary btn-block', type: 'submit' }, '贴上去');
    const form = h('form', {
      class: 'form',
      novalidate: true,
      onsubmit: async (e) => {
        e.preventDefault();
        const done = busy(submit, '正在贴…');
        try {
          const { note } = await post('/api/notes', { text: text.value });
          notes.unshift(note);
          draw();
          await sheet.close();
          toast('贴上去了');
        } catch (err) {
          // 错误显示在出错的输入框下面，而不是只弹一个提示
          if (err.field === 'text') text.setError(err.message);
          else toast(err.message);
        } finally {
          done();
        }
      },
    }, text.el, submit);
    const sheet = openSheet({ title: '写一张便签', content: form });
  }

  document.title = `${state.site.name}｜便签墙`;
  return h('section', { class: 'page' },
    h('h1', null, '便签墙'),
    h('button', { class: 'btn btn-primary', type: 'button', onclick: write }, '写一张'),
    list);
}

function aboutView() {
  document.title = `关于｜${state.site.name}`;
  return h('section', { class: 'page' }, h('h1', null, '关于'), h('p', null, '这是起步骨架自带的示例页面。'), h('a', { class: 'link-btn', href: '/' }, '回到首页'));
}

function notFoundView() {
  return h('section', { class: 'page' }, h('h1', null, '没有这个页面'), h('a', { class: 'btn btn-primary', href: '/' }, '回到首页'));
}

async function main() {
  const app = document.getElementById('app');
  try {
    await bootstrap();
  } catch (e) {
    app.replaceChildren(h('p', { class: 'page muted' }, '页面没能加载出来，刷新一下试试。'));
    return;
  }
  addRoute('/', homeView);
  addRoute('/about', aboutView);
  addRoute('/404', notFoundView);
  const outlet = h('main', { class: 'outlet' });
  app.replaceChildren(header(), outlet);
  await startRouter(outlet, state.site.name);
}

main();
