const { MIN, parseCSV, toRecords, stat, breakdown, filterRows, tooSmall, quarter, benchmark, asOfDate, toCSV, toFix } = QoH;
const $ = id => document.getElementById(id);

const ROLES = { hr: 'HR', vp: 'Head of department', manager: 'Hiring manager' };
const DIMS = { department: 'Department', manager: 'Hiring manager', recruiter: 'Recruiter', source: 'Source', quarter: 'Hire quarter' };
const PAGES = {
  overview: { label: 'Overview', title: 'Quality of hire', question: 'How good are our new hires?', roles: ['hr', 'vp', 'manager'], icon: 'M3 3h8v8H3zM13 3h8v5h-8zM13 10h8v11h-8zM3 13h8v8H3z' },
  sources: { label: 'Sources & recruiters', title: 'Sources and recruiters', question: 'Where do our best hires come from?', roles: ['hr', 'vp'], icon: 'M21 21l-4.35-4.35M11 19a8 8 0 1 0 0-16 8 8 0 0 0 0 16z' },
  managers: { label: 'Managers', title: 'Hiring managers', question: 'Whose new hires stay?', roles: ['hr', 'vp'], icon: 'M17 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2M9 11a4 4 0 1 0 0-8 4 4 0 0 0 0 8zM23 21v-2a4 4 0 0 0-3-3.87M16 3.13a4 4 0 0 1 0 7.75' },
  hires: { label: 'New hires', title: 'New hires', question: 'What is behind each score?', roles: ['hr'], icon: 'M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8zM14 2v6h6M9 15l2 2 4-4' },
};
const COLUMNS = [['employee_name', 'Name'], ['manager', 'Manager'], ['department', 'Department'], ['hire_date', 'Hired'],
  ['day30_score', '30-day'], ['day90_score', '90-day'], ['survey_score', 'Survey'], ['review_score', 'Review'],
  ['retention_score', 'Retention'], ['weight_used', 'Weight used'], ['qoh', 'QoH'], ['stage', 'Stage']];
const NUMERIC = /_score$|^qoh$|^weight_used$/;

let all = [];
let asOf = '';
let persona = { role: 'hr', name: '' };
let filters = {};
let openMenu = null;
let search = '';
let sort = { key: 'qoh', dir: -1 };

const unique = (rows, key) => [...new Set(rows.map(r => r[key]))].sort();
const scored = rows => rows.filter(r => r.stage).length;
const isHR = () => persona.role === 'hr';
const scopeKey = () => (persona.role === 'vp' ? 'department' : 'manager');
const scopeRows = (role, name) => (role === 'hr' ? all : all.filter(r => r[role === 'vp' ? 'department' : 'manager'] === name));
const initials = name => name.split(' ').map(s => s[0]).slice(0, 2).join('');

function icon(path) {
  return svg('svg', { class: 'icon', viewBox: '0 0 24 24', 'aria-hidden': 'true' }, svg('path', { d: path }));
}

// A button with a panel under it. Stays open across re-renders until closed.
function menu(id, button, panel, className = '') {
  button.type = 'button';
  button.id = 'menu-' + id;
  button.setAttribute('aria-expanded', String(openMenu === id));
  button.onclick = () => { openMenu = openMenu === id ? null : id; render(); };
  panel.hidden = openMenu !== id;
  return el('div', { className: 'menu ' + className }, button, panel);
}

function filterMenu(key, options) {
  const multi = isHR();
  const picked = [].concat(filters[key] || []);
  const set = value => { filters[key] = value; render(); };
  const panel = el('div', { className: 'pop' });
  const choice = (value, text, checked, onchange) => {
    const input = el('input', { type: multi ? 'checkbox' : 'radio', name: key, id: `f-${key}-${value}`, checked, onchange });
    return el('label', {}, input, text);
  };
  if (!multi) panel.append(choice('', 'All', !picked.length, () => { openMenu = null; set(''); }));
  panel.append(...options.map(o => choice(o, o, picked.includes(o), () => {
    if (!multi) { openMenu = null; return set(o); }
    set(picked.includes(o) ? picked.filter(p => p !== o) : [...picked, o]);
  })));
  const button = el('button', { className: picked.length ? 'btn active' : 'btn' }, DIMS[key],
    picked.length ? el('span', { className: 'count', textContent: picked.length }) : null,
    icon('M6 9l6 6 6-6'));
  return menu(key, button, panel);
}

