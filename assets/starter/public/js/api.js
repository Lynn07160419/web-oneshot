// 与服务器通信，以及全站共用的状态

export const state = {
  site: { name: '', limits: {} },
  user: null,
};

const listeners = new Set();
export const onState = (fn) => (listeners.add(fn), () => listeners.delete(fn));
export function setSession({ user }) {
  if (user !== undefined) state.user = user;
  listeners.forEach((fn) => fn(state));
}

export class ApiError extends Error {
  constructor(message, status, data) {
    super(message);
    this.status = status;
    this.field = data?.field; // 出错的是哪个输入框，表单据此把错误显示在对应位置
  }
}

export async function api(method, url, body) {
  const opts = { method, headers: {}, credentials: 'same-origin' };
  // 服务器靠这个请求头认定“是本站页面发出的写操作”
  if (method !== 'GET') opts.headers['X-Requested-With'] = 'fetch';
  if (body !== undefined) {
    opts.headers['Content-Type'] = 'application/json';
    opts.body = JSON.stringify(body);
  }
  let res;
  try {
    res = await fetch(url, opts);
  } catch {
    throw new ApiError('网络好像断了，检查一下再试', 0);
  }
  let data = null;
  try {
    data = await res.json();
  } catch {}
  if (!res.ok) {
    if (res.status === 401 && state.user) setSession({ user: null });
    throw new ApiError(data?.error || '出了点问题，请再试一次', res.status, data);
  }
  return data;
}

export const get = (url) => api('GET', url);
export const post = (url, body) => api('POST', url, body ?? {});
export const patch = (url, body) => api('PATCH', url, body);
export const put = (url, body) => api('PUT', url, body);
export const del = (url) => api('DELETE', url);

export async function bootstrap() {
  const data = await get('/api/bootstrap');
  state.site = data.site;
  setSession({ user: data.user });
}
