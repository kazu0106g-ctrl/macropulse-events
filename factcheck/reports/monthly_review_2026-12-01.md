# Monthly Calendar Review - 2026-12-01

## Final Public Verification

- Earnings refresh succeeded with zero collection errors: https://github.com/kazu0106g-ctrl/macropulse-events/actions/runs/46645728033
- Official-source factcheck succeeded: https://github.com/kazu0106g-ctrl/macropulse-events/actions/runs/46646079019
- All 536 configured symbols were refreshed on December 1. Confirmed: 58; review required: 478; missing dates: 0; past dates: 0; stale records: 0.
- At 2026-12-01 12:31 UTC, all 725 public event records matched the reviewed JSON. The published earnings JSON also matched the refreshed data.
- Purged events and earnings caches, then verified dates, confirmation flags and sources for CRM, AVGO, MU, KVUE, ROKU, COST, ADBE and ORCL through the app-facing earnings API; every sample matched.

## Calendar Changes

- Corrected five December dates. Original dates and source URLs are retained in `calendar_refresh_2026-12-01.json`.
- Japanese retail sales and industrial production: December 28.
- UK unemployment and Empire State manufacturing survey: December 15.
- Germany CPI: December 10 for the final November release. Explicitly labelled this as final, rather than keeping the unsupported December 23 date.
- Added 48 officially scheduled January/February 2027 releases. The feed now has 725 records (677 in 2026 and 48 in 2027).
- Preserved all other published records and their existing data fields.

## Validation Scope

- Structural checks passed for all 725 records. The 2027 additions have no structural warnings.
- The configured 2026 issuer comparison matched 162 records, with no date mismatches or source errors after correction. This is a subset of the feed, not a statement that all 725 records have been independently confirmed.
- Supplementary checks used ONS, the New York Fed economic calendar, Destatis, the Statistics Bureau CPI XML, Statistics Canada, ABS, Bank of Canada, and the US weekly claims publication schedule.
- Compared major US release dates with the New York Fed calendar as a second official reference.
- The 2027 additions cover selected central-bank decisions, US BLS releases and weekly claims, Japanese CPI/unemployment, and published Canadian and Australian releases.

## Earnings Changes

- Retained the configured 536-symbol scope and the existing free-source SEC/Alpha Vantage pipeline.
- Verified SEC submissions identities and added missing lookup fallbacks for KVUE (CIK 0001944048) and ROKU (CIK 0001428439).
- Confirmed Salesforce December 2, Broadcom December 9 and Micron December 17 against issuer announcements. Source URLs are retained in overrides and published JSON.
- Estimates and source disagreements remain unconfirmed and require review; collecting a date does not make it an official announcement.
- Existing rollover and source-parser regression tests passed, as did CI.

## Remaining Limits

- The 2027 feed is a partial extension, not a complete world economic calendar. The Census 2027 annual URL returned no 2027 calendar rows, and the BEA schedule contained no 2027 rows at review time. Those missing schedules were not extrapolated.
- Some indicators outside the configured issuer comparisons still need individual verification. Do not interpret a zero mismatch count as full official-source coverage.
- Historical China trade dates June 7 and November 7, 2026 retain weekend audit warnings pending issuer confirmation; these are not upcoming December releases.
- No new paid data source, Cloud Run job, or deployment was introduced.
