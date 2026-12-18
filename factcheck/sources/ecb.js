// ECB monetary policy meeting schedule fetcher and parser.
//
// Authoritative source:
//   https://www.ecb.europa.eu/press/calendars/mgcgc/html/index.en.html
// Completed meetings move off the schedule. Their announcement dates are in
// the ECB's own monetary policy press conference archive.
//
// Each entry is a date in DD/MM/YYYY format followed by a description. We pick
// only "monetary policy meeting" entries and identify Day 2 (the announcement
// and press conference day).

'use strict';

const fs = require('fs');
const path = require('path');
const https = require('https');

const URL = 'https://www.ecb.europa.eu/press/calendars/mgcgc/html/index.en.html';
const ARCHIVE_URL = 'https://www.ecb.europa.eu/press/tvservices/webcast/html/index.en.html';
const MONTHS = 'January February March April May June July August September October November December'.split(' ');
const DEFAULT_CACHE_DIR = path.join(__dirname, '..', 'cache');
const CACHE_TTL_MS = 24 * 60 * 60 * 1000;

function fetchUrl(url, redirects = 0) {
  return new Promise((resolve, reject) => {
    if (redirects > 5) return reject(new Error('Too many redirects'));
    https
      .get(url, { headers: { 'User-Agent': 'Mozilla/5.0 macropulse-events-factcheck/1.0' } }, (res) => {
        if (
          (res.statusCode === 301 || res.statusCode === 302 || res.statusCode === 303 || res.statusCode === 307) &&
          res.headers.location
        ) {
          res.resume();
          return fetchUrl(new URL(res.headers.location, url).toString(), redirects + 1).then(resolve, reject);
        }
        if (res.statusCode !== 200) {
          res.resume();
          return reject(new Error(`HTTP ${res.statusCode} for ${url}`));
        }
        const chunks = [];
        res.on('data', (c) => chunks.push(c));
        res.on('end', () => resolve(Buffer.concat(chunks).toString('utf8')));
      })
      .on('error', reject);
  });
}

async function fetchEcbPage(url, cacheName, { cacheDir = DEFAULT_CACHE_DIR, useCache = true } = {}) {
  const cachePath = path.join(cacheDir, cacheName);
  if (useCache) {
    try {
      const stat = fs.statSync(cachePath);
      if (Date.now() - stat.mtimeMs < CACHE_TTL_MS) {
        return { html: fs.readFileSync(cachePath, 'utf8'), fromCache: true, cachedAt: stat.mtime };
      }
    } catch (_) {}
  }
  const html = await fetchUrl(url);
  fs.mkdirSync(cacheDir, { recursive: true });
  fs.writeFileSync(cachePath, html, 'utf8');
  return { html, fromCache: false, cachedAt: new Date() };
}

function fetchEcbHtml(opts) {
  return fetchEcbPage(URL, 'ecb.html', opts);
}

function ddmmyyyyToIso(s) {
  const m = s.match(/^(\d{2})\/(\d{2})\/(\d{4})$/);
  if (!m) return null;
  return `${m[3]}-${m[2]}-${m[1]}`;
}

function parseAllEntries(html) {
  // The page lists entries in document order. For each DD/MM/YYYY token we
  // collect the description text up to (but not including) the NEXT DD/MM/YYYY
  // token. This stops one entry's window from absorbing the neighbour's text
  // (which would otherwise cause a Day 1 row to inherit the Day 2 label).
  const out = [];
  const dateRe = /\b(\d{2}\/\d{2}\/\d{4})\b/g;
  const matches = [];
  let m;
  while ((m = dateRe.exec(html))) matches.push({ index: m.index, raw: m[1] });
  for (let i = 0; i < matches.length; i++) {
    const iso = ddmmyyyyToIso(matches[i].raw);
    if (!iso) continue;
    const start = matches[i].index + matches[i].raw.length;
    const end = i + 1 < matches.length ? matches[i + 1].index : Math.min(start + 400, html.length);
    const ctx = html.slice(start, end);
    const desc = ctx.replace(/<[^>]+>/g, ' ').replace(/&nbsp;/g, ' ').replace(/\s+/g, ' ').trim();
    out.push({ iso, desc });
  }
  return out;
}