function personaMenu() {
  const panel = el('div', { className: 'pop wide' }, el('p', { className: 'pop-title', textContent: 'Demo views: not a sign-in' }));
  const option = (role, name) => {
    const selected = persona.role === role && persona.name === name;
    const b = el('button', { type: 'button', className: selected ? 'option selected' : 'option' },
      el('span', { textContent: name || 'HR' }),
      el('span', { className: 'muted', textContent: `sees ${scored(scopeRows(role, name))}` }));
    b.setAttribute('aria-pressed', String(selected));
    b.onclick = () => { persona = { role, name }; filters = {}; openMenu = null; search = ''; sort = { key: 'qoh', dir: -1 }; render(); };
    return b;
  };
  const group = (title, ...items) => panel.append(el('p', { className: 'pop-title', textContent: title }), ...items);
  group(ROLES.hr, option('hr', ''));
  group(ROLES.vp, ...unique(all, 'department').map(n => option('vp', n)));
  group(ROLES.manager, ...unique(all, 'manager').map(n => option('manager', n)));
  const name = persona.name || 'HR';
  const button = el('button', { className: 'btn persona' },
    el('span', { className: 'avatar', textContent: initials(name) }),
    el('span', { className: 'who' }, el('strong', { textContent: name }), el('small', { textContent: isHR() ? 'All hires' : ROLES[persona.role] })),
    icon('M6 9l6 6 6-6'));
  return menu('persona', button, panel, 'right');
}

function card(title, takeaway, body, n, wide) {
  return el('section', { className: wide ? 'card wide' : 'card' },
    el('h2', { textContent: title }),
    takeaway ? el('p', { className: 'takeaway', textContent: takeaway }) : null,
    el('div', { className: 'card-body' }, body),
    el('p', { className: 'cite', textContent: [asOf && `As of ${asOf}`, n !== undefined && `n = ${n}`].filter(Boolean).join(' · ') }));
}

function tile(label, value, detail, tone, page) {
  const props = { className: 'tile' };
  const linked = page && PAGES[page].roles.includes(persona.role);
  if (linked) props.href = '#' + page;
  return el(linked ? 'a' : 'div', props,
    el('span', { className: 'tile-label', textContent: label }),
    el('span', { className: value === null ? 'tile-value none' : 'tile-value', textContent: value === null ? 'Not enough data' : value }),
    el('span', { className: 'tile-detail ' + tone, textContent: detail }));
}

function scoreTile(label, rows, field, stage, page) {
  const s = stat(rows, field, stage);
  if (s.avg === null) return tile(label, null, `Needs at least ${MIN} hires`, '', page);
  const company = benchmark(all, rows, field, stage, !isHR());
  let detail = `${s.n} hires`, tone = '';
  if (company !== null && rows.length < all.length) {
    const diff = Math.round((s.avg - company) * 10) / 10;
    tone = diff > 0 ? 'good' : diff < 0 ? 'risk' : '';
    detail = `${diff > 0 ? '▲ ' : diff < 0 ? '▼ ' : ''}${Math.abs(diff).toFixed(1)} vs company · ${s.n} hires`;
  }
  return tile(label, s.avg.toFixed(1), detail, tone, page);
}

// Bar rows for a group comparison, highest first, hidden groups last.
function groupRows(rows, key, field, stage) {
  // HR sees every source and recruiter, however few hires they have.
  const min = isHR() && (key === 'source' || key === 'recruiter') ? 1 : MIN;
  return breakdown(rows, key, field, stage, !isHR(), min)
    .sort((a, b) => (b.avg ?? -1) - (a.avg ?? -1) || a.name.localeCompare(b.name))
    .map(g => ({
      label: g.name,
      value: g.avg,
      text: g.avg !== null ? g.avg.toFixed(1) : g.n === 0 ? 'No scores' : g.n < MIN ? `Fewer than ${MIN}` : 'Hidden',
      note: g.avg !== null ? `n = ${g.n}` : '',
      n: g.n,
    }));
}

