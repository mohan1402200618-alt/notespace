# Notespace Web App

Notespace is a browser based app for writing, organizing, and sharing notes. It can be installed on supported devices and keeps working offline after its first load.

## Open the web app

**https://mohan1402200618-alt.github.io/notespace/**

GitHub Pages publishes updates automatically when changes are pushed to the `main` branch.

## Features

- Create, edit, search, and delete notes
- Autosave drafts, undo the last saved edit, and restore earlier versions
- Organize notes in folders, pin important notes, filter by tags, and sort
- Switch between light and dark themes
- Export notes as text or print them to PDF
- Optionally encrypt notes on this device with a passphrase
- Export and import note files to share them
- Install the web app on supported devices
- Keep using the app offline after its first load

## Run it on your computer

Install [Node.js](https://nodejs.org/), open a terminal in this folder, and run:

```sh
npm start
```

Then open `http://localhost:4173` in your browser. No extra packages need to be installed.

## Notes and sharing

Notes are saved in the browser on this device and are not sent to this website. Browser data is stored separately on each device. To move or share notes, export a `.note.json` file and import it on the other device.

When you enable the passphrase lock, note and folder data is encrypted in local storage. Keep the passphrase safe; it cannot be recovered. Without a passphrase lock, notes are stored as regular local app data.

Notes do not sync between computers. Sharing currently happens through exported files. Live links, cloud sync, and simultaneous collaboration need an online service and account configuration.
