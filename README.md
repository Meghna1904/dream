# Between Worlds

Between Worlds is a local-first dream journal. The clothbound cover opens into a paper reader, and the archive offers a searchable index and calendar. Recurring themes are available as a constellation or as a list with links to the source entries.

## Run it

```sh
npm ci
npm run dev
```

Open [Between Worlds](http://localhost:3000). For the production build, use `npm run build` followed by `npm start`. No environment variables are required.

Microphone recording requires HTTPS or localhost. For iPhone testing, open an HTTPS deployment in Safari. The production build includes a web app manifest and an offline shell. On Safari, use Share and Add to Home Screen to open it in standalone mode.

Text, preferences and drafts are stored in the current browser. Voice recordings are stored locally in IndexedDB. Clearing site data removes this copy of the journal. The app does not currently offer accounts, cross-device synchronisation or automatic transcription.

The three sample entries appear while the journal is empty. They can be hidden in Settings. Personal entries replace them in the reader, archive and patterns view.
