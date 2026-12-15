// 可传给 Playwright 的 page.evaluate，也能在其他浏览器工具里直接执行函数体。
// 只返回定位信息和尺寸，不读取输入值。检查项用于提示人工复核。
export function inspectPage({ mobile = innerWidth < 768, share = false, terms = [] } = {}) {
  const findings = [];
  const record = (rule, element, detail) => findings.push({ rule, element, detail });
  const overflow = document.documentElement.scrollWidth - innerWidth;
  if (overflow > 1) record('overflow', 'html', overflow);
  const controls = document.querySelectorAll('a[href],button,[role="button"],input,select,textarea');
  let targets = 0;
  for (const [index, el] of controls.entries()) {
    if (el.matches(':disabled') || el.closest('[inert],[hidden]')) continue;
    const box = el.getBoundingClientRect();
    const style = getComputedStyle(el);
    if (!box.width || !box.height || style.visibility !== 'visible' || style.opacity === '0') continue;
    const ref = el.id ? '#' + el.id : el.localName + ' @' + (index + 1);
    if (el.matches('input:not([type="button"],[type="submit"],[type="reset"]),select,textarea')) {
      if (mobile && !el.matches('[type=checkbox],[type=radio],[type=file],[type=range],[type=color]') &&
          parseFloat(style.fontSize) < 16) record('small-input', ref, style.fontSize);
      continue;
    }
    targets++;
    if (mobile && (box.width < 44 || box.height < 44)) {
      record('touch-target', ref, [box.width, box.height]);
    }
    if (el.innerText?.trim() && style.backgroundImage === 'none' && style.color === style.backgroundColor &&
        !el.querySelector('*')) record('same-color', ref, style.color);
  }
  if (share || terms.length) {
    const meta = selector => document.querySelector(selector)?.content?.trim();
    const fields = { title: document.title.trim() };
    // 只有一种简介也可检查，两种都有时分别核对，避免其中一个空白。
    if (document.querySelector('meta[name="description"]') || !document.querySelector('meta[property="og:description"]')) {
      fields.description = meta('meta[name="description"]');
    }
    for (const key of ['og:title', 'og:description']) {
      const selector = 'meta[property="' + key + '"]';
      if (document.querySelector(selector)) fields[key] = meta(selector);
    }
    for (const [name, value] of Object.entries(fields)) {
      if (!value) record('share-missing', name, 'empty');
      else for (const word of terms) if (!value.includes(word)) record('share-term', name, word);
    }
  }
  return { width: innerWidth, targets, findings };
}
