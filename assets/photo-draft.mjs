// 可选模块。每个新建表单创建一个实例，只保存允许恢复的普通字段和已上传的照片编号。
export function photoDraft({ owner, form, fields = [], ttlMs = 24 * 3600_000 }) {
  if (owner == null || owner === '' || !form || !Number.isFinite(ttlMs) || ttlMs <= 0) {
    throw new Error('需要指定草稿所属人、表单和有效期');
  }
  const key = 'draft:v1:' + JSON.stringify([String(owner), form]);
  let closed = false;
  const select = (values, ids) => ({
    values: Object.fromEntries(fields.filter(k => typeof values?.[k] === 'string').map(k => [k, values[k]])),
    photoIds: [...new Set((Array.isArray(ids) ? ids : []).filter(id =>
      (typeof id === 'string' && /^[a-zA-Z0-9_-]{1,160}$/.test(id)) ||
      (Number.isSafeInteger(id) && id > 0)))],
  });
  // 关闭标签页即清除。不依赖可持久化的 blob: 地址，也不写入图片字节。
  return {
    load() {
      try {
        const item = JSON.parse(sessionStorage.getItem(key));
        if (item && Number.isFinite(item.until) && item.until > Date.now()) {
          return select(item.values, item.photoIds);
        }
        if (item) sessionStorage.removeItem(key);
      } catch { /* 存储不可用时仍可填写和提交 */ }
      return select({}, []);
    },
    save(values, photoIds) {
      if (closed) return false;
      try {
        const item = { ...select(values, photoIds), until: Date.now() + ttlMs };
        sessionStorage.setItem(key, JSON.stringify(item));
        return true;
      } catch {
        return false;
      }
    },
    clear() {
      closed = true; // 防止已离开表单的异步上传回调重新写回草稿
      try { sessionStorage.removeItem(key); } catch { /* 存储不可用 */ }
    },
  };
}
