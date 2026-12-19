'use strict';

const assert = require('node:assert/strict');
const { parseScheduleEntries } = require('./cao')._internals;

const html = `<tbody>
<tr><td></td><td></td><td>令和8年12月16日</td></tr>
<tr><td></td><td></td><td>令和9年 1月18日</td></tr>
<tr><td></td><td></td><td>2月 18日</td></tr>
<tr><td></td><td></td><td>4月14日</td></tr>
</tbody>`;
assert.deepEqual(parseScheduleEntries(html, 2026).map(x => x.date), ['2026-12-16']);
assert.deepEqual(parseScheduleEntries(html, 2027).map(x => x.date), ['2027-01-18', '2027-02-18', '2027-04-14']);
console.log('CAO year rollover tests passed');
