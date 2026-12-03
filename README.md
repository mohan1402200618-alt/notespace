# Notespace

A browser based notes app for writing, organizing, and sharing notes. It can be installed on supported devices and keeps working offline after its first load. Notes are saved on the current device. Share a note by exporting a `.note.json` file; another person can import it into their copy of the app.

## Features

- Create, edit, search, and delete notes
- Autosave drafts, undo the last saved edit, and restore earlier versions
- Organize notes in folders, pin important notes, filter by tags, and sort
- Switch between light and dark themes
- Export notes as text or print them to PDF
- Optionally encrypt notes on this device with a passphrase
- Export and import note files to share them
- Install the web app on supported devices
- Keep using the app offline after the first load

## Open the web app

The intended website address is:

**https://mohan1402200618-alt.github.io/notespace/**

To make it live the first time, open **Settings → Pages** in this repository, set **Source** to **GitHub Actions**, then run **Deploy Notespace to GitHub Pages** from the Actions tab. New changes deploy automatically after that.

To run it locally, install [Node.js](https://nodejs.org/), open a terminal in this folder, and run:

```sh
npm start
```

Then open `http://localhost:4173` in your browser. No package installation is needed for the web app.

## Optional desktop version

The Electron desktop wrapper is still included. Run `npm install` once, then `npm run start:desktop`. On Windows, you can also double-click **Start Note Sharing System.bat**.

## Notes and sharing

Notes are stored in your browser on this device and are not sent to this website. Browser and desktop app data are separate, so existing desktop notes need to be exported and imported into the web app. When you enable the passphrase lock, note and folder data is encrypted in local storage. Keep the passphrase safe: it cannot be recovered. Without a passphrase lock, notes are stored as regular local app data.

Notes are not synced between computers. Sharing currently happens through exported files. Live links, cloud sync, and simultaneous collaboration need an online service and account configuration.

