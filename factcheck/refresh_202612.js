'use strict';

const fs = require('fs');
const path = require('path');
const root = path.join(__dirname, '..');
const events = JSON.parse(fs.readFileSync(path.join(root, 'events.json'), 'utf8'));
const changes = [];
const additions = [];

function add(prefix, date, source, id = `${prefix}_${date.slice(0, 7).replace('-', '')}`) {
  if (events.some((e) => e.id === id && e.date === date)) return;
  if (events.some((e) => e.id === id) && prefix !== 'us_claims') throw new Error(`Conflicting ${id}`);
  const template = events.find((e) => e.id.startsWith(`${prefix}_`));
  if (!template) throw new Error(`Missing template: ${prefix}`);
  const event = { ...template, id, date, forecast: null, previous: null, sourceUrl: source };
  events.push(event);
  additions.push({ id, date, source });
}

(async () => {
  for (const [id, date, source] of [
    ['jp_retail_202612', '2026-12-28', 'https://www.e-stat.go.jp/release-calendar'],
    ['jp_indprod_202612', '2026-12-28', 'https://www.e-stat.go.jp/release-calendar'],
    ['uk_unemp_202612', '2026-12-15', 'https://www.ons.gov.uk/employmentandlabourmarket/peopleinwork/employmentandemployeetypes/bulletins/uklabourmarket/november2026'],
    ['us_empire_202612', '2026-12-15', 'https://www.newyorkfed.org/research/calendars/i-dec26.html'],
    ['de_cpi_202612', '2026-12-10', 'https://www.destatis.de/EN/Press/2026/11/PE26_417_611.html'],
  ]) {
    const matches = events.filter((e) => e.id === id);
    if (matches.length !== 1) throw new Error(`Expected one ${id}`);
    if (matches[0].date !== date) changes.push({ id, before: matches[0].date, date, source });
    matches[0].date = date;
    if (id === 'de_cpi_202612') {
      Object.assign(matches[0], {
        name: '\u72ecCPI\uff08\u78ba\u5831\uff09', nameEn: 'Germany CPI (Final)', nameCn: '\u5fb7\u56fdCPI\uff08\u7ec8\u503c\uff09',
        releaseStage: 'final', referencePeriod: '2026-11', sourceUrl: source,
      });
    }
  }

  // Extend only officially published January/February releases, without extrapolation.
  for (const [prefix, moduleName, fn] of [
    ['boj', 'boj', 'getBojMeetings'], ['fomc', 'fomc', 'getFomcMeetings'], ['ecb', 'ecb', 'getEcbMeetings'],
  ]) {
    const result = await require(`./sources/${moduleName}`)[fn](2027);
    if (result.notFound) throw new Error(`${prefix}: 2027 schedule not parsed`);
    for (const meeting of result.meetings.filter((m) => m.day2 <= '2027-02-28')) add(prefix, meeting.day2, result.source);
  }
  const bls = require('./sources/bls');
  for (const key of Object.keys(bls.RELEASES)) {
    const result = await bls.getReleases(key, 2027);
    for (const release of result.releases.filter((r) => r.releaseDate <= '2027-02-28')) {
      for (const prefix of result.eventPrefixes) add(prefix, release.releaseDate, result.source);
    }
  }

  const cpi = 'https://www.stat.go.jp/data/kouhyou/e-stat_cpi.xml';
  for (const date of ['2027-01-22', '2027-02-19']) {
    for (const prefix of ['jp_cpi', 'jp_core_cpi']) add(prefix, date, cpi);
  }
  add('jp_unemp', '2027-01-29', 'https://www.stat.go.jp/data/roudou/pdf/kohyo26.pdf');
  const canada = 'https://www150.statcan.gc.ca/n1/release-diffusion/2026-eng.pdf';
  for (const [prefix, dates] of [
    ['ca_trade', ['2027-01-06', '2027-02-04']],
    ['ca_employ', ['2027-01-08', '2027-02-05']],
    ['ca_unemp', ['2027-01-08', '2027-02-05']],
    ['ca_cpi', ['2027-01-18', '2027-02-16']],
    ['ca_retail', ['2027-01-22', '2027-02-19']],
    ['ca_gdp', ['2027-01-29']],
  ]) for (const date of dates) add(prefix, date, canada);
  add('boc', '2027-01-27', 'https://www.bankofcanada.ca/core-functions/monetary-policy/key-interest-rate/');
  const absLabour = 'https://www.abs.gov.au/statistics/labour/employment-and-unemployment/labour-force-australia';
  for (const date of ['2027-01-21', '2027-02-18']) {
    for (const prefix of ['au_employ', 'au_unemp']) add(prefix, date, absLabour);
  }
  const absCpi = 'https://www.abs.gov.au/statistics/economy/price-indexes-and-inflation/consumer-price-index-australia';
  add('au_cpi', '2027-01-06', absCpi, 'au_cpi_202701_202611');
  for (const date of ['2027-01-27', '2027-02-24']) add('au_cpi', date, absCpi);
  add('au_household', '2027-01-12', 'https://www.abs.gov.au/statistics/economy/finance/monthly-household-spending-indicator');
  const claims = 'https://oui.doleta.gov/unemploy/archive.asp';
  for (const date of ['2027-01-07', '2027-01-14', '2027-01-21', '2027-01-28', '2027-02-04', '2027-02-11', '2027-02-18', '2027-02-25']) add('us_claims', date, claims);

  fs.writeFileSync(path.join(root, 'events.json'), JSON.stringify(events, null, 2) + '\n');
  const reportPath = path.join(__dirname, 'reports', 'calendar_refresh_2026-12-01.json');
  if (changes.length || additions.length) {
    const old = fs.existsSync(reportPath) ? JSON.parse(fs.readFileSync(reportPath, 'utf8')) : { changes: [], additions: [] };
    for (const [key, entries] of [['changes', changes], ['additions', additions]]) {
      for (const entry of entries) if (!old[key].some((item) => item.id === entry.id && item.date === entry.date)) old[key].push(entry);
    }
    fs.writeFileSync(reportPath, JSON.stringify(old, null, 2) + '\n');
  }
  console.log(JSON.stringify({ corrected: changes.length, added: additions.length, total: events.length }));
})().catch((error) => { console.error(error); process.exitCode = 1; });
