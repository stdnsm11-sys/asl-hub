# ASL Hub (rebuild)

ASL Hub is an offline web app for Deaf and hard of hearing students: each student builds a sign dictionary with their own videos, practices, and grown-ups track spontaneous sign use. Everything is saved on the device. Nothing is sent anywhere.

This repo is the rebuild. It is worked on in phases; see the plan doc "ASL Hub rebuild plan".

## Phase 1 (this version): foundation

- The app is now built with Vite, so it is split into files and can be tested.
- **Works offline for real:** a service worker caches the whole app, and the fonts (Atkinson Hyperlegible, Fredoka) are bundled. The app makes no outside requests.
- **Keeps today's data:** it opens the same database (`sign-dictionary`) and upgrades it from version 2 to 3 without changing any record or video. Settings → Offline & storage shows what was carried over.
- Screens look and work the same as before. The redesign (Student mode, Grown-up area) is Phase 2.

Important: browsers keep data per web address. The upgrade reads existing data only when the new version is published at the **same address** as the old app. On a different address (like a test copy), move data with Settings → Back up on the old app, then Restore on the new one.

## Run it

```
npm ci
npm run dev        # local dev server
npm run build      # builds to dist/
npm test           # unit tests + browser tests
```

Browser tests run in Chromium here, and in Chromium and WebKit (iPad Safari's engine) on GitHub Actions.

## Publishing

Netlify builds from this repo (`netlify.toml`). Deploy previews and branch deploys are free and are the test copy. Only publish to the classroom address when the teacher says go.

## Privacy

Never commit student names, videos, backups or other student information. Test data in `tests/` is made up.

## Phase 3 (Dec 2026, test copy)
- **This week words:** a grown-up stars up to 5 words per student (word page, Grown-up tools). My Dictionary gets a "This week" chip.
- **Words / Phrases switch** on My Dictionary.
- **Built-in pictures:** "Pick a picture" offers about 200 simple pictures by category. They are drawn on the device and saved as the word's picture. There is no outside picture search.
- **Ready-made setups** in Manage: Pre-reader, Beginning reader and Older student. Record sound stays off. Students keep their own settings ("Custom") until a setup is picked.
- **Quick log:** Tracking opens on a quick logger (tap the word, then Save; the other answers stay picked). Reports has **Print IEP summary**.
- The Dev Kit has suites for each feature: focus, dictswitch, presets and quicklog.
