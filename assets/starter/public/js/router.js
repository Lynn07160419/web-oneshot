// 前端路由：地址变了就换页面，不刷新（这样音乐不会断）
import { closeAllOverlays, overlayCount } from './dom.js';

const routes = [];
let outlet = null;
let currentPath = null;
let currentView = null;
let token = 0;
let baseTitle = document.title;

export function addRoute(pattern, view) {
  const keys = [];
  const re = new RegExp('^' + pattern.replace(/:[a-zA-Z]+/g, (m) => (keys.push(m.slice(1)), '([^/]+)')) + '/?$');
  routes.push({ re, keys, view });
}

function resolve(pathname) {
  for (const r of routes) {
    const m = r.re.exec(pathname);
    if (!m) continue;
    const params = {};
    r.keys.forEach((k, i) => (params[k] = decodeURIComponent(m[i + 1])));
    return { view: r.view, params };
  }
  return null;
}

async function render() {
  const my = ++token;
  const path = location.pathname + location.search;
  currentPath = path;
  const found = resolve(location.pathname) || resolve('/404');
  try {
    currentView?.dispose?.();
  } catch {}
  currentView = null;
  document.title = baseTitle;
  const ctx = { params: found.params, query: new URLSearchParams(location.search) };
  let view;
  try {
    view = await found.view(ctx);
  } catch (e) {
    console.error(e);
    view = await resolve('/404').view({ params: {}, query: new URLSearchParams(), error: e });
  }
  if (my !== token) return view?.dispose?.();
  if (!view) return; // 视图自己跳走了
  currentView = view;
  outlet.replaceChildren(view.el || view);
  outlet.dataset.route = location.pathname.split('/')[1] || 'home';
  window.scrollTo(0, 0);
}

export async function navigate(path, { replace = false } = {}) {
  await closeAllOverlays();
  if (path === location.pathname + location.search) return render();
  if (replace) history.replaceState({}, '', path);
  else history.pushState({}, '', path);
  return render();
}

/** 只改地址栏，不重画页面（切标签页、去掉一次性的参数时用） */
export function replacePath(path) {
  history.replaceState(history.state, '', path);
  currentPath = location.pathname + location.search;
}

/** 重新加载当前页面的数据 */
export const reload = () => render();

export function startRouter(el, title) {
  outlet = el;
  if (title) baseTitle = title;
  if (history.state?.ov) history.replaceState({}, '', location.href);
  window.addEventListener('popstate', () => {
    // 只是关掉弹层的话，地址没变，不用重画
    if (location.pathname + location.search === currentPath) return;
    if (overlayCount()) return closeAllOverlays().then(render);
    render();
  });
  document.addEventListener('click', (e) => {
    const a = e.target.closest?.('a[href^="/"]');
    if (!a || a.target === '_blank' || a.hasAttribute('download') || e.metaKey || e.ctrlKey || e.shiftKey || e.defaultPrevented) return;
    const href = a.getAttribute('href');
    if (href.startsWith('/api/') || href.startsWith('/m/')) return;
    e.preventDefault();
    navigate(href);
  });
  return render();
}
