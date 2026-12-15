// 小工具：创建元素、图标、提示条、弹层

/** h('div', {class:'a', onclick: fn}, child, ...) */
export function h(tag, props, ...kids) {
  const el = document.createElement(tag);
  if (props) {
    for (const [k, v] of Object.entries(props)) {
      if (v === undefined || v === null || v === false) continue;
      if (k === 'class') el.className = v;
      else if (k === 'dataset') Object.assign(el.dataset, v);
      else if (k === 'style' && typeof v === 'object') Object.assign(el.style, v);
      else if (k.startsWith('on') && typeof v === 'function') el.addEventListener(k.slice(2), v);
      else if (k in el && !k.startsWith('aria') && k !== 'list' && k !== 'type' && k !== 'role') el[k] = v;
      else el.setAttribute(k, v === true ? '' : v);
    }
  }
  append(el, kids);
  return el;
}

function append(el, kids) {
  for (const k of kids) {
    if (k === undefined || k === null || k === false) continue;
    if (Array.isArray(k)) append(el, k);
    else el.append(k instanceof Node ? k : document.createTextNode(String(k)));
  }
}

export const $ = (sel, root = document) => root.querySelector(sel);

const ICONS = {
  music: '<path d="M9 18V5l11-2v13"/><circle cx="6" cy="18" r="3"/><circle cx="17" cy="16" r="3"/>',
  x: '<path d="M18 6 6 18M6 6l12 12"/>',
  left: '<path d="m15 18-6-6 6-6"/>',
  right: '<path d="m9 18 6-6-6-6"/>',
  back: '<path d="M19 12H5M12 19l-7-7 7-7"/>',
  plus: '<path d="M12 5v14M5 12h14"/>',
  lock: '<rect x="4" y="11" width="16" height="10" rx="2"/><path d="M8 11V7a4 4 0 0 1 8 0v4"/>',
  eye: '<path d="M2 12s3.6-7 10-7 10 7 10 7-3.6 7-10 7S2 12 2 12Z"/><circle cx="12" cy="12" r="3"/>',
  trash: '<path d="M3 6h18M8 6V4h8v2M6 6l1 14h10l1-14M10 11v5M14 11v5"/>',
  share: '<path d="M4 12v7a1 1 0 0 0 1 1h14a1 1 0 0 0 1-1v-7M16 6l-4-4-4 4M12 2v13"/>',
  download: '<path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4M7 10l5 5 5-5M12 15V3"/>',
  more: '<circle cx="5" cy="12" r="1.2"/><circle cx="12" cy="12" r="1.2"/><circle cx="19" cy="12" r="1.2"/>',
  check: '<path d="M20 6 9 17l-5-5"/>',
  book: '<path d="M2 4h6a4 4 0 0 1 4 4v13a3 3 0 0 0-3-3H2zM22 4h-6a4 4 0 0 0-4 4v13a3 3 0 0 1 3-3h7z"/>',
  feather: '<path d="M20.2 3.8a5.5 5.5 0 0 0-7.8 0L4 12.2V20h7.8l8.4-8.4a5.5 5.5 0 0 0 0-7.8ZM16 8 2 22M17.5 15H9"/>',
  reply: '<path d="M9 14 4 9l5-5"/><path d="M4 9h10a6 6 0 0 1 6 6v4"/>',
  copy: '<rect x="9" y="9" width="12" height="12" rx="2"/><path d="M5 15H4a1 1 0 0 1-1-1V4a1 1 0 0 1 1-1h10a1 1 0 0 1 1 1v1"/>',
  image: '<rect x="3" y="3" width="18" height="18" rx="2"/><circle cx="9" cy="9" r="2"/><path d="m21 15-4.6-4.6a1 1 0 0 0-1.4 0L5 20"/>',
  play: '<path d="M7 4.5v15l12-7.5z" fill="currentColor" stroke-linejoin="round"/>',
  pause: '<path d="M8 5v14M16 5v14"/>',
  next: '<path d="M5 4.5v15l10-7.5z" fill="currentColor" stroke-linejoin="round"/><path d="M19 5v14"/>',
  settings: '<path d="M4 6h10M18 6h2M4 12h3M11 12h9M4 18h12M20 18h0"/><circle cx="16" cy="6" r="2"/><circle cx="9" cy="12" r="2"/><circle cx="18" cy="18" r="2"/>',
  user: '<circle cx="12" cy="8" r="4"/><path d="M4 21a8 8 0 0 1 16 0"/>',
  poster: '<rect x="5" y="2" width="14" height="20" rx="2"/><path d="M9 7h6M9 11h6"/><rect x="9" y="14" width="6" height="4" rx=".5"/>',
  star: '<path d="M12 3l1.9 5.6L19.5 10l-5.6 1.9L12 17.5l-1.9-5.6L4.5 10l5.6-1.4z"/>',
  link: '<path d="M10 13a5 5 0 0 0 7 0l3-3a5 5 0 0 0-7-7l-1 1"/><path d="M14 11a5 5 0 0 0-7 0l-3 3a5 5 0 0 0 7 7l1-1"/>',
  out: '<path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4M16 17l5-5-5-5M21 12H9"/>',
};

