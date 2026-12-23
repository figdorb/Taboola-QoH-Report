// Small DOM and chart helpers. All sheet values are added as text nodes, never as HTML.
function el(tag, props = {}, ...children) {
  const node = Object.assign(document.createElement(tag), props);
  node.append(...children.filter(c => c !== null && c !== false));
  return node;
}

function svg(tag, attrs = {}, ...children) {
  const node = document.createElementNS('http://www.w3.org/2000/svg', tag);
  for (const [k, v] of Object.entries(attrs)) node.setAttribute(k, v);
  node.append(...children.filter(c => c !== null && c !== false));
  return node;
}

// One shared tooltip, shown on hover and on keyboard focus.
function tip(node, text) {
  const box = () => document.getElementById('tip');
  const at = (x, y) => {
    const t = box();
    t.textContent = text;
    t.hidden = false;
    t.style.left = Math.max(8, Math.min(x + 12, innerWidth - t.offsetWidth - 8)) + 'px';
    t.style.top = Math.max(8, y - t.offsetHeight - 10) + 'px';
  };
  node.addEventListener('pointermove', e => at(e.clientX, e.clientY));
  node.addEventListener('pointerleave', () => { box().hidden = true; });
  node.addEventListener('focus', () => { const r = node.getBoundingClientRect(); at(r.x + r.width / 2, r.y); });
  node.addEventListener('blur', () => { box().hidden = true; });
  node.setAttribute('tabindex', '0');
  node.setAttribute('aria-label', text);
  return node;
}

// rows: { label, value (null when hidden), text, note }. mark is the company average.
function barList(rows, { max = 100, mark = null } = {}) {
  const list = el('ul', { className: 'bars' });
  for (const r of rows) {
    const track = el('span', { className: 'track' });
    if (r.value !== null) {
      const fill = el('span', { className: 'fill' });
      fill.style.width = (r.value / max) * 100 + '%';
      track.append(fill);
    }
    if (mark !== null) {
      const m = el('span', { className: 'mark' });
      m.style.left = (mark / max) * 100 + '%';
      track.append(m);
    }
    const item = el('li', {},
      el('span', { className: 'label', textContent: r.label }),
      track,
      el('span', { className: r.value === null ? 'val muted' : 'val', textContent: r.text }),
      el('span', { className: 'n', textContent: r.note || '' }));
    list.append(tip(item, [r.label, r.text, r.note].filter(Boolean).join(' · ')));
  }
  if (mark === null) return list;
  return el('div', {}, list, el('p', { className: 'key' }, el('span', { className: 'key-mark' }), `Company average ${mark.toFixed(1)}`));
}

// points: { label, value (null leaves a gap), text }.
function lineChart(points, { mark = null, width = 640, height = 240 } = {}) {
  const pad = { l: 34, r: 14, t: 18, b: 26 };
  const values = points.map(p => p.value).concat(mark).filter(v => v !== null);
  if (!values.length) return el('p', { className: 'muted', textContent: 'Not enough data to draw a trend.' });
  const lo = Math.max(0, Math.floor((Math.min(...values) - 5) / 10) * 10);
  const hi = Math.min(100, Math.ceil((Math.max(...values) + 5) / 10) * 10);
  const x = i => pad.l + ((i + 0.5) / points.length) * (width - pad.l - pad.r);
  const y = v => pad.t + (1 - (v - lo) / (hi - lo)) * (height - pad.t - pad.b);
  const root = svg('svg', { viewBox: `0 0 ${width} ${height}`, role: 'group', 'aria-label': 'Trend by hire quarter' });
  for (let v = lo; v <= hi; v += 10) {
    root.append(svg('line', { class: 'grid', x1: pad.l, x2: width - pad.r, y1: y(v), y2: y(v) }),
      svg('text', { x: pad.l - 8, y: y(v) + 4, 'text-anchor': 'end' }, String(v)));
  }
  if (mark !== null) root.append(svg('line', { class: 'avg', x1: pad.l, x2: width - pad.r, y1: y(mark), y2: y(mark) }));
  let d = '', pen = 'M';
  points.forEach((p, i) => {
    if (p.value === null) { pen = 'M'; return; }
    d += `${pen}${x(i)} ${y(p.value)} `;
    pen = 'L';
  });
  root.append(svg('path', { class: 'line', d }));
  points.forEach((p, i) => {
    const name = (width - pad.l - pad.r) / points.length < 58 ? p.label.slice(-2) + " '" + p.label.slice(2, 4) : p.label;
    root.append(svg('text', { x: x(i), y: height - 8, 'text-anchor': 'middle' }, name));
    if (p.value !== null) {
      root.append(svg('circle', { class: 'dot', cx: x(i), cy: y(p.value), r: 4 }),
        svg('text', { class: 'val', x: x(i), y: y(p.value) - 10, 'text-anchor': 'middle' }, p.value.toFixed(0)));
    }
    root.append(tip(svg('rect', { class: 'hit', x: x(i) - 24, y: pad.t, width: 48, height: height - pad.t - pad.b }), `${p.label}: ${p.text}`));
  });
  return el('div', {}, root, mark === null ? null
    : el('p', { className: 'key' }, el('span', { className: 'key-dash' }), `Company average ${mark.toFixed(1)}`));
}

// bins: { label, count }.
function histogram(bins, { width = 640, height = 240 } = {}) {
  const pad = { l: 10, r: 10, t: 20, b: 26 };
  const max = Math.max(1, ...bins.map(b => b.count));
  const step = (width - pad.l - pad.r) / bins.length;
  const base = height - pad.b;
  const root = svg('svg', { viewBox: `0 0 ${width} ${height}`, role: 'group', 'aria-label': 'Number of hires by score range' });
  root.append(svg('line', { class: 'grid', x1: pad.l, x2: width - pad.r, y1: base, y2: base }));
  bins.forEach((b, i) => {
    const h = (b.count / max) * (base - pad.t);
    const left = pad.l + i * step + 1;
    const w = step - 2;
    const r = Math.min(4, h);
    if (h) {
      root.append(svg('path', { class: 'column', d: `M${left} ${base}v${r - h}q0 ${-r} ${r} ${-r}h${w - 2 * r}q${r} 0 ${r} ${r}v${h - r}z` }),
        svg('text', { class: 'val', x: left + w / 2, y: base - h - 6, 'text-anchor': 'middle' }, String(b.count)));
    }
    root.append(svg('text', { x: left + w / 2, y: height - 8, 'text-anchor': 'middle' }, step < 44 ? b.label.split('–')[0] : b.label),
      tip(svg('rect', { class: 'hit', x: left, y: pad.t, width: w, height: base - pad.t }), `Score ${b.label}: ${b.count} hires`));
  });
  return root;
}