// Group consecutive (Day 1) -> (Day 2) monetary policy meeting entries.
function extractMonetaryPolicyMeetings(entries, year) {
  const yearEntries = entries.filter((e) => e.iso.startsWith(`${year}-`));
  const meetings = [];
  for (let i = 0; i < yearEntries.length; i++) {
    const e = yearEntries[i];
    if (
      /Governing Council of the ECB/i.test(e.desc) &&
      /monetary policy meeting/i.test(e.desc) &&
      /\(Day 2\)/i.test(e.desc)
    ) {
      // Day 1 is typically the previous entry.
      const prev = yearEntries[i - 1];
      const day1 = prev && /\(Day 1\)/i.test(prev.desc) ? prev.iso : null;
      meetings.push({
        meeting_label: `Governing Council monetary policy meeting (${e.iso})`,
        day1,
        day2: e.iso,
      });
    }
  }
  return meetings;
}

// Parse only rows of the archive's date/location list, not dates from
// navigation, featured content or other elements on the page.
function parseArchiveDates(html) {
  const list = html.match(/<dl\b[^>]*>\s*<dt>\s*<strong>\s*Date\s*<\/strong>\s*<\/dt>\s*<dd>\s*<strong>\s*Location\s*<\/strong>\s*<\/dd>([\s\S]*?)<\/dl>/i);
  if (!list) return [];
  const dates = new Set();
  const rows = /<dt\b[^>]*>\s*(\d{1,2})\s+([A-Za-z]+)\s+(\d{4})\s*<\/dt>\s*<dd\b[^>]*>/gi;
  for (const [, day, month, year] of list[1].matchAll(rows)) {
    const monthNum = MONTHS.findIndex((name) => name.toLowerCase() === month.toLowerCase()) + 1;
    if (!monthNum) continue;
    const iso = `${year}-${String(monthNum).padStart(2, '0')}-${day.padStart(2, '0')}`;
    const date = new Date(iso + 'T00:00:00Z');
    if (!Number.isNaN(date.getTime()) && date.toISOString().slice(0, 10) === iso) dates.add(iso);
  }
  return [...dates].sort();
}

function combineMeetings(scheduled, archiveDates, year) {
  const byDate = new Map();
  for (const date of archiveDates) {
    if (!date.startsWith(`${year}-`)) continue;
    byDate.set(date, {
      meeting_label: `ECB monetary policy press conference (${date})`,
      day1: null,
      day2: date,
    });
  }
  // Keep the schedule's Day 1 metadata when the sources overlap.
  for (const meeting of scheduled) byDate.set(meeting.day2, meeting);
  return [...byDate.values()].sort((a, b) => a.day2.localeCompare(b.day2));
}

async function getEcbMeetings(year, opts = {}) {
  const schedule = await fetchEcbHtml(opts);
  const entries = parseAllEntries(schedule.html);
  const scheduled = extractMonetaryPolicyMeetings(entries, year);
  const scheduleYears = new Set(entries.map(({ iso }) => Number(iso.slice(0, 4))));
  const anyScheduled = [...scheduleYears].some((y) => extractMonetaryPolicyMeetings(entries, y).length > 0);
  if (!anyScheduled) throw new Error(`No ECB meetings parsed from ${URL}`);

  // The archive is for completed meetings, so only fetch it for current or
  // past years. A source failure must still fail the check.
  if (year > new Date().getUTCFullYear()) {
    return { year, source: URL, fromCache: schedule.fromCache, cachedAt: schedule.cachedAt,
      meetings: scheduled, notFound: scheduled.length === 0 };
  }

  const archive = await fetchEcbPage(ARCHIVE_URL, 'ecb-webcasts.html', opts);
  const archiveDates = parseArchiveDates(archive.html);
  if (!archiveDates.length) throw new Error(`No ECB press conference dates parsed from ${ARCHIVE_URL}`);
  const meetings = combineMeetings(scheduled, archiveDates, year);
  return {
    year, source: `${URL} + ${ARCHIVE_URL}`,
    fromCache: schedule.fromCache || archive.fromCache,
    cachedAt: new Date(Math.min(schedule.cachedAt, archive.cachedAt)),
    meetings, notFound: meetings.length === 0,
  };
}

module.exports = {
  URL,
  ARCHIVE_URL,
  fetchEcbHtml,
  getEcbMeetings,
  _internals: { parseAllEntries, extractMonetaryPolicyMeetings, ddmmyyyyToIso, parseArchiveDates, combineMeetings },
};