function highest(rows, what) {
  // Small groups are listed but never named as highest or lowest.
  const shown = rows.filter(r => r.value !== null && r.n >= MIN);
  if (shown.length < 2) return 'Not enough groups to compare.';
  const [top, low] = [shown[0], shown[shown.length - 1]];
  if (top.text === low.text) return `No difference in ${what} between the groups shown.`;
  return `${top.label} has the highest ${what} (${top.text}), ${low.label} the lowest (${low.text}).`;
}

function groupCard(title, rows, key, field, stage, what, wide) {
  const data = groupRows(rows, key, field, stage);
  const mark = benchmark(all, rows, field, stage, !isHR());
  return card(title, highest(data, what), barList(data, { mark }), stat(rows, field, stage).n, wide);
}

// Inner width of a chart card, so SVG text is drawn at its real size.
function chartWidth(wide) {
  const page = $('page');
  const inner = page.clientWidth - parseFloat(getComputedStyle(page).paddingLeft) * 2;
  const columns = wide || innerWidth <= 1100 ? 1 : 2;
  return Math.max(260, Math.floor((inner - 16 * (columns - 1)) / columns) - 34);
}

function trendCard(rows) {
  const points = breakdown(rows, 'quarter', 'qoh', 'final', !isHR())
    .filter(g => g.n > 0)
    .map(g => ({ label: g.name, value: g.avg, text: g.avg !== null ? `${g.avg.toFixed(1)} (n = ${g.n})` : 'Hidden to protect small groups' }));
  const shown = points.filter(p => p.value !== null);
  const takeaway = shown.length < 2 ? 'Not enough quarters to show a trend.'
    : `Final QoH was ${shown[0].value.toFixed(1)} in ${shown[0].label} and ${shown.at(-1).value.toFixed(1)} in ${shown.at(-1).label}.`;
  return card('Final QoH by hire quarter', takeaway,
    lineChart(points, { mark: benchmark(all, rows, 'qoh', 'final', !isHR()), width: chartWidth(true) }), stat(rows, 'qoh', 'final').n, true);
}

function driversCard(rows) {
  const parts = [['day30_score', '30-day check'], ['day90_score', '90-day rating'], ['survey_score', 'New-hire survey'], ['review_score', 'Performance review']];
  const final = rows.filter(r => r.stage === 'final');
  const data = parts.map(([field, label]) => {
    const s = stat(final, field);
    return { label, value: s.avg, text: s.avg === null ? `Fewer than ${MIN}` : s.avg.toFixed(1), note: s.avg === null ? '' : `n = ${s.n}` };
  });
  const shown = data.filter(d => d.value !== null).sort((a, b) => a.value - b.value);
  const takeaway = shown.length < 2 ? 'Not enough data to compare the parts.' : `${shown[0].label} is the weakest part (${shown[0].text} of 100).`;
  return card('What makes up the score', takeaway, barList(data), stat(rows, 'qoh', 'final').n);
}

function spreadCard(rows) {
  const scores = rows.filter(r => r.stage === 'final' && r.qoh !== '').map(r => Number(r.qoh));
  if (scores.length < MIN) return card('Spread of final scores', '', el('p', { className: 'muted', textContent: 'Not enough data.' }));
  const bins = Array.from({ length: 10 }, (_, i) => ({
    label: `${i * 10}–${i === 9 ? 100 : i * 10 + 9}`,
    count: scores.filter(s => Math.min(9, Math.floor(s / 10)) === i).length,
  }));
  const low = scores.filter(s => s < 50).length;
  return card('Spread of final scores', `${low} of ${scores.length} hires scored below 50.`, histogram(bins, { width: chartWidth(false) }), scores.length);
}

function fixCard(rows) {
  const list = toFix(rows);
  if (!list.length) return null;
  const columns = [['employee_name', 'Name'], ['employee_id', 'Employee ID'], ['hire_date', 'Hired'], ['issue', 'What is missing'], ['owner', 'Who fixes it']];
  const table = el('table', {},
    el('thead', {}, el('tr', {}, ...columns.map(([, t]) => el('th', { textContent: t })))),
    el('tbody', {}, ...list.map(r => el('tr', {}, ...columns.map(([k]) => el('td', { textContent: r[k] }))))));
  const takeaway = list.length === 1 ? '1 hire has a missing source or recruiter.' : `${list.length} hires have a missing source or recruiter.`;
  return card('Records to fix', takeaway, el('div', { className: 'scroll' }, table), list.length, true);
}

