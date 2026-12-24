# Hardware Insert Callout Generator

Static web app (no backend, no build step) that generates drawing notes for
helical inserts, self-clinching nuts and clinch studs. Hosted on GitHub Pages.
Baseline: app v1.9.0, data v0.18. Product spec: PRD v0.16.

## Layout
- index.html, styles.css: shell and styling
- src/logic.js: note builder, validation, length/hardness logic (core)
- src/app.js: UI, state, URL-hash codec
- src/drawing.js: scaled cross-section SVG, PNG export
- data/*.csv: all dimensions and compatibility tables (+ data/README.md)
- tests/notes.test.mjs: golden-note regression tests

## Rules
- Never invent engineering values. Missing data stays missing. Every hardware
  row must keep its source reference (sources.csv).
- Dimensions and compatibility live in the CSVs, not in JS.
- Threads are driven by threads.csv (in_app_scope=Y). Supported: 4-40, 6-32,
  8-32, 10-32, 1/4-20, 5/16-24, 3/8-24, 1/2-20. 5/16-18 is intentionally
  removed. No clinch studs for 5/16-24, 3/8-24, 1/2-20.
- Out of scope: metric, FHP, M45938/3, M63540/2, accounts, PDF/CAD export.
- Identical selection + data must yield an identical plain-text note.
- A stud shorter than the suggested length is NOT an error unless it fails
  substrate clearance.
- Defaults: insert, 5052-H32, .250 in, 10-32, thru, plug tap, qty 4, Auto
  length, near side, current PN mode. Qty 1 omits the prefix; >1 uses "nX".
- Golden notes pin 6061-T6 unless a test sets material.
- Thickness/quantity dropdowns must scroll only the list, not the page.
- The app is a drafting aid, not engineering certification.

## Workflow
- Run tests before every commit: `node tests/notes.test.mjs`
- Any data or behavior change: add or update a test, bump the version, and
  update the README/PRD.
- Work on a branch and open a PR; don't push directly to main.
- Preview locally with `python3 -m http.server` (CSVs load via fetch, so
  file:// won't work).
