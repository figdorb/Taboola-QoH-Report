// Pure calculation and access rules, shared by the page and the tests.
(function (root) {
  const MIN = 5;

  function parseCSV(text) {
    const rows = [[]];
    let cell = '', quoted = false;
    for (let i = 0; i < text.length; i++) {
      const c = text[i];
      if (quoted) {
        if (c === '"' && text[i + 1] === '"') { cell += '"'; i++; }
        else if (c === '"') quoted = false;
        else cell += c;
      } else if (c === '"') quoted = true;
      else if (c === ',') { rows[rows.length - 1].push(cell); cell = ''; }
      else if (c === '\n') { rows[rows.length - 1].push(cell); cell = ''; rows.push([]); }
      else if (c !== '\r') cell += c;
    }
    rows[rows.length - 1].push(cell);
    return rows;
  }

  function toRecords(rows) {
    const head = rows[0];
    for (const needed of ['employee_id', 'manager', 'department', 'qoh', 'stage', 'retention_score']) {
      if (!head.includes(needed)) throw new Error('Missing column in the sheet: ' + needed);
    }
    return rows.slice(1)
      .map(r => Object.fromEntries(head.map((h, i) => [h, r[i] ?? ''])))
      .filter(r => r.employee_id.startsWith('EMP-'));
  }

  const num = v => (v === '' || v == null ? null : Number(v));
  const mean = a => (a.length ? a.reduce((s, x) => s + x, 0) / a.length : null);

  // Average of one field over rows, hidden when fewer than MIN rows have a value.
  function stat(rows, field, stage, min = MIN) {
    const values = rows.filter(r => !stage || r.stage === stage).map(r => num(r[field])).filter(v => v !== null);
    return { n: values.length, avg: values.length && values.length >= min ? mean(values) : null };
  }

  // Group comparison. With protect on, also hide the next smallest group when
  // the hidden groups add up to fewer than MIN, so they cannot be worked out by subtraction.
  function breakdown(rows, key, field, stage, protect, min = MIN) {
    const names = [...new Set(rows.map(r => r[key]))].sort();
    const out = names.map(name => ({ name, ...stat(rows.filter(r => r[key] === name), field, stage, min) }));
    if (protect) {
      let hidden = out.filter(g => g.avg === null).reduce((s, g) => s + g.n, 0);
      const shown = out.filter(g => g.avg !== null).sort((a, b) => a.n - b.n);
      while (hidden > 0 && hidden < MIN && shown.length) {
        const g = shown.shift();
        g.avg = null;
        hidden += g.n;
      }
    }
    return out;
  }

  // A filter value is one string, or a list of strings (any of them matches).
  const filterRows = (rows, filters) =>
    rows.filter(r => Object.entries(filters).every(([k, v]) => !v || !v.length || (Array.isArray(v) ? v.includes(r[k]) : r[k] === v)));

  // Company-wide average to compare a view against. With protect on, hidden when the
  // hires outside the view number 1 to MIN-1, so they cannot be worked out.
  function benchmark(all, view, field, stage, protect) {
    const company = stat(all, field, stage);
    const outside = company.n - stat(view, field, stage).n;
    return protect && outside > 0 && outside < MIN ? null : company.avg;
  }

  // The sheet keeps its date in two header cells: "as_of_date", then the date.
  function asOfDate(rows) {
    const i = rows[0].indexOf('as_of_date');
    return i < 0 ? '' : rows[0][i + 1] || '';
  }

  // Cells that a spreadsheet would read as a formula get a leading apostrophe.
  function toCSV(rows) {
    const cell = v => {
      let s = String(v ?? '');
      if (/^[=+\-@\t\r]/.test(s)) s = "'" + s;
      return /[",\r\n]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s;
    };
    return rows.map(r => r.map(cell).join(',')).join('\r\n');
  }

  // A filtered view is blocked when it, or what it leaves out, covers 1 to MIN-1 scored hires.
  function tooSmall(base, filtered) {
    const count = a => a.filter(r => r.stage).length;
    const left = count(base) - count(filtered);
    return count(filtered) < MIN || (left > 0 && left < MIN);
  }

  const quarter = date => date.slice(0, 4) + ' Q' + Math.ceil(Number(date.slice(5, 7)) / 3);

  // Hires with a missing source or recruiter, with what is wrong and who should fix it.
  function toFix(rows) {
    const missing = v => !v || v === 'Unknown';
    return rows.filter(r => missing(r.source) || missing(r.recruiter)).map(r => {
      const noRecruiter = missing(r.recruiter);
      const issue = noRecruiter && missing(r.source) ? 'No Greenhouse record' : noRecruiter ? 'Recruiter missing' : 'Source missing';
      return { ...r, issue, owner: noRecruiter ? 'TA lead or HR operations' : r.recruiter };
    });
  }

  const api = { toFix, MIN, parseCSV, toRecords, stat, breakdown, filterRows, tooSmall, quarter, benchmark, asOfDate, toCSV };
  if (typeof module !== 'undefined') module.exports = api;
  else root.QoH = api;
})(this);
