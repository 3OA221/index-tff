# CLAUDE.md

Rules and context for every session working on this repository (v0.6). Sections 2, 3, 4, 6, 7 and 11 below are copied from the v0.6 build specification (`tff-v0.6-build-prompt.md`). The functional specification (section 8), visual values (9), UI text (10) and the prototype (`tff-v0.6-prototype.zip`, `tff-v0.6-screenshots.zip`) are not in the repository: ask the user for them if a stage needs them. The prototype is also the private Claude artifact `b526f1bb-e788-4de9-bcc8-22277ca52334` ("web v0.6").

## Project notes

Keep this list current at the end of every stage (where things live).

- Status: Stages 1–8 done. `README.md` replaced in Stage 7 (user-approved).
- Tests (Stage 8): `npm run test` = `scripts/test-landing.ts` + `scripts/test-strips.ts` + Playwright (`playwright.config.ts`, `tests/site.spec.ts`: views from their hash, "tff", work open/close, language switch keeps the hash and the stage height, strip rule in the DOM, axe on 9 pages; every test fails on a console error or warning). Runs against the built site (`npm run build` first; it starts `astro preview` on 4321). `@playwright/test` and `playwright-core` pinned to 1.63.0 (the session's preinstalled browser); CI installs Chromium and runs `npm run test` after the build.
- `<html>` attributes are replaced on a router swap: the `js` class is re-added on `astro:after-swap` in `Base.astro`. Stage 3 report: `docs/v0.6-stage-3-report.md` (the other files in `docs/` are v0.5 reports).
- App root page `src/components/pages/HomePage.astro`: the shell markup, the data as JSON (`[data-app]`), one `<template data-work-tpl>` per work (the work article, shown in place on `#work-NN`), a `<noscript>` list. Browser modules in `src/scripts/app/`: `main.ts` (state, filters, words and panels, pop-up, dock, views and hash, opening a work, Esc order; set up on every `astro:page-load`, torn down through an AbortController), `cube.ts`, `quat.ts`, `strip.ts` (events strip), `landing.ts` (weights; `node scripts/test-landing.ts`), `arrange.ts` (pure strip arrangement: deal works over 4 rows, 1–3 pictures each with the cover, no work next to itself across the wrap, no work in two rows; drops extra pictures from a work that has more than half a row, never its cover; `node scripts/test-strips.ts`), `strips.ts` (the four image strips under the cube: drift, hover stop, drag push, click turns the cube to the work), `room.ts` (`#room`: slabs layout, filter animation, parallax). `books.ts` (`#books`: room and table SVG, 3D books, book card; positions from `bookX()`, centre 720 because the spec's 797 does not fit the drawn table), `secret.ts` (`#secret`, opened by typing "tff": four walls, drag snaps to a wall, arrow keys). The index (`#index`) is rendered in `main.ts` (`renderIndex`, orders in `CMP`); its titles are real `/work/NN/` links (`data-astro-reload`), a plain click opens the work in place. Esc order in `main.ts`: lightbox (native dialog), book card, player list, event pop-up, word panel, work, secret room.
- Shell: `src/components/shell/` (`Strip.astro`, `Player.astro` with `transition:persist="player"`, `Footer.astro`), `src/components/LangSwitch.astro`; styles `src/styles/global.css` (variables, `--surface` and `--strip-h` registered so they transition) and `src/styles/shell.css`. `ClientRouter` only on the app pages (`kind="app"` in `Base.astro`). Layout selectors use `body[data-view]`; `html[data-view='work']` only turns the surface white (set at the click, before the burst).
- The app keeps the language links' hash on the current view (`route()` in `main.ts`), because the router reads the link before other click handlers run. `src/scripts/player.ts` exports `playerListOpen()` and listens for `tff:pause` / `tff:close-list`.
- UnoCSS `blocklist` in `uno.config.ts`: shell class names it would read as utilities (`pl` = padding-left).
- Astro static site, TypeScript strict, UnoCSS (`presetWind4`). No UI framework.
- `SITE` and `BASE` live only in `astro.config.mjs` (exported; `scripts/check-links.ts` imports them). Every internal link and asset path goes through `withBase()` / `localePath()` in `src/lib/paths.ts`; never write the base path or `/en` by hand.
- Version label: `SITE_VERSION` in `src/config/site.ts`. Build identifier: `BUILD_ID` in `src/lib/build.ts` (UTC `YYYYMMDD.HHMM.<short commit>`). Footer string `draftVersion` in `src/i18n/ui.ts`.
- UnoCSS's Astro integration injects `uno.css` itself; do not import `virtual:uno.css` in layouts.
- `vp check` settings (format and lint ignores) are in `vite.config.ts`; Astro does not read that file. `README.md` is excluded from formatting (the user's document).
- `@types/node` is a dev dependency so `astro check` accepts the Node imports in `src/lib/build.ts`.
- Node runs the `.ts` scripts directly (type stripping): only erasable TypeScript syntax there.
- Content: `portfolio/NN/` (work.yaml, description.txt, description.en.txt, images), `portfolio/mediums.yaml`, `books/<slug>/` (book.yaml, cover.webp), `events/<date-name>/` (event.yaml, poster.webp), `music/playlist.yaml`, `incoming/`. Written once from the v0.5 data and the prototype by `node scripts/migrate-v06.ts <prototype folder>` (repeatable; the v0.5 sources are gone now, so it is history). Content folders are excluded from `vp check` formatting.
- Collections in `src/content.config.ts`: `works` (glob `[0-9]*/work.yaml`, id = folder name), `mediums`, `books`, `events` (id = folder name), `tracks` (`music/playlist.yaml`, id = position). Images through `image()`. YAML is read with `yaml` (pinned, the version Astro already uses).
- Works access: `getProjects()` in `src/lib/projects.ts` (adds id, resolved cover, description texts read from the folder; default order title A–Z with Czech collation). Previous / next wrap.
- Images: originals are served unprocessed (`image.file.src`); thumbnails `THUMB_WIDTH` 640 px via `getImage()` (`src/lib/media.ts`, `WorkMedia.astro`). Previews pass through unprocessed (still animated). The v0.5 `*-thumb.webp` files were removed.
- Playlist tracks without a file are placeholders (`consent: false`); validation requires `consent: true` only for a track with an audio file.
- `npm run build` = `scripts/validate-data.ts` (7.6; takes an optional root folder, used for the broken-copy test) + `astro build` + `scripts/check-links.ts` (internal links, fragments, a Czech and English page for every work folder).
- Work article `src/components/work/WorkArticle.astro` (also wrapped by `src/components/pages/WorkPage.astro` for `/work/NN/`) + `src/components/work/` + `src/styles/work.css`. `src/scripts/work-media.ts` (`initWorkMedia(root)`): the lightbox and the video posters (youtube-nocookie iframe on click). Base layout `src/layouts/Base.astro` (`kind` = app / work / other sets `data-page`; work pages are white).
- Adding content (Stage 6): `scripts/add-content.ts` (`npm run add-work|add-track|add-book -- <folder>`): copies a folder into `portfolio/<next number>/`, `music/` + `playlist.yaml`, or `books/<folder name>/`, converts the description (.docx via mammoth's HTML output so line breaks survive, .pdf via unpdf, scans refused), runs `validate-data.ts`, removes what it wrote on failure, prints a Markdown report. Workflow `.github/workflows/add-content.yml`: works are added by collaborators committing directly to `main` (user decision, 12 Dec 2026; no pull requests). A push to `main` touching `incoming/**` runs the script per folder and `npm run build`, commits the result to `main`, starts `deploy.yml` with `gh workflow run` (a push by `GITHUB_TOKEN` starts no workflows) and comments the report on the pushed commit; on failure nothing is published and the folder stays in `incoming/`. README (Stage 7) must describe this instead of the pull-request flow. Issue form `.github/ISSUE_TEMPLATE/add-work.yml`. Templates: `portfolio/_template/work.yaml`, `books/_template/book.yaml` (excluded from the books glob and the data check), `music/_template/track.yaml`. Image alt texts may be empty (schema allows it; the data check warns).
- Live site: `https://3oa221.github.io/index-tff/`. Every push to `main` deploys it (`.github/workflows/deploy.yml`); CI (`ci.yml`) runs check and build on pushes to `main` and on pull requests.

## 2. Rules from the user

- Short answers, restrained tone, no emojis. Use Python (or a script) for any calculation, never mental arithmetic. Never fabricate; say plainly what you did not check.
- Work titles are never translated: the creator's original title is shown in both languages.
- The authors' text and formatting stay exactly as in the data: capitalisation, line breaks, typos. English descriptions are labelled drafts. Handles exactly as in the data.
- No invented image captions or alt texts. No copyright line in the footer.
- Every stage ends with change notes: Added / Changed / Removed / Fixed.
- No personal data beyond what is in the data files. Consent for every author is confirmed by the user.
- Desktop only. There is no phone layout and none is wanted now; the site must work in narrower desktop windows down to 560 px wide. Do not add a separate small-screen layout.
- All code, identifiers, file names and URL fragments are in English. User-facing text is Czech and English.
- `README.md` is the user's document. It is replaced once, in Stage 7, by the version supplied with the build prompt, adjusted only where the build differs from what it describes, and shown to the user before the commit. Never add version numbers to it.

## 3. Toolchain (unchanged from v0.5; tested 17 Nov 2026, in use on the live site)

npm with a committed `package-lock.json`. Keep the exact versions already in `package.json`:

| Package                                                        | Version    | Note                                                                  |
| -------------------------------------------------------------- | ---------- | --------------------------------------------------------------------- |
| astro                                                          | 7.4.12     | Node 22.23.4 or newer; the deploy action uses Node 24                 |
| unocss + @unocss/astro                                         | 66.13.0    | `presetWind4` from `unocss`; the integration injects `uno.css` itself |
| typescript                                                     | 6.0.3      | Not TypeScript 7 (`@astrojs/check` needs 5 or 6)                      |
| @astrojs/check                                                 | 0.9.12     |                                                                       |
| @fontsource/inter, /newsreader, /space-grotesk, /ibm-plex-mono | 5.3.0 each | Include the `latin-ext` files (Czech)                                 |
| @types/node (dev)                                              | 24.19.2    |                                                                       |
| vite-plus (dev)                                                | 1.7.0      | `vp check` for format and lint only; never `vp dev` / `vp build`      |

Remove `lite-youtube-embed` if nothing uses it any more. New dependencies only when the specification names them or a stage cannot be done without one; pin exact versions and say why in the change notes. Candidates already foreseen: `@playwright/test` (dev, browser tests, Stage 8), a `.docx` text converter such as `mammoth` and a PDF text extractor such as `unpdf` (dev, only inside the add-work script, Stage 6). None of these is tested yet.

Fonts and weights: Inter 400/700 (UI), Newsreader 400 and 700 italic (the word "text", index titles, descriptions where the prototype uses it), Space Grotesk 400/700 (the word "forma", book titles, the footer "about" text in 400), IBM Plex Mono 400/700 (the word "funkce", small labels).

No UI framework on the public site. Behaviour is small typed TypeScript modules. Scripts run in Node with type stripping: erasable TypeScript syntax only.

## 4. GitHub and hosting

- Repository `3OA221/index-tff` (public; push access). In a cloud session: `add_repo` with owner `3OA221`, repo `index-tff`, access `push`, run the clone command it returns, then `register_repo_root`.
- Versions are branches; `main` is the current version and is live: every push to `main` deploys `https://3oa221.github.io/index-tff/`. Branches: `archive` (the old plain-HTML site, v0.37), `v0.5` (final v0.5, at 88ba4c2, frozen in Stage 1), `fixes-v0.5-2` and `images-v0.5-2` (v0.5 follow-ups, merged). Do not delete or touch `archive`, `v0.5`, `fixes-v0.5-2` or `images-v0.5-2`.
- v0.6 is developed on `main` (user decision, 12 Dec 2026). Each stage is pushed to `main` after its checks pass, so the live site shows v0.6 as it grows. Every stage must leave the site building and loading (no broken pages), because each push is published.
- CI (`ci.yml`) runs on pushes to `main` and on pull requests; the deploy (`deploy.yml`) on pushes to `main`. Keep both. A larger risky change inside a stage may go through a short-lived branch and pull request, merged once CI is green.
- `SITE` and `BASE` stay exported from `astro.config.mjs` only (`SITE = 'https://3oa221.github.io'`, `BASE = '/index-tff'`, `trailingSlash: 'always'`). Every internal link and asset path goes through `withBase()` / `localePath()` in `src/lib/paths.ts`. A custom domain may come later.
- Commit protocol: one commit per stage (more if large), message `Stage N: title` with the change notes as body. Push to `main` after the stage's checks pass. Never force-push, never commit secrets, never rewrite history.
- Show the user what you built: at the end of every visual stage, screenshots in Czech and English at 1440 × 900 and at 760 px wide, and say plainly what was and was not checked.

## 6. Decisions already made (do not ask again)

1. Stack, hosting and base path as in sections 3 and 4.
2. Languages: Czech at the root, English under `/en/` (Astro i18n, `prefixDefaultLocale: false`), `hreflang` alternates, the CZ/EN switch goes to the same view in the other language (same hash, same work). The saved choice (`localStorage` `tff-lang`) only redirects the Czech root page to `/en/`. Changing language is a page navigation, so the music must not stop: use Astro's `<ClientRouter />` with `transition:persist` on the player (or keep the player state across the navigation another way that keeps audio playing). Test it.
3. Views live in the URL hash, English names only: `#cube`, `#room` (the view called "Místnost" / "Room"), `#index`, `#books`, `#secret` (the hidden "tff" room) and `#work-NN` for an open work. No Czech aliases. An unknown or empty hash gives a random landing. The view state is written with `history.replaceState`.
4. Every work also gets a pre-rendered page `/work/NN/` (and `/en/work/NN/`) that shows the same work page without the animated shell, for direct links, search engines and visitors without JavaScript. In the app, opening a work stays in place (`#work-NN`); the work page has a `rel="canonical"` to `/work/NN/`. Links to works in the index are real links to `/work/NN/` that the script intercepts.
5. Filters are not stored in the URL.
6. Version label `v0.6-dev` in the footer plus the build identifier (`BUILD_ID`). One constant in `src/config/site.ts`.
7. Images, books, events and music live in top-level content folders (section 7), not in `public/`.
8. The site is static: no server, no database. "Scripts" means the browser modules (cube, drag, animation, filters, player) and the build or maintenance scripts in `scripts/`.

## 7. Content layout and data

### 7.1 Folders

```
portfolio/
  01/                     one folder per work; the folder name is the work id
    work.yaml             facts about the work (7.2)
    description.txt       the author's original text (.txt or .md)
    description.en.txt    the English draft (optional; shown as a draft)
    *.webp / *.jpg / *.png  images; order and alt texts come from work.yaml
    preview.webp          optional animated preview (hover, strips, video poster)
books/
  kapital-je-mrtvy/       one folder per book: book.yaml + cover image
events/
  2026-12-09-holomek/     one folder per event: event.yaml + A3 poster image
music/
  playlist.yaml           the track list (7.5)
  *.mp3                   audio files, when they exist
incoming/                 drop folder for new works (Stage 6), empty in the repo except a README line
```

- Move the existing data in Stage 2 with a script (not by hand): `src/content/projects/NN.json` → `portfolio/NN/work.yaml` + `description.txt` + `description.en.txt`; images `public/img/NN/*` → `portfolio/NN/` with `git mv` so history is kept. Facets (`src/content/facets.json`) → `portfolio/mediums.yaml`. Books, events and tracks come from `js/books.js`, `js/events.js` and `js/tracks.js` of the prototype, converted by the same script (copy the book covers and the event poster from the prototype zip).
- Load everything through Astro content collections with the glob/file loaders pointing at these folders, and use Astro's image handling (`image()` in the schema, `<Image>` / `getImage()`) to produce the web sizes and thumbnails at build time. The existing files are already WebP and web-sized, so the output must not be larger than today's 19 MB.
- Animated WebP: checked in Stage 1, see Project notes.
- Audio files are referenced as asset URLs (e.g. `import.meta.glob('/music/*.mp3', { query: '?url', import: 'default', eager: true })`), not processed.

### 7.2 `work.yaml`

Same facts as the v0.5 schema (`src/content.config.ts`), with these changes:

- No `id` field (the folder name is the id). Ids are digit strings of any length (`01`, `20`, `105`); the fixed count of 19 and the two-digit rule are removed everywhere (schema, `validate-data.ts`, `check-links.ts`).
- `title {cs, en}` (identical: never translated), `authors`, `collaborators`, `credits` ({name, role {cs, en} | null}), `year`, `study` (1–4), `mediums` (ids from `portfolio/mediums.yaml`), `format {cs, en}`, `duration` (string or null), `descriptionLang` (`cs` or `sk`), `socials` [{label, url}], `links` [{label {cs, en}, url}].
- `images`: list of `{ file, alt {cs, en} }` in display order; `cover: <file>` (default: the first image); `preview: <file>` optional; `hasVideo` (boolean); `videos`: list of YouTube IDs.
- `consent: true` is required; the build fails without it.
- Description text comes from `description.txt` / `.md` (original) and `description.en.txt` (English draft). Paragraphs split on blank lines; single line breaks kept; text otherwise untouched.

### 7.3 `book.yaml`

`title {cs, en}`, `authors`, `year`, `price` (number, CZK) or `soldOut: true`, `isbn`, `pages`, `description {cs, en}` (English is a machine draft), `credits` [{role {cs, en}, name (string or {cs, en})}], `artmap` (URL of the book's page on knihy.artmap.cz), `cover: <file>`, `edge` (spine colour; it is the cover colour). The atelier e-mail for the "E-mail" button comes from the site config, not from each book. Sold-out books show no purchase links. Books are shown newest year first (left on the table). Table positions are computed, not stored.

### 7.4 `event.yaml`

`date {cs, en}`, `strip {cs, en}` (the short line in the bar), `title {cs, en}`, `who {cs, en}` or null, `rows` [{label {cs, en}, lines {cs: [], en: []}}], `poster: <file>` (A3 portrait) or none. English texts are drafts.

### 7.5 `playlist.yaml`

List of tracks: `title` and `artist` (string or {cs, en}), `file` (audio file in `music/`, or null while missing), `spotify` or `soundcloud` (one link; it decides the icon), `duration` in seconds (read from the file when there is one), `consent: true`. The current five tracks are placeholders: no music has been chosen yet. Keep them as placeholders (no file) until the user supplies tracks.

### 7.6 Validation (`scripts/validate-data.ts`, part of `npm run build`)

Fail the build with a plain message naming the folder and field when: a required field is missing; `consent` is not true; a referenced file (image, cover, preview, poster, audio) is missing; a medium id is unknown; two works share an id; a description file is missing or empty; a YouTube ID is malformed. Warn (not fail) when an image is larger than 3 MB or an alt text is missing in one language.

## 11. Stages

At the end of each stage: run its checks and show the output, commit and push to `main`, write change notes, update "Project notes" above, stop and wait for the user.

**Stage 1: freeze v0.5 and ground.** Done. Move the branch `v0.5` to the current `main`. Rewrite `CLAUDE.md`. Set `SITE_VERSION` to `v0.6-dev`. Create the empty content folders. Run the animated WebP check and report the result. The v0.5 interface stays in place and working in this stage.
Checks: `v0.5` points at the old `main` commit; `npm ci`, `npm run check`, `npm run build` pass; CI and the deploy are green; the live site loads; the animated WebP result shown.

**Stage 2: content.** Done. Migration script (7.1), the five collections with schemas, removal of the v0.5 interface code that v0.6 replaces (components, styles, browser scripts; keep `src/lib/`, `src/i18n/`, `src/config/`, the layout as a starting point, and `scripts/`), `validate-data.ts` (7.6) and `check-links.ts` without fixed counts, the images through Astro's image pipeline, `/work/NN/` and `/en/work/NN/` pages (plain work page, real content), the not-found page, and until Stage 3 a plain root page listing all works with links, so the live site is never empty or broken.
Checks: migration is repeatable (running it twice changes nothing); validation fails on a deliberately broken copy (missing image, missing consent, unknown medium) and the messages are shown; all work pages exist; link check clean; total image output size compared with today's 19 MB.

**Stage 3: shell and cube.** Page frame (8.1), random landing (8.2), hash routing (6.3), the cube with dock, burst and pop-up (8.3 without strips), the words and filters (8.6), language switch with the player persisting (placeholder player is fine here), background fade.
Checks: every item of 8.1, 8.2, 8.3 (1–4), 8.6 in a browser, both languages; the landing weights over 1,000 simulated draws (show the counts); keyboard-only run; reduced motion; screenshots. Write a short report: what works, what was not checked, which remaining stages a smaller model can do with a checklist.

**Stage 4: strips, room, index.** 8.3 (5), 8.4, 8.5.
Checks: the strip arrangement rule over 150 builds with all works and with a filter (0 violations of the two main rules; show the counts); index order with Czech collation; pop-up sizes for 16:9, 4:3, 4:5 and 9:16 covers; screenshots.

**Stage 5: work, lightbox, books, secret room, player.** 8.7, 8.8, 8.9, 8.10.
Checks: works with 1, 4, 5 and 17 images, a video ID, a video-only work, a Slovak text; book card for an available and a sold-out book; "tff" typing, `#secret`, opening and closing a work from the room; the music keeps its position across a language switch (with a short test audio file, not committed); Esc order; screenshots.

**Stage 6: adding works and the playlist.** `npm run add-work -- <folder>`: takes a folder with images and a description file (.txt, .md, .docx, or .pdf with a real text layer) plus `work.yaml`, converts the description to `description.txt` (never altering the author's wording; the converted text is shown for review), checks the images, gives the next free id and writes `portfolio/<id>/`. A GitHub Action that runs it when a folder is pushed to `incoming/` on a branch and opens a pull request with the result (nothing goes live without a review and merge). A GitHub issue form "Add a work" with the same fields as `work.yaml`. `portfolio/_template/work.yaml` with comments. The same pattern for a track (`music/`) and a book (`books/`).
Checks: add a test work from a folder with a .docx description end to end on a test branch (then delete the branch); a folder without consent or with a missing image fails with a clear message; a scanned PDF is refused.

**Stage 7: README.** Replace `README.md` with the supplied version, corrected only where the build differs (paths, commands, field names), show the diff to the user before committing.
Checks: every command in the README runs as written; every path exists.

**Stage 8: quality.** Accessibility pass with an automated checker (axe via Playwright), Playwright tests run in CI for: each view loads from its hash, "tff" opens the secret room, a work opens and closes, language switch keeps the hash, the strip rule; performance check (image weight, script size); no console errors; `vp check` clean; narrow-window pass at 1000 / 760 / 560 px.

**Stage 9: release.** Only after the user says v0.6 is done: set `SITE_VERSION` to `v0.6`, push to `main`, then create the branch `v0.6` from that commit (the frozen v0.6, like `v0.5`). Confirm the live site at `https://3oa221.github.io/index-tff/` loads with the right base path, the hashes work and the version label is right.

**Stage 10: later.** Open items (scale information per work, phone layout, real music and links, reviewed English texts, event 2's place) only when the user asks.
