# ASL Hub: notes for Claude

Read this first in every session. It is everything a new Claude needs to keep working on this app.

## What the app is

ASL Hub is an offline web app on an iPad for Deaf and hard of hearing students. Each student builds a sign
dictionary with their own videos, practices signs, and grown-ups track spontaneous sign use. Everything is
saved on the device (IndexedDB). The app makes no outside requests and sends nothing anywhere, except the
optional Dev Kit report described below.

The teacher who uses it wants it **very user friendly and simple**. Write every screen, message and reply in
plain, short sentences. No jargon.

## Rules that always hold

1. **Never lose data.** Hide, never hard-delete. Any change to saved records must keep old records readable.
   The database is `sign-dictionary`, version 3. A change to its shape needs an upgrade step and a test that
   every record and video byte survives (see `tests/e2e/foundation.spec.js`).
2. **No student information leaves the iPad.** Never put student names, videos, backups or data into this
   repo, a prompt to another service, a test, or a screenshot. Test data is made up (`src/devkit/fixture.js`).
3. **Test copy first.** Every change goes to a test address first. The classroom address is updated only when
   the teacher says go, and only after she makes a backup in the app (Settings & backups, then Back up now).
4. **Students never reach grown-up controls without the PIN.** The PIN is stored hashed (`src/pin.js`).
5. The app never changes a student's level or settings by itself.

## How it is built

- Vite 8 + `vite-plugin-pwa` (service worker, works offline). Plain JavaScript, no framework.
- `src/legacy-app.js`: the whole app (screens, actions, state `S`). `src/db.js`: IndexedDB.
  `src/tour.js`: the "Tour of what's new". `src/zip.js`: backup zip files. `src/pictures.js`: built-in pictures.
  `src/selfcheck.js`: `APP_VERSION` and the quick checks. `src/devkit/`: the Dev Kit tester.
- Browsers keep data **per web address**. The new version reads the old data only when it is published at the
  same address as the app the teacher already uses. On any other address, move data with Back up (old address)
  and Restore (new address).
- Updates: the app checks `/version.json` and refreshes itself at a safe moment. Bump `APP_VERSION` in
  `src/selfcheck.js` with every change.
- `?sandbox=1` opens a practice copy with made-up students in a separate database (`asl-hub-sandbox`).
  `?tour=1` starts the tour on the real app (it only looks, never writes). `?sandbox=1&tour=1` runs it on the
  practice copy.

## Commands

```
npm ci              # install
npm run dev         # local dev server
npm run build       # build to dist/
npm test            # unit tests (Vitest) + browser tests (Playwright)
npm run handoff     # builds handoff/asl-hub-ready-to-publish.zip and handoff/asl-hub-source.zip
```

Browser tests run in Chromium locally and in Chromium + WebKit (iPad Safari's engine) on GitHub Actions.
Run the tests before every publish. Never skip or delete a test to get green.

## Testing on the iPad: the Dev Kit

Settings & backups, then Offline & storage, then "Dev Kit tester". "Run all" runs every feature check on the
practice copy and posts a short report to the site's Netlify form `devkit-report` (Netlify site, Forms). The
report holds only pass/fail lines and the device type, never student data.

## Publishing (Netlify)

- `netlify.toml` builds from this repo: `npm ci && npm run build`, publish `dist`.
- `public/_headers` carries the same cache headers, so a drag-and-drop upload of `dist` works too.
- Every deploy has its own permalink (`https://<deploy-id>--<site>.netlify.app`). Give the teacher that link
  after each change so she can test the exact version.

## Working style

- Small steps: build, test, publish to the test copy, then tell the teacher what to try.
- Say what was checked and what was guessed.
- Keep `README.md` short and up to date with what changed.
