// Puts new HTML into an element by changing only what differs: a minion that loses Health gets one new number, its art,
// frame, icons and running animations stay. A part whose structure changed is replaced as a whole.
const same = (a, b) => a.nodeType === b.nodeType && a.nodeName === b.nodeName;
function attrs(a, b) {
  for (const { name, value } of b.attributes) if (a.getAttribute(name) !== value) a.setAttribute(name, value);
  if (a.attributes.length > b.attributes.length) for (const { name } of [...a.attributes]) if (!b.hasAttribute(name) && !(name === 'style' && a.classList.contains('m-wind'))) a.removeAttribute(name); // (the wind keeps the clock set on it)
}
function patch(a, b) {
  const x = a.childNodes, y = b.childNodes;
  // decided before anything is touched: a child patched below may already have given its own children away
  if (x.length !== y.length || [...y].some((q, i) => !same(x[i], q))) { a.replaceChildren(...y); return; }
  for (let i = 0; i < y.length; i++) {
    const p = x[i], q = y[i];
    if (p.nodeType !== 1) { if (p.data !== q.data) p.data = q.data; } else if (!p.isEqualNode(q)) { attrs(p, q); patch(p, q); }
  }
}
export function setHTML(el, html) {
  if (el._html === html) return;
  if (el._html === undefined || !el.firstChild) el.innerHTML = html; else { const t = document.createElement('template'); t.innerHTML = html; patch(el, t.content); }
  el._html = html;
}
