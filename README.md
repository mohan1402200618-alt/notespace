# Note Sharing System

A simple desktop application for writing, organizing, and sharing notes. Notes are saved on the current device. Share a note by exporting a `.note.json` file; another person can import that file into their copy of the app.

## Features

- Create, edit, search, and delete notes
- Autosave drafts, undo the last saved edit, and restore earlier versions
- Organize notes in folders, pin important notes, filter by tags, and sort
- Switch between light and dark themes
- Export notes as text or print them to PDF
- Optionally encrypt notes on this device with a passphrase
- Export notes to share them as files
- Import note files shared by another person
- Save notes locally in the app

## Run on Windows

1. Install [Node.js](https://nodejs.org/) if it is not already installed. The installer includes npm.
2. Open a terminal in this project folder.
3. Run `npm install` once to download Electron.
4. Run `npm start` to open the desktop app.

## Sharing a note

Select **Share** on a note. The app downloads a `.note.json` file that you can send to someone. They can select the download/import button in their app and choose that file. The imported note appears under **Shared with me**.

Notes are stored locally on this device. When you enable the passphrase lock, note and folder data is encrypted in local storage. Keep the passphrase safe: it cannot be recovered. Without a passphrase lock, notes are stored as regular local app data.

Notes are not synced between computers. Sharing currently happens through exported files. Live links, cloud sync, and simultaneous collaboration need an online service and account configuration.

