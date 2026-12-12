# index-tff

The website of the graphic design atelier **Text Forma Funkce (TFF)**, Faculty of Fine Arts, University of Ostrava: an archive of student work in Czech and English, with the atelier's books, events and a playlist.

Live site: https://3oa221.github.io/index-tff/

The site is static. It is built from the files in this repository by GitHub every time `main` changes, and published on GitHub Pages. There is no server, database or login: to change the site, you change files here.

## What is where

| Folder or file | What it holds |
|---|---|
| `portfolio/` | The works. One folder per work, named by its number (`01`, `02`, …). |
| `portfolio/mediums.yaml` | The list of mediums (Czech and English names) used by the "forma" filter. |
| `portfolio/_template/` | An empty work to copy, with every field explained. |
| `books/` | The atelier's books. One folder per book. |
| `events/` | The events shown in the strip at the top. One folder per event. |
| `music/` | The playlist (`playlist.yaml`) and the audio files. |
| `incoming/` | A drop folder for new works, books and tracks (see "Adding a work"). |
| `src/` | The website's code. You do not need it for content changes. |
| `scripts/` | Checks and helpers run during the build. |

## A work folder

```
portfolio/07/
  work.yaml            facts: title, authors, year, study year, medium, format, links, image list
  description.txt      the author's text, in the original language, exactly as written
  description.en.txt   the English translation (shown on the site as a draft)
  01.webp, 02.jpg …    the images
  preview.webp         optional: a short animated preview
```

Rules that always apply:

- **Titles are never translated.** The author's original title appears in both languages.
- **The author's text is not edited.** Capital letters, line breaks and even typos stay as the author wrote them.
- **No invented captions.** Image descriptions (for screen readers) describe what is visible, nothing more.
- **Consent first.** A work is only published when `consent: true` is set in its `work.yaml`, meaning the author agreed.
- **Videos are not stored here.** The author uploads to YouTube; only the video ID goes into `work.yaml` (the part after `v=` in the link).

## Adding a work

### The easy way: a folder in `incoming/`

You need to be a collaborator on the repository (ask the atelier to add you).

1. On GitHub, open the repository, go into `incoming/`, choose **Add file → Upload files**.
2. Drag in one folder named after the author (for example `jana-novakova`, so it lands in `incoming/jana-novakova/`), holding:
   - the images (JPG, PNG or WebP; export HEIC photos from the phone as JPG first; each file under 25 MB),
   - the description as `.txt`, `.md` or `.docx` (a `.pdf` works only if its text can be selected; scans are refused),
   - optionally the English translation as `description.en.txt`,
   - a filled-in copy of `portfolio/_template/work.yaml`.
   Alternatively open an issue with the **Add a work** form and attach the files there.
3. Choose **Commit directly to the `main` branch** and **Commit changes**.
4. GitHub then prepares the work automatically (**Actions → Add content from incoming/**): it reads the description, checks the images, gives the work the next free number, builds the site and publishes it. The site updates in a few minutes.
5. The result is posted as a comment on your commit (GitHub notifies you), including the description text as it appears on the site. Read it; to correct anything, edit the files in the new `portfolio/<number>/` folder.
6. If something is wrong, nothing is published and the folder stays in `incoming/`. The comment says which file or field is the problem: fix it in `incoming/` and commit again.

Books and tracks can be added the same way: a folder with a filled-in copy of `books/_template/book.yaml` and the cover image, or of `music/_template/track.yaml` and the audio file.

### On your own computer

If you have Node 24 installed and the repository cloned:

```
npm ci
npm run add-work -- path/to/folder
npm run dev        # look at it on http://localhost:4321/index-tff/
```

Then commit the new `portfolio/<number>/` folder and push it to `main`. (`npm run add-book` and `npm run add-track` work the same way.)

## Changing or removing a work

- **Text or details:** edit `work.yaml` or the description file in its folder and commit the change to `main`.
- **Images:** add or remove files in the folder and update the `images` list in `work.yaml` (the order there is the order on the site; the first image is the cover unless `cover` says otherwise).
- **Removing a work:** delete its folder and commit. Its number is not reused, except the highest number: the next new work takes it again.

## Books

Each book is a folder in `books/` with `book.yaml` and a cover image. `book.yaml` holds the title, author, year, price (or `soldOut: true`), ISBN, number of pages, the description in Czech and English, the credits, and the link to the book's page on artmap.cz. Sold-out books show no buying options. Books are shown newest first.

## Events

Each event is a folder in `events/` with `event.yaml` and an A3 poster (portrait). `event.yaml` has the date, the short line shown in the strip, the title and the detail rows (place, topic and so on), in Czech and English. Delete the folder when the event should disappear.

## The playlist

1. Put the audio file into `music/` (MP3, about 128 kbps keeps the site small).
2. Add a line to `music/playlist.yaml`: title, artist, file name, and optionally one link to Spotify or SoundCloud (it decides which icon is shown).
3. Set `consent: true` only when the musician agreed.

Removing or reordering a track means editing `playlist.yaml`. Keep the number of tracks modest: every file adds to the size of the site (GitHub Pages allows about 1 GB in total).

## How a change goes live

1. Collaborators commit changes directly to `main`.
2. Every commit to `main` publishes the site automatically (**Actions → Deploy to GitHub Pages**), usually within a few minutes. The build checks the data first: if a check fails, the site is not updated and the previous version stays online.
3. GitHub also runs the checks (data, types, build, links, browser tests). A red cross next to a commit means something is wrong; click it for the details.

## When the build fails

The message names the folder and the field. The usual causes:

- a file listed in `work.yaml` is missing or its name differs (capital letters count),
- `consent: true` is missing,
- a medium is not in `portfolio/mediums.yaml`,
- the description file is empty,
- a YouTube ID is not 11 characters.

## Versions

Each finished version of the site is kept as a branch; `main` is always the current, live version.

| Branch | What it is |
|---|---|
| `main` | The current site (v0.6), published automatically |
| `v0.5` | The previous version (Astro, filterable grid) |
| `archive` | The first version (plain HTML) |

To look at an old version, switch to its branch on GitHub (the branch menu above the file list). Old branches are not published.

## For developers

Astro (static), TypeScript, UnoCSS, no UI framework. Node 24, npm.

```
npm ci              # install
npm run dev         # local preview
npm run check       # type check
npm run build       # validate data, build, check links
npm run lint        # format and lint (vp check)
npm run test        # browser tests (Playwright)
npm run add-work -- <folder>
npm run add-book -- <folder>
npm run add-track -- <folder>
```

Working rules for code sessions are in `CLAUDE.md`.

## Rights

No licence is attached; all rights are reserved. Every work, image and text belongs to its author. The fonts keep their own licence (SIL Open Font License).
