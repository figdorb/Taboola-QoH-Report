const { MIN, parseCSV, toRecords, stat, breakdown, filterRows, tooSmall, quarter } = QoH;
const $ = id => document.getElementById(id);
const LABELS = { department: 'Department', manager: 'Hiring manager', recruiter: 'Recruiter', source: 'Source' };
let all = [];
let filters = {};

// All sheet values are added as text nodes, never as HTML.
function el(tag, props = {}, ...children) {
  const node = Object.assign(document.createElement(tag), props);
  node.append(...children.filter(c => c !== null));
  return node;
}

const show = v => (v === null ? 'Not enough data' : v.toFixed(1));
const unique = (rows, key) => [...new Set(rows.map(r => r[key]))].sort();

function select(key, options, required) {
  const s = el('select', { onchange: () => { filters[key] = s.value; render(); } });
  if (!required) s.append(el('option', { value: '', textContent: 'All' }));
  s.append(...options.map(o => el('option', { value: o, textContent: o })));
  s.value = filters[key] || '';
  return el('label', {}, LABELS[key] + ' ', s);
}

function card(title, s) {
  return el('div', { className: 'card' },
    el('h3', { textContent: title }),
    el('p', { className: s.avg === null ? 'big empty' : 'big', textContent: show(s.avg) }),
    el('p', { className: 'sub', textContent: s.avg === null ? `Needs at least ${MIN} hires` : `${s.n} hires` }));
}

function bars(title, groups, hint) {
  const box = el('section', { className: 'panel' }, el('h2', { textContent: title }));
  if (hint) box.append(el('p', { className: 'sub', textContent: hint }));
  for (const g of groups) {
    const fill = el('span', { className: 'fill' });
    fill.style.width = (g.avg ?? 0) + '%';
    box.append(el('div', { className: 'bar' },
      el('span', { textContent: g.name }),
      el('span', { className: 'track' }, fill),
      el('span', { className: g.avg === null ? 'empty' : '', textContent: g.avg === null ? show(null) : `${show(g.avg)} (n=${g.n})` })));
  }
  return box;
}

function people(rows) {
  const cols = [['employee_name', 'Name'], ['manager', 'Manager'], ['department', 'Department'], ['hire_date', 'Hired'],
    ['day30_score', '30-day'], ['day90_score', '90-day'], ['survey_score', 'Survey'], ['review_score', 'Review'],
    ['retention_score', 'Retention'], ['weight_used', 'Weight used'], ['qoh', 'QoH'], ['stage', 'Stage']];
  const format = (r, key) => {
    if (r[key] === '') return '–';
    if (key === 'qoh') return Number(r[key]).toFixed(2);
    if (key.endsWith('_score')) return String(Math.round(Number(r[key])));
    return r[key];
  };
  const body = el('tbody', {}, ...rows.map(r => el('tr', {}, ...cols.map(([k]) => el('td', { textContent: format(r, k) })))));
  return el('section', { className: 'panel scroll' },
    el('h2', { textContent: `New hires (${rows.length})` }),
    el('table', {}, el('thead', {}, el('tr', {}, ...cols.map(([, t]) => el('th', { textContent: t })))), body));
}

function render() {
  const role = $('role').value;
  const hr = role === 'hr';
  // Each role has a starting set of rows, then optional filters within it.
  let base = all;
  const controls = [];
  if (role === 'manager' || role === 'vp') {
    const key = role === 'manager' ? 'manager' : 'department';
    filters[key] = filters[key] || unique(all, key)[0];
    controls.push(select(key, unique(all, key), true));
    base = all.filter(r => r[key] === filters[key]);
  }
  const keys = hr ? ['department', 'manager', 'recruiter', 'source'] : ['recruiter', 'source'];
  controls.push(...keys.map(k => select(k, unique(base, k))));
  $('filters').replaceChildren(...controls);

  const rows = filterRows(base, Object.fromEntries(keys.map(k => [k, filters[k]])));
  const report = $('report');
  if (!hr && tooSmall(base, rows)) {
    report.replaceChildren(el('p', { className: 'panel', textContent: `Not enough data. This view, or the hires it leaves out, has fewer than ${MIN} people.` }));
    return;
  }

  const out = [el('section', { className: 'cards' },
    card('Final QoH', stat(rows, 'qoh', 'final')),
    card('Provisional QoH', stat(rows, 'qoh', 'provisional')),
    card('Retention score', stat(rows, 'retention_score')))];

  if (role !== 'manager') {
    if (hr) out.push(bars('Final QoH by department', breakdown(rows, 'department', 'qoh', 'final', false)));
    out.push(bars('Final QoH by source', breakdown(rows, 'source', 'qoh', 'final', !hr)));
    out.push(bars('Final QoH by recruiter', breakdown(rows, 'recruiter', 'qoh', 'final', !hr)));
    out.push(bars('Retention by hiring manager', breakdown(rows, 'manager', 'retention_score', null, !hr),
      'Managers are compared on retention only, so generous raters do not come out ahead.'));
    const dated = rows.map(r => ({ ...r, quarter: quarter(r.hire_date) }));
    out.push(bars('Final QoH by hire quarter', breakdown(dated, 'quarter', 'qoh', 'final', !hr)));
  }
  if (hr) out.push(people(rows));
  report.replaceChildren(...out);
}

async function load() {
  try {
    const res = await fetch('/api/data');
    if (!res.ok) throw new Error(await res.text());
    all = toRecords(parseCSV(await res.text()));
    $('status').textContent = '';
    render();
  } catch (e) {
    $('status').textContent = e.message;
  }
}

$('role').onchange = () => { filters = {}; render(); };
load();
