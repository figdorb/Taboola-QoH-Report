const test = require('node:test');
const assert = require('node:assert');
const { parseCSV, toRecords, stat, breakdown, tooSmall, quarter } = require('../lib/metrics');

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
