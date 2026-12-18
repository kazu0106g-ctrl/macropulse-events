'use strict';

const assert = require('node:assert/strict');
const { test } = require('node:test');
const {
  parseArchiveDates, parseAllEntries, extractMonetaryPolicyMeetings, combineMeetings,
} = require('./ecb')._internals;

const archive = `
<div class="image-date">17 January 2026</div>
<dl><dt>12 May 2026</dt><dd>Unrelated date list</dd></dl>
<dl>
<dt><strong>Date</strong></dt><dd><strong>Location</strong></dd>
<dt>17 December 2026</dt><dd><p><a href="/webcast">Frankfurt am Main</a></p></dd>
<dt>29 October 2026</dt><dd>Frankfurt am Main</dd>
<dt>29 October 2026</dt><dd>Frankfurt am Main</dd>
<dt>5 February 2026</dt><dd>Frankfurt am Main</dd>
<dt>18 December 2025</dt><dd>Frankfurt am Main</dd>
<dt>30 February 2026</dt><dd>Invalid</dd>
</dl>`;

const schedule = `
<dt>28/10/2026</dt><dd>Governing Council of the ECB: monetary policy meeting (Day 1)</dd>
<dt>29/10/2026</dt><dd>Governing Council of the ECB: monetary policy meeting (Day 2)</dd>
<dt>04/02/2027</dt><dd>Governing Council of the ECB: monetary policy meeting (Day 2)</dd>
<dt>24/02/2027</dt><dd>Governing Council of the ECB: non-monetary policy meeting</dd>`;

test('reads archived decision dates without pulling in unrelated or malformed dates', () => {
  assert.deepEqual(parseArchiveDates(archive), [
    '2025-12-18', '2026-02-05', '2026-10-29', '2026-12-17',
  ]);
  assert.deepEqual(parseArchiveDates('<div>No archive rows</div>'), []);
});

test('checks a year that has rolled off the forward schedule', () => {
  const entries = parseAllEntries(schedule.slice(schedule.indexOf('<dt>04/02/2027')));
  assert.deepEqual(extractMonetaryPolicyMeetings(entries, 2026), []);
  const meetings = combineMeetings([], parseArchiveDates(archive), 2026);
  assert.deepEqual(meetings.map((m) => m.day2), ['2026-02-05', '2026-10-29', '2026-12-17']);
  assert.equal(meetings[2].day1, null);
});

test('deduplicates overlap and preserves Day 1 when it is available', () => {
  const entries = parseAllEntries(schedule);
  const dates = parseArchiveDates(archive);
  const meetings = combineMeetings(extractMonetaryPolicyMeetings(entries, 2026), dates, 2026);
  assert.equal(meetings.length, 3);
  assert.equal(meetings[1].day1, '2026-10-28');
  assert.deepEqual(combineMeetings(extractMonetaryPolicyMeetings(entries, 2027), dates, 2027)
    .map((m) => m.day2), ['2027-02-04']);
});