function overview(rows) {
  const count = scored(rows);
  const tiles = el('div', { className: 'tiles' },
    scoreTile('Final QoH', rows, 'qoh', 'final', isHR() ? 'hires' : 'sources'),
    scoreTile('Provisional QoH', rows, 'qoh', 'provisional', 'hires'),
    scoreTile('Retention score', rows, 'retention_score', null, 'managers'),
    tile('Scored hires', String(count), count === scored(all) ? 'Whole company' : 'In this view', '', 'hires'));
  const cards = [];
  if (persona.role !== 'manager') cards.push(trendCard(rows));
  cards.push(driversCard(rows));
  if (isHR()) cards.push(spreadCard(rows), groupCard('Final QoH by department', rows, 'department', 'qoh', 'final', 'final QoH', true));
  const fix = isHR() && fixCard(rows);
  if (fix) cards.unshift(fix);
  return [tiles, el('div', { className: 'grid-2' }, ...cards)];
}

const PAGE_BODY = {
  overview,
  sources: rows => [el('div', { className: 'grid-2' },
    groupCard('Final QoH by source', rows, 'source', 'qoh', 'final', 'final QoH'),
    groupCard('Final QoH by recruiter', rows, 'recruiter', 'qoh', 'final', 'final QoH'))],
  managers: rows => [
    el('p', { className: 'note', textContent: 'Managers are compared on retention only, so generous raters do not come out ahead.' }),
    el('div', { className: 'grid-2' }, groupCard('Retention by hiring manager', rows, 'manager', 'retention_score', null, 'retention', true))],
  hires: rows => [hiresTable(rows)],
};

function format(r, key) {
  if (r[key] === '') return '–';
  if (key === 'qoh') return Number(r[key]).toFixed(2);
  if (key.endsWith('_score')) return String(Math.round(Number(r[key])));
  return r[key];
}

function visibleHires(rows) {
  const q = search.trim().toLowerCase();
  const { key, dir } = sort;
  return rows
    .filter(r => !q || ['employee_name', 'manager', 'department'].some(k => r[k].toLowerCase().includes(q)))
    .sort((a, b) => {
      if (a[key] === '' || b[key] === '') return (a[key] === '') - (b[key] === ''); // blanks last
      return dir * (NUMERIC.test(key) ? a[key] - b[key] : a[key].localeCompare(b[key]));
    });
}

