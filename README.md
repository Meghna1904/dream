# Between Worlds

Between Worlds is a local-first dream journal. The clothbound cover opens into a paper reader, and the archive offers a searchable index and calendar. Recurring themes are available as a constellation or as a list with links to the source entries.

## Reading and writing

Open the cover to see the title page and table of contents. Drag a paper corner to turn the page, use Previous and Next, or select an entry from the index. The browser shows two pages when there is room and a single page on narrower screens. Plain view uses ordinary page navigation and is selected automatically when the device requests reduced motion.

Write directly in **The dream**, or expand **Optional fields and headings** to add a label, time of day, scenes, observations, analysis, or a reflection. The reader flows long text across pages at the current book size, skips blank sections, and renders Markdown headings, emphasis, and simple lists. Attached images sit beneath the entry when there is room and move to a photo page when there is less space.

## Run it

```sh
npm ci
npm run dev
```

Open [Between Worlds](http://localhost:3000). For the production build, use `npm run build` followed by `npm start`.

Microphone recording requires HTTPS or localhost. For iPhone testing, open an HTTPS deployment in Safari. The production build includes a web app manifest and an offline shell. On Safari, use Share and Add to Home Screen to open it in standalone mode.

## Storage

To enable Neon storage, run [the journal migration](db/001_journal.sql) on the database branch and set a server-only `DATABASE_URL` from Neon's pooled connection details. For local development, put it in `.env.local`. On Vercel, set it in the project's environment settings before deploying. With no connection configured, the app uses browser storage.

The online journal uses an HTTP-only browser cookie to isolate entries and images. Keep the same browser profile and site address to find your notebook. Clearing that cookie or using a different browser opens a separate notebook. There is no account-based recovery or cross-device synchronisation. Voice recordings, preferences and drafts stay on the device. Previously saved local dreams remain visible and move online when you edit and save them.

Each entry can hold up to three images. Choose image files, paste a copied image into the editor, or use **Paste image** when your browser allows clipboard access. The editor stores image drafts in IndexedDB and resizes still photos to fit the 1 MB per-image upload limit. GIFs must already fit that limit.