export function icon(name, size = 20) {
  const span = document.createElement('span');
  span.className = 'icon';
  span.setAttribute('aria-hidden', 'true');
  span.innerHTML = `<svg width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round">${ICONS[name] || ''}</svg>`;
  return span;
}

// ---------- 时间 ----------
export function fmtDate(ts) {
  const d = new Date(ts);
  const now = new Date();
  const base = `${d.getMonth() + 1}月${d.getDate()}日`;
  return d.getFullYear() === now.getFullYear() ? base : `${d.getFullYear()}年${base}`;
}
export function fmtDateTime(ts) {
  const d = new Date(ts);
  return `${fmtDate(ts)} ${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
}
export function fmtDuration(sec) {
  if (!sec || !Number.isFinite(sec)) return '';
  const s = Math.round(sec);
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
}

// ---------- 提示条 ----------
let toastEl = null;
let toastTimer = 0;
export function toast(message, { action, onAction, duration = 2600 } = {}) {
  clearTimeout(toastTimer);
  toastEl?.remove();
  toastEl = h('div', { class: 'toast', role: 'status' }, h('span', null, message));
  if (action) {
    toastEl.append(
      h('button', {
        class: 'toast-action',
        type: 'button',
        onclick: () => {
          toastEl?.remove();
          onAction?.();
        },
      }, action),
    );
  }
  document.body.append(toastEl);
  toastTimer = setTimeout(() => toastEl?.remove(), action ? Math.max(duration, 4500) : duration);
}

// ---------- 弹层栈：让手机的返回键先关掉弹层 ----------
const stack = [];
let seq = 0;
let waiters = [];

export const overlayCount = () => stack.length;

export function pushOverlay(closeFn) {
  const id = ++seq;
  stack.push({ id, closeFn });
  history.pushState({ ...(history.state || {}), ov: id }, '');
  lockScroll();
  return id;
}

/** 主动关闭某个弹层（以及它上面的所有弹层） */
export function popOverlay(id) {
  const idx = stack.findIndex((o) => o.id === id);
  if (idx < 0) return Promise.resolve();
  const n = stack.length - idx;
  return new Promise((resolve) => {
    waiters.push(resolve);
    history.go(-n);
  });
}

export function closeAllOverlays() {
  if (!stack.length) return Promise.resolve();
  return popOverlay(stack[0].id);
}

window.addEventListener('popstate', () => {
  const cur = history.state?.ov || 0;
  while (stack.length && stack[stack.length - 1].id > cur) {
    const o = stack.pop();
    try {
      o.closeFn();
    } catch (e) {
      console.error(e);
    }
  }
  lockScroll();
  const w = waiters;
  waiters = [];
  w.forEach((fn) => fn());
});

function lockScroll() {
  document.documentElement.classList.toggle('locked', stack.length > 0);
  const app = document.getElementById('app');
  if (app) app.inert = stack.length > 0;
}

const FOCUSABLE = 'a[href], button:not([disabled]), textarea, input:not([type=hidden]), select, [tabindex]:not([tabindex="-1"])';

/**
 * 打开一个弹层。手机上从底部升起，大屏上居中。
 * 返回 { el, body, close() }，close 返回 Promise。
 */
export function openSheet({ title, content, className = '', onClose, dismissible = true, full = false } = {}) {
  const prevFocus = document.activeElement;
  let closed = false;
  const body = h('div', { class: 'sheet-body' }, content);
  const closeBtn = h('button', { class: 'icon-btn sheet-close', type: 'button', 'aria-label': '关闭', onclick: () => api.close() }, icon('x', 22));
  const sheet = h(
    'div',
    { class: `sheet ${full ? 'sheet-full' : ''} ${className}`, role: 'dialog', 'aria-modal': 'true', 'aria-label': title || '对话框', tabIndex: -1 },
    h('div', { class: 'sheet-head' }, h('h2', { class: 'sheet-title' }, title || ''), dismissible ? closeBtn : null),
    body,
  );
  const backdrop = h('div', { class: 'backdrop' }, sheet);
  backdrop.addEventListener('pointerdown', (e) => {
    backdrop._down = e.target === backdrop;
  });
  backdrop.addEventListener('click', (e) => {
    if (e.target === backdrop && backdrop._down && dismissible) api.close();
  });
  sheet.addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && dismissible) {
      e.stopPropagation();
      api.close();
    } else if (e.key === 'Tab') {
      const list = [...sheet.querySelectorAll(FOCUSABLE)].filter((x) => x.offsetParent !== null);
      if (!list.length) return;
      const first = list[0];
      const last = list[list.length - 1];
      if (e.shiftKey && document.activeElement === first) {
        e.preventDefault();
        last.focus();
      } else if (!e.shiftKey && document.activeElement === last) {
        e.preventDefault();
        first.focus();
      }
    }
  });

  const id = pushOverlay(() => {
    closed = true;
    backdrop.classList.add('leaving');
    setTimeout(() => backdrop.remove(), 220);
    lockScroll();
    onClose?.();
    if (prevFocus && document.contains(prevFocus)) prevFocus.focus?.({ preventScroll: true });
  });
  document.getElementById('layer').append(backdrop);
  lockScroll();
  requestAnimationFrame(() => {
    backdrop.classList.add('in');
    const auto = sheet.querySelector('[data-autofocus]');
    // 手机上不自动弹出键盘，只在大屏上聚焦输入框
    if (auto && window.matchMedia('(min-width: 720px)').matches) auto.focus();
    else sheet.focus({ preventScroll: true });
  });

  const api = {
    el: sheet,
    body,
    setTitle(t) {
      sheet.querySelector('.sheet-title').textContent = t;
      sheet.setAttribute('aria-label', t);
    },
    setContent(...nodes) {
      body.replaceChildren(...nodes.flat().filter(Boolean));
      body.scrollTop = 0;
    },
    get closed() {
      return closed;
    },
    close: () => (closed ? Promise.resolve() : popOverlay(id)),
  };
  return api;
}

/** 确认框，返回 Promise<boolean> */
export function confirmDialog({ title, text, okText = '确定', cancelText = '取消', danger = false }) {
  return new Promise((resolve) => {
    let result = false;
    const sheet = openSheet({
      title,
      className: 'sheet-confirm',
      onClose: () => resolve(result),
      content: [
        text ? h('p', { class: 'confirm-text' }, text) : null,
        h(
          'div',
          { class: 'btn-row' },
          h('button', { class: 'btn btn-quiet', type: 'button', onclick: () => sheet.close() }, cancelText),
          h('button', {
            class: `btn ${danger ? 'btn-danger' : 'btn-primary'}`,
            type: 'button',
            'data-autofocus': true,
            onclick: () => {
              result = true;
              sheet.close();
            },
          }, okText),
        ),
      ],
    });
  });
}

/** 菜单：一组可点的行 */
export function openMenu(title, items) {
  const sheet = openSheet({
    title,
    className: 'sheet-menu',
    content: h(
      'div',
      { class: 'menu' },
      items.filter(Boolean).map((it) =>
        h('button', {
          class: `menu-item ${it.danger ? 'danger' : ''}`,
          type: 'button',
          onclick: async () => {
            await sheet.close();
            it.onSelect();
          },
        }, it.icon ? icon(it.icon) : null, h('span', { class: 'menu-label' }, it.label, it.hint ? h('small', null, it.hint) : null)),
      ),
    ),
  });
  return sheet;
}

/** 表单里的一行：标签 + 输入 + 提示/错误 */
export function field({ label, name, type = 'text', value = '', placeholder, hint, autocomplete, maxLength, required = true, multiline = false, rows = 3, inputmode }) {
  const id = `f-${name}-${Math.random().toString(36).slice(2, 7)}`;
  const input = multiline
    ? h('textarea', { id, name, rows, placeholder, maxLength, required })
    : h('input', { id, name, type, placeholder, autocomplete, maxLength, required, inputmode, autocapitalize: 'off', autocorrect: 'off', spellcheck: false });
  input.value = value;
  const err = h('p', { class: 'field-error', id: `${id}-err`, role: 'alert' });
  const wrap = h('div', { class: 'field' }, h('label', { for: id }, label), null);
  if (type === 'password') {
    const toggle = h('button', {
      class: 'field-peek',
      type: 'button',
      'aria-label': '显示密码',
      onclick: () => {
        const show = input.type === 'password';
        input.type = show ? 'text' : 'password';
        toggle.textContent = show ? '隐藏' : '显示';
        toggle.setAttribute('aria-label', show ? '隐藏密码' : '显示密码');
      },
    }, '显示');
    wrap.append(h('div', { class: 'field-control' }, input, toggle));
  } else {
    wrap.append(input);
  }
  if (hint) wrap.append(h('p', { class: 'field-hint' }, hint));
  wrap.append(err);
  input.addEventListener('input', () => setError(''));
  function setError(msg) {
    err.textContent = msg || '';
    wrap.classList.toggle('has-error', Boolean(msg));
    if (msg) input.setAttribute('aria-describedby', err.id);
    else input.removeAttribute('aria-describedby');
  }
  return { el: wrap, input, setError, get value() { return input.value; } };
}

/** 把按钮切到“处理中”状态，返回恢复函数 */
export function busy(btn, text) {
  const old = [...btn.childNodes];
  btn.disabled = true;
  btn.classList.add('is-busy');
  if (text) btn.textContent = text;
  return () => {
    btn.disabled = false;
    btn.classList.remove('is-busy');
    btn.replaceChildren(...old);
  };
}

export async function copyText(text) {
  try {
    await navigator.clipboard.writeText(text);
    return true;
  } catch {
    const ta = h('textarea', { value: text, style: { position: 'fixed', opacity: '0', top: '0' }, readOnly: true });
    document.body.append(ta);
    ta.select();
    ta.setSelectionRange(0, text.length);
    let ok = false;
    try {
      ok = document.execCommand('copy');
    } catch {}
    ta.remove();
    return ok;
  }
}