function download(rows) {
  const data = [COLUMNS.map(([, t]) => t), ...visibleHires(rows).map(r => COLUMNS.map(([k]) => r[k]))];
  const url = URL.createObjectURL(new Blob(['\ufeff' + toCSV(data)], { type: 'text/csv;charset=utf-8' }));
  el('a', { href: url, download: `new-hires-mock-${asOf || 'export'}.csv` }).click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

function hiresTable(rows) {
  const body = el('tbody');
  const counter = el('p', { className: 'cite' });
  const fill = () => {
    const list = visibleHires(rows);
    body.replaceChildren(...list.map(r => el('tr', {}, ...COLUMNS.map(([k]) => {
      const value = format(r, k);
      if (k === 'stage' && r.stage) return el('td', {}, el('span', { className: 'badge ' + r.stage, textContent: value }));
      return el('td', { className: NUMERIC.test(k) ? 'num' : '', textContent: value });
    }))));
    if (!list.length) body.append(el('tr', {}, el('td', { colSpan: COLUMNS.length, className: 'muted', textContent: 'No hires match.' })));
    counter.textContent = `As of ${asOf} · ${list.length} of ${rows.length} rows`;
  };
  const head = el('tr', {}, ...COLUMNS.map(([k, title]) => {
    const active = sort.key === k;
    const b = el('button', { type: 'button', id: 'sort-' + k, textContent: title + (active ? (sort.dir > 0 ? ' ▲' : ' ▼') : '') });
    b.onclick = () => { sort = { key: k, dir: active ? -sort.dir : NUMERIC.test(k) || k === 'hire_date' ? -1 : 1 }; render(); };
    const th = el('th', { className: NUMERIC.test(k) ? 'num' : '' }, b);
    if (active) th.setAttribute('aria-sort', sort.dir > 0 ? 'ascending' : 'descending');
    return th;
  }));
  const input = el('input', { type: 'search', id: 'search', placeholder: 'Search name, manager or department', value: search });
  input.setAttribute('aria-label', 'Search hires');
  input.oninput = () => { search = input.value; fill(); };
  fill();
  return el('section', { className: 'card' },
    el('div', { className: 'table-tools' }, input, el('button', { type: 'button', className: 'btn primary', textContent: 'Export CSV', onclick: () => download(rows) })),
    el('div', { className: 'scroll' }, el('table', {}, el('thead', {}, head), body)),
    counter);
}

function render() {
  const focused = document.activeElement && document.activeElement.id;
  const route = location.hash.slice(1);
  const page = PAGES[route] && PAGES[route].roles.includes(persona.role) ? route : 'overview';
  const base = scopeRows(persona.role, persona.name);
  const keys = isHR() ? Object.keys(DIMS) : scored(base) < MIN ? [] : ['recruiter', 'source'];
  const rows = filterRows(base, Object.fromEntries(keys.map(k => [k, filters[k]])));

  $('nav').replaceChildren(...Object.entries(PAGES).filter(([, p]) => p.roles.includes(persona.role)).map(([id, p]) => {
    const a = el('a', { href: '#' + id, id: 'nav-' + id }, icon(p.icon), p.label);
    if (id === page) a.setAttribute('aria-current', 'page');
    return a;
  }));

  const anyFilter = keys.some(k => filters[k] && filters[k].length);
  $('filters').replaceChildren(...keys.map(k => filterMenu(k, unique(base, k))),
    ...(anyFilter ? [el('button', { type: 'button', className: 'link', textContent: 'Clear', onclick: () => { filters = {}; openMenu = null; render(); } })] : []));

  // Non-HR views are blocked when the filtered or left-out group is too small.
  const blocked = !isHR() && tooSmall(base, rows);
  $('viewer').replaceChildren(
    el('span', { className: 'chip', textContent: blocked ? 'Too few to show' : `${scored(rows)} in scope` }),
    personaMenu());

  const info = PAGES[page];
  const scopeText = isHR() ? 'Whole company.' : `${persona.name}: ${scopeKey() === 'department' ? 'department' : 'own hires'} only.`;
  $('page').replaceChildren(
    el('h1', { textContent: info.title }),
    el('p', { className: 'question', textContent: `${info.question} ${scopeText}` }),
    ...(blocked ? [el('div', { className: 'card empty-state' },
      el('h2', { textContent: 'Not enough data' }),
      el('p', { className: 'muted', textContent: `This view, or the hires it leaves out, has fewer than ${MIN} people.` }))]
      : rows.length ? PAGE_BODY[page](rows) : [el('div', { className: 'card empty-state' }, el('p', { textContent: 'No hires match these filters.' }))]));

  if (focused && $(focused)) $(focused).focus({ preventScroll: true });
}

function closeMenu() {
  if (openMenu === null) return;
  openMenu = null;
  render();
}

document.addEventListener('pointerdown', e => { if (!e.target.closest('.menu')) closeMenu(); });
document.addEventListener('keydown', e => { if (e.key === 'Escape') closeMenu(); });
let lastWidth = innerWidth;
window.addEventListener('resize', () => { if (all.length && innerWidth !== lastWidth) { lastWidth = innerWidth; render(); } });
window.addEventListener('hashchange', () => { openMenu = null; $('tip').hidden = true; render(); window.scrollTo(0, 0); });

async function load() {
  try {
    const res = await fetch('/api/data');
    if (!res.ok) throw new Error(await res.text());
    const cells = parseCSV(await res.text());
    asOf = asOfDate(cells);
    all = toRecords(cells).map(r => ({ ...r, quarter: quarter(r.hire_date) }));
    render();
  } catch (e) {
    $('page').replaceChildren(el('p', { className: 'card', textContent: e.message }));
  }
}

load();
