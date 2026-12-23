const test = require('node:test');
const assert = require('node:assert');
const { parseCSV, toRecords, stat, breakdown, tooSmall, quarter, filterRows, benchmark, asOfDate, toCSV } = require('../lib/metrics');

const hires = (n, extra) => Array.from({ length: n }, () => ({ stage: 'final', qoh: '50', ...extra }));

test('parses quoted cells', () => {
  assert.deepStrictEqual(parseCSV('a,"b,""c"""\r\n1,2'), [['a', 'b,"c"'], ['1', '2']]);
});
test('rejects a sheet with missing columns', () => {
  assert.throws(() => toRecords([['employee_id']]), /Missing column/);
});
test('hides averages under 5 hires', () => {
  assert.strictEqual(stat(hires(4), 'qoh', 'final').avg, null);
  assert.strictEqual(stat(hires(5), 'qoh', 'final').avg, 50);
});
test('hides a second group so a small one cannot be worked out', () => {
  const rows = [...hires(2, { s: 'a' }), ...hires(6, { s: 'b' }), ...hires(9, { s: 'c' })];
  assert.deepStrictEqual(breakdown(rows, 's', 'qoh', 'final', true).map(g => g.avg), [null, null, 50]);
});
test('blocks a filter that leaves out fewer than 5 hires', () => {
  assert.ok(tooSmall(hires(12), hires(11)));
  assert.ok(!tooSmall(hires(12), hires(6)));
});
test('labels hire quarters', () => assert.strictEqual(quarter('2026-05-03'), '2026 Q2'));
test('filters by one value or several', () => {
  const rows = [{ s: 'a' }, { s: 'b' }, { s: 'c' }];
  assert.strictEqual(filterRows(rows, { s: 'a' }).length, 1);
  assert.strictEqual(filterRows(rows, { s: ['a', 'b'] }).length, 2);
  assert.strictEqual(filterRows(rows, { s: [] }).length, 3);
});
test('hides the company average when few hires are outside the view', () => {
  const all = hires(12);
  assert.strictEqual(benchmark(all, all.slice(0, 9), 'qoh', 'final', true), null);
  assert.strictEqual(benchmark(all, all.slice(0, 6), 'qoh', 'final', true), 50);
  assert.strictEqual(benchmark(all, all, 'qoh', 'final', true), 50);
});
test('reads the sheet date', () => assert.strictEqual(asOfDate([['a', 'as_of_date', '2026-12-23']]), '2026-12-23'));
test('escapes formulas and quotes in the export', () => {
  assert.strictEqual(toCSV([['=1+1', 'a,"b"']]), '\'=1+1,"a,""b"""');
});
test('can show small groups when the minimum is lowered', () => {
  const rows = [...hires(1, { s: 'a' }), ...hires(6, { s: 'b' })];
  assert.deepStrictEqual(breakdown(rows, 's', 'qoh', 'final', false, 1).map(g => g.avg), [50, 50]);
  assert.strictEqual(stat([], 'qoh', 'final', 1).avg, null);
});
test('routes records with missing data to an owner', () => {
  const { toFix } = require('../lib/metrics');
  const rows = [{ source: 'Unknown', recruiter: 'Unknown' }, { source: '', recruiter: 'Ann' }, { source: 'Agency', recruiter: 'Ann' }];
  assert.deepStrictEqual(toFix(rows).map(r => [r.issue, r.owner]),
    [['No Greenhouse record', 'TA lead or HR operations'], ['Source missing', 'Ann']]);
});
