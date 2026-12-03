# Notespace

[![Deploy to GitHub Pages](https://github.com/mohan1402200618-alt/notespace/actions/workflows/deploy.yml/badge.svg)](https://github.com/mohan1402200618-alt/notespace/actions/workflows/deploy.yml)

A personal notes workspace that works on phones and computers, saves notes locally, works offline, and can sync signed-in accounts through Supabase.

**Live app:** [mohan1402200618-alt.github.io/notespace](https://mohan1402200618-alt.github.io/notespace/)

## Features

- Create, edit, search, organize, pin, and filter notes
- Autosave, undo, and restore earlier versions
- Light and dark themes, phone-friendly layout, keyboard focus, and screen reader labels
- Export or import note files; print notes to PDF
- Installable progressive web app with an offline app shell
- Optional passphrase encryption for notes stored on this device
- Optional account sign-in and cloud sync across devices
- Create revocable, view-only links for individual notes

## Try it locally

Install [Node.js](https://nodejs.org/), open a terminal in this folder, and run:

```sh
npm start
```

Then visit `http://localhost:4173`. The app has no package dependencies.

## Enable accounts, sync, and sharing

GitHub Pages hosts the app files. Supabase provides sign-in and the protected database. The app works locally without Supabase; cloud features appear after a project is connected.

1. Create a Supabase project.
2. In its **SQL Editor**, run [`supabase/schema.sql`](supabase/schema.sql). The tables use row-level security so users can access only their own notes and folders.
3. In Supabase **Authentication → URL Configuration**, set the site URL and allowed redirect URL to `https://mohan1402200618-alt.github.io/notespace/`.
4. In **Project Settings → API Keys** (or the project **Connect** dialog), copy the project URL and the public **publishable** key into `cloud-config.js`. The older **anon** key also works.
5. Commit the configured file to this public repository. Then open the app, create an account, and sign in.

The URL and anon/publishable key are intended for browser apps. **Never put a `service_role` or secret key in `cloud-config.js` or this repository.** Database access relies on the included row-level security policies.

Share links are view-only. Anyone who has a link can read that note, and its owner can turn off the link with **Unshare**. Cloud sync is automatic after sign-in, after edits, when the app opens, and when the device reconnects. If two devices edit the same note while offline, the most recently saved version wins.

## Privacy and storage

Without an account, notes stay in this browser and do not sync. When cloud sync is enabled, signed-in notes are stored in the connected Supabase project. The optional passphrase lock encrypts local device storage; while it is enabled, cloud sync is paused to avoid uploading unlocked note text. Export a backup before moving devices or clearing browser data.

## Project structure

- `index.html`, `styles.css`, and `renderer.js` — app interface and note behavior
- `cloud.js` and `cloud-config.js` — optional account and sync connection
- `supabase/schema.sql` — database tables, access rules, and view-only share function
- `manifest.webmanifest`, `sw.js`, and `icon.svg` — install and offline support
- `.github/workflows/deploy.yml` — automatic publishing to GitHub Pages

## Feedback

Suggestions and bug reports are welcome in [GitHub Issues](https://github.com/mohan1402200618-alt/notespace/issues).

