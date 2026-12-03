const STORAGE_KEY = 'note-sharing-system-v1';
const FOLDERS_KEY = 'note-sharing-system-folders-v1';
const LOCK_KEY = 'note-sharing-system-lock-v1';
const ENCRYPTED_KEY = 'note-sharing-system-encrypted-v1';
let lockRecord = loadLockRecord();
let passwordKey = null;
let notes = lockRecord ? [] : loadNotes();
let folders = lockRecord ? [] : loadFolders();
let editingId = null;
let currentView = 'all';
let activeFolder = '';
let undoSnapshot = null;
let editorBaseline = null;
let autosaveTimer = null;

const $ = (id) => document.getElementById(id);
const els = {
  grid: $('notes-grid'), empty: $('empty-state'), editor: $('editor'), search: $('search'),
  title: $('note-title'), body: $('note-body'), tags: $('note-tags'), count: $('note-count'),
  resultCount: $('result-count'), pageTitle: $('page-title'), subtitle: $('page-subtitle'),
  viewTitle: $('view-title'), listTitle: $('list-title'), folder: $('note-folder'),
  sort: $('sort-notes'), tagFilter: $('tag-filter'),
};

function loadNotes() {
  try {
    const saved = JSON.parse(localStorage.getItem(STORAGE_KEY) || '[]');
    return Array.isArray(saved) ? saved.filter((note) => note && typeof note.id === 'string') : [];
  } catch { return []; }
}
function loadFolders() {
  try { const saved = JSON.parse(localStorage.getItem(FOLDERS_KEY) || '[]'); return Array.isArray(saved) ? saved.filter((item) => typeof item === 'string') : []; }
  catch { return []; }
}
function loadLockRecord() { try { return JSON.parse(localStorage.getItem(LOCK_KEY) || 'null'); } catch { return null; } }
function toBase64(bytes) {
  const data = new Uint8Array(bytes); let binary = '';
  for (let offset = 0; offset < data.length; offset += 0x8000) binary += String.fromCharCode(...data.subarray(offset, offset + 0x8000));
  return btoa(binary);
}
function fromBase64(value) { return Uint8Array.from(atob(value), (char) => char.charCodeAt(0)); }
async function derivePasswordKey(password, salt) {
  const material = await crypto.subtle.importKey('raw', new TextEncoder().encode(password), 'PBKDF2', false, ['deriveKey']);
  return crypto.subtle.deriveKey({ name: 'PBKDF2', salt, iterations: 310000, hash: 'SHA-256' }, material, { name: 'AES-GCM', length: 256 }, false, ['encrypt', 'decrypt']);
}
async function encryptPayload(key, payload) {
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const data = await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, key, new TextEncoder().encode(JSON.stringify(payload)));
  return { iv: toBase64(iv), data: toBase64(data) };
}
async function persist() {
  if (!passwordKey) { localStorage.setItem(STORAGE_KEY, JSON.stringify(notes)); return; }
  localStorage.setItem(ENCRYPTED_KEY, JSON.stringify(await encryptPayload(passwordKey, { notes, folders })));
}
async function persistFolders() {
  if (passwordKey) localStorage.setItem(ENCRYPTED_KEY, JSON.stringify(await encryptPayload(passwordKey, { notes, folders })));
  else localStorage.setItem(FOLDERS_KEY, JSON.stringify(folders));
}
function escapeHtml(value) {
  return String(value ?? '').replace(/[&<>"']/g, (char) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[char]);
}
function formatDate(value) {
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? 'Recently' : new Intl.DateTimeFormat(undefined, { month: 'short', day: 'numeric' }).format(date);
}
function visibleNotes() {
  const query = els.search.value.trim().toLowerCase();
  const tag = els.tagFilter.value;
  return notes.filter((note) => {
    const inView = currentView === 'all' || Boolean(note.imported);
    const inFolder = !activeFolder || note.folder === activeFolder;
    const text = `${note.title} ${note.body} ${(note.tags || []).join(' ')}`.toLowerCase();
    return inView && inFolder && (!tag || (note.tags || []).includes(tag)) && text.includes(query);
  }).sort((a, b) => {
    if (a.pinned !== b.pinned) return a.pinned ? -1 : 1;
    if (els.sort.value === 'title') return String(a.title).localeCompare(String(b.title));
    const aDate = new Date(els.sort.value === 'created' ? a.createdAt : a.updatedAt);
    const bDate = new Date(els.sort.value === 'created' ? b.createdAt : b.updatedAt);
    return bDate - aDate;
  });
}
function renderFolders() {
  const folderList = $('folder-list');
  folderList.innerHTML = `<button class="folder-item ${activeFolder ? '' : 'active'}" data-folder="">▧ <span>All folders</span></button>` + folders.map((folder) => {
    const count = notes.filter((note) => note.folder === folder).length;
    return `<button class="folder-item ${activeFolder === folder ? 'active' : ''}" data-folder="${escapeHtml(folder)}">▧ <span>${escapeHtml(folder)}</span><span class="folder-count">${count}</span></button>`;
  }).join('');
  els.folder.innerHTML = '<option value="">No folder</option>' + folders.map((folder) => `<option value="${escapeHtml(folder)}">${escapeHtml(folder)}</option>`).join('');
}
function renderTags() {
  const selected = els.tagFilter.value;
  const tags = [...new Set(notes.flatMap((note) => Array.isArray(note.tags) ? note.tags : []))].sort((a, b) => a.localeCompare(b));
  els.tagFilter.innerHTML = '<option value="">All tags</option>' + tags.map((tag) => `<option value="${escapeHtml(tag)}">${escapeHtml(tag)}</option>`).join('');
  els.tagFilter.value = tags.includes(selected) ? selected : '';
}
function render() {
  renderFolders(); renderTags();
  const visible = visibleNotes();
  els.count.textContent = notes.length;
  els.resultCount.textContent = `${visible.length} ${visible.length === 1 ? 'note' : 'notes'}`;
  els.grid.innerHTML = visible.map((note) => `
    <article class="note-card ${note.pinned ? 'is-pinned' : ''}" data-open="${escapeHtml(note.id)}" tabindex="0">
      <h3>${note.pinned ? '<span class="pin-mark">★ </span>' : ''}${escapeHtml(note.title || 'Untitled note')}</h3>
      <div class="note-preview">${escapeHtml(note.body || 'No content yet.')}</div>
      <div class="note-meta"><div class="tags">${(note.tags || []).slice(0, 3).map((tag) => `<span class="tag">${escapeHtml(tag)}</span>`).join('')}${note.imported ? '<span class="shared-label">Imported</span>' : ''}</div><span class="note-date">${formatDate(note.updatedAt)}</span></div>
      <div class="note-actions"><div class="note-toolbar"><button data-pin="${escapeHtml(note.id)}">${note.pinned ? 'Unpin' : 'Pin'}</button><button data-history="${escapeHtml(note.id)}">History</button><button data-export="${escapeHtml(note.id)}">Export</button></div><button class="small-button" data-share="${escapeHtml(note.id)}">Share</button><button class="small-button" data-edit="${escapeHtml(note.id)}">Edit</button><button class="delete-button" data-delete="${escapeHtml(note.id)}">Delete</button></div>
    </article>`).join('');
  const noNotes = visible.length === 0;
  els.empty.hidden = !noNotes; els.grid.hidden = noNotes;
  $('empty-title').textContent = currentView === 'shared' ? 'No shared notes yet' : (els.search.value || activeFolder || els.tagFilter.value ? 'No matching notes' : 'Your space is ready');
  $('empty-message').textContent = currentView === 'shared' ? 'Notes you import from others will appear here.' : 'Create your first note, or import a note someone shared with you.';
  $('empty-create').hidden = currentView === 'shared';
  $('all-notes').classList.toggle('active', currentView === 'all');
  $('shared-notes').classList.toggle('active', currentView === 'shared');
  els.pageTitle.textContent = currentView === 'shared' ? 'Shared with me' : (activeFolder || 'All notes');
  els.viewTitle.textContent = currentView === 'shared' ? 'Shared with me' : (activeFolder || 'All notes');
  els.subtitle.textContent = currentView === 'shared' ? 'Notes you have imported from others.' : 'A calm place for all your ideas.';
  els.listTitle.textContent = currentView === 'shared' ? 'Imported notes' : 'Recent notes';
}
function openEditor(note) {
  clearTimeout(autosaveTimer);
  editingId = note?.id || null;
  undoSnapshot = null;
  els.title.value = note?.title || ''; els.body.value = note?.body || '';
  els.tags.value = (note?.tags || []).join(', '); els.folder.value = note?.folder || activeFolder || '';
  editorBaseline = { title: els.title.value, body: els.body.value, tags: els.tags.value, folder: els.folder.value };
  $('save-status').textContent = note ? 'Saved on this device' : 'Draft';
  $('undo-edit').disabled = true; $('history-panel').hidden = true;
  els.editor.hidden = false; els.title.focus(); els.editor.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
}
function closeEditor() {
  clearTimeout(autosaveTimer); editingId = null; els.editor.hidden = true;
  els.title.value = ''; els.body.value = ''; els.tags.value = ''; els.folder.value = '';
}
function readEditor() {
  const existing = notes.find((note) => note.id === editingId);
  const now = new Date().toISOString();
  return {
    id: editingId || crypto.randomUUID(),
    title: els.title.value.trim() || 'Untitled note', body: els.body.value.trim(),
    tags: els.tags.value.split(',').map((tag) => tag.trim()).filter(Boolean).slice(0, 10),
    folder: els.folder.value, pinned: existing?.pinned || false,
    createdAt: existing?.createdAt || now, updatedAt: now,
    shared: existing?.shared || false, imported: existing?.imported || false,
    history: existing?.history || []
  };
}
function addHistory(note) {
  const prior = notes.find((item) => item.id === note.id);
  if (!prior) return note;
  const snapshot = { title: prior.title, body: prior.body, tags: prior.tags || [], folder: prior.folder || '', savedAt: prior.updatedAt };
  const history = [snapshot, ...(prior.history || [])].slice(0, 20);
  return { ...note, history };
}
async function saveCurrent({ close = true, autosave = false } = {}) {
  const title = els.title.value.trim(); const body = els.body.value.trim();
  if (!title && !body) {
    if (!autosave) { els.title.focus(); els.title.placeholder = 'Add a title or some note text first'; }
    return;
  }
  const old = notes.find((note) => note.id === editingId);
  let note = readEditor();
  if (old && (old.title !== note.title || old.body !== note.body || JSON.stringify(old.tags) !== JSON.stringify(note.tags) || old.folder !== note.folder)) note = addHistory(note);
  editingId = note.id;
  notes = [note, ...notes.filter((item) => item.id !== note.id)];
  try { await persist(); } catch { $('save-status').textContent = 'Could not save. Check device storage.'; return; }
  if (!autosave) { closeEditor(); render(); }
  else { $('save-status').textContent = `Saved ${new Date().toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' })}`; editorBaseline = { title: els.title.value, body: els.body.value, tags: els.tags.value, folder: els.folder.value }; $('undo-edit').disabled = !undoSnapshot; render(); }
}
function scheduleAutosave() {
  $('save-status').textContent = 'Saving…';
  clearTimeout(autosaveTimer);
  autosaveTimer = setTimeout(() => { void saveCurrent({ close: false, autosave: true }); }, 700);
}
function restoreHistory(note, index) {
  const snapshot = (note.history || [])[index]; if (!snapshot) return;
  note = { ...note, title: snapshot.title, body: snapshot.body, tags: snapshot.tags, folder: snapshot.folder, updatedAt: new Date().toISOString() };
  notes = notes.map((item) => item.id === note.id ? note : item); void persist();
  if (editingId === note.id) { openEditor(note); }
  render();
}
function showHistory(note) {
  const history = note.history || [];
  const panel = $('history-panel');
  if (!history.length) { panel.innerHTML = '<div class="history-entry">No earlier versions yet.</div>'; }
  else panel.innerHTML = history.map((entry, index) => `<div class="history-entry"><span>${formatDate(entry.savedAt)} · ${escapeHtml(entry.title || 'Untitled note')}</span><button data-restore="${index}">Restore</button></div>`).join('');
  panel.hidden = false;
  panel.querySelectorAll('[data-restore]').forEach((button) => button.addEventListener('click', () => restoreHistory(note, Number(button.dataset.restore))));
}
function undoEdit() {
  if (!undoSnapshot) return;
  const prior = undoSnapshot;
  els.title.value = prior.title; els.body.value = prior.body; els.tags.value = prior.tags;
  els.folder.value = prior.folder; undoSnapshot = null; $('undo-edit').disabled = true; scheduleAutosave();
}
function noteText(note) { return `${note.title || 'Untitled note'}\n${'='.repeat((note.title || 'Untitled note').length)}\n\n${note.body || ''}\n\nTags: ${(note.tags || []).join(', ')}\nFolder: ${note.folder || 'None'}\n`; }
function exportText(note) {
  const blob = new Blob([noteText(note)], { type: 'text/plain;charset=utf-8' });
  const link = document.createElement('a'); link.href = URL.createObjectURL(blob);
  link.download = `${(note.title || 'note').replace(/[\\/:*?"<>|]/g, '-').slice(0, 60)}.txt`; link.click();
  setTimeout(() => URL.revokeObjectURL(link.href), 1000);
}
function downloadNote(note) {
  const payload = { format: 'note-sharing-system', version: 1, note: { title: note.title, body: note.body, tags: note.tags } };
  const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' });
  const link = document.createElement('a'); link.href = URL.createObjectURL(blob);
  link.download = `${(note.title || 'shared-note').replace(/[\\/:*?"<>|]/g, '-').slice(0, 60)}.note.json`; link.click();
  setTimeout(() => URL.revokeObjectURL(link.href), 1000);
}
async function importNote(file) {
  try {
    const payload = JSON.parse(await file.text());
    const imported = payload?.format === 'note-sharing-system' ? payload.note : payload;
    if (!imported || typeof imported !== 'object' || typeof imported.title !== 'string' || typeof imported.body !== 'string') throw new Error('This file does not contain a supported note.');
    const now = new Date().toISOString();
    notes.unshift({ id: crypto.randomUUID(), title: imported.title.slice(0, 120), body: imported.body, tags: Array.isArray(imported.tags) ? imported.tags.filter((tag) => typeof tag === 'string').slice(0, 10) : [], createdAt: now, updatedAt: now, imported: true, pinned: false, history: [] });
    await persist(); currentView = 'shared'; activeFolder = ''; render();
  } catch (error) { window.alert(error.message || 'Could not import this note file.'); }
}
function setTheme(dark) { document.body.classList.toggle('dark', dark); localStorage.setItem('note-sharing-theme', dark ? 'dark' : 'light'); $('theme-toggle').textContent = dark ? '☀' : '☾'; }
function showLockedScreen(message = '') {
  $('app-shell').hidden = true; $('lock-screen').hidden = false; $('lock-message').textContent = message;
  $('unlock-passphrase').value = ''; $('unlock-passphrase').focus();
}
async function unlockNotes() {
  const password = $('unlock-passphrase').value;
  if (!password) { $('lock-message').textContent = 'Enter your passphrase.'; return; }
  try {
    const key = await derivePasswordKey(password, fromBase64(lockRecord.salt));
    const encrypted = JSON.parse(localStorage.getItem(ENCRYPTED_KEY) || 'null');
    if (!encrypted) throw new Error('No encrypted notes were found.');
    const clear = await crypto.subtle.decrypt({ name: 'AES-GCM', iv: fromBase64(encrypted.iv) }, key, fromBase64(encrypted.data));
    const payload = JSON.parse(new TextDecoder().decode(clear));
    notes = Array.isArray(payload.notes) ? payload.notes : [];
    folders = Array.isArray(payload.folders) ? payload.folders : [];
    passwordKey = key; $('app-shell').hidden = false; $('lock-screen').hidden = true;
    $('lock-toggle').title = 'Lock notes'; $('remove-lock').hidden = false; render();
  } catch { $('lock-message').textContent = 'That passphrase did not unlock these notes.'; }
}
async function enableLock() {
  const password = window.prompt('Create a passphrase (at least 8 characters). Keep it safe: it cannot be recovered.');
  if (password === null) return;
  if (password.length < 8) { window.alert('Use at least 8 characters.'); return; }
  const confirmation = window.prompt('Enter the passphrase again to confirm.');
  if (password !== confirmation) { window.alert('The passphrases did not match.'); return; }
  try {
    const salt = crypto.getRandomValues(new Uint8Array(16));
    const key = await derivePasswordKey(password, salt);
    const encrypted = await encryptPayload(key, { notes, folders });
    localStorage.setItem(ENCRYPTED_KEY, JSON.stringify(encrypted));
    localStorage.setItem(LOCK_KEY, JSON.stringify({ salt: toBase64(salt), version: 1 }));
    localStorage.removeItem(STORAGE_KEY); localStorage.removeItem(FOLDERS_KEY);
    passwordKey = key; lockRecord = loadLockRecord(); $('lock-toggle').title = 'Lock notes'; $('remove-lock').hidden = false;
    window.alert('Your notes are now encrypted on this device. If you forget the passphrase, they cannot be recovered.');
  } catch { window.alert('Could not enable the passphrase lock.'); }
}

$('new-note').addEventListener('click', () => openEditor());
$('create-note').addEventListener('click', () => openEditor());
$('empty-create').addEventListener('click', () => openEditor());
$('cancel-edit').addEventListener('click', async () => {
  clearTimeout(autosaveTimer);
  if (els.title.value.trim() || els.body.value.trim()) await saveCurrent({ close: false, autosave: true });
  closeEditor();
});
$('save-note').addEventListener('click', () => saveCurrent());
$('undo-edit').addEventListener('click', undoEdit);
$('note-history').addEventListener('click', () => { const note = notes.find((item) => item.id === editingId); if (note) showHistory(note); });
$('export-text').addEventListener('click', () => { const note = readEditor(); if (note) exportText(note); });
$('export-pdf').addEventListener('click', () => {
  const note = readEditor();
  if (!note) return;
  const printWindow = window.open('', '_blank', 'width=800,height=900');
  if (!printWindow) { window.alert('Allow the print window to open, then try again.'); return; }
  printWindow.document.write(`<!doctype html><html><head><meta charset="utf-8"><title>${escapeHtml(note.title)}</title><style>body{font:16px/1.65 Arial,sans-serif;max-width:760px;margin:48px auto;color:#202631}h1{font-size:28px}.tags{color:#667085;font-size:13px}pre{font:inherit;white-space:pre-wrap;overflow-wrap:anywhere}@media print{body{margin:0}}</style></head><body><h1>${escapeHtml(note.title)}</h1><p class="tags">${escapeHtml((note.tags || []).join(' · '))}</p><pre>${escapeHtml(note.body)}</pre><script>window.onload=()=>window.print()<\/script></body></html>`);
  printWindow.document.close();
});
['note-title', 'note-body', 'note-tags'].forEach((id) => $(id).addEventListener('input', () => {
  undoSnapshot = editorBaseline || { title: '', body: '', tags: '', folder: '' };
  $('undo-edit').disabled = false; scheduleAutosave();
}));
els.folder.addEventListener('change', () => { undoSnapshot = editorBaseline; $('undo-edit').disabled = !undoSnapshot; scheduleAutosave(); });
els.search.addEventListener('input', render); els.sort.addEventListener('change', render); els.tagFilter.addEventListener('change', render);
$('all-notes').addEventListener('click', () => { currentView = 'all'; activeFolder = ''; render(); });
$('shared-notes').addEventListener('click', () => { currentView = 'shared'; activeFolder = ''; render(); });
$('folder-list').addEventListener('click', (event) => { const button = event.target.closest('[data-folder]'); if (button) { currentView = 'all'; activeFolder = button.dataset.folder; render(); } });
$('add-folder').addEventListener('click', () => {
  const name = window.prompt('Name your folder'); if (!name) return;
  const folder = name.trim().slice(0, 40); if (!folder) return;
  if (folders.some((item) => item.toLowerCase() === folder.toLowerCase())) { window.alert('A folder with that name already exists.'); return; }
  folders.push(folder); void persistFolders(); activeFolder = folder; currentView = 'all'; render();
});
$('theme-toggle').addEventListener('click', () => setTheme(!document.body.classList.contains('dark')));
$('lock-toggle').addEventListener('click', async () => {
  if (!lockRecord) return enableLock();
  clearTimeout(autosaveTimer);
  if (editingId) await saveCurrent({ close: false, autosave: true });
  closeEditor(); notes = []; folders = []; passwordKey = null; showLockedScreen();
});
$('remove-lock').addEventListener('click', async () => {
  if (!passwordKey || !window.confirm('Remove the passphrase lock? Notes will be saved without encryption on this device.')) return;
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(notes));
    localStorage.setItem(FOLDERS_KEY, JSON.stringify(folders));
    localStorage.removeItem(LOCK_KEY); localStorage.removeItem(ENCRYPTED_KEY);
    lockRecord = null; passwordKey = null; $('remove-lock').hidden = true; $('lock-toggle').title = 'Protect notes with a passphrase';
  } catch { window.alert('Could not remove the passphrase lock.'); }
});
$('unlock-button').addEventListener('click', unlockNotes);
$('unlock-passphrase').addEventListener('keydown', (event) => { if (event.key === 'Enter') unlockNotes(); });
$('import-note').addEventListener('click', () => $('import-file').click());
$('import-file').addEventListener('change', (event) => { const file = event.target.files[0]; if (file) importNote(file); event.target.value = ''; });
els.grid.addEventListener('click', (event) => {
  const id = event.target.closest('[data-open]')?.dataset.open;
  const note = notes.find((item) => item.id === id);
  const share = event.target.closest('[data-share]'); const edit = event.target.closest('[data-edit]');
  const remove = event.target.closest('[data-delete]'); const pin = event.target.closest('[data-pin]');
  const history = event.target.closest('[data-history]'); const exp = event.target.closest('[data-export]');
  if (share) return downloadNote(notes.find((item) => item.id === share.dataset.share));
  if (edit) return openEditor(notes.find((item) => item.id === edit.dataset.edit));
  if (pin) { const item = notes.find((n) => n.id === pin.dataset.pin); if (item) item.pinned = !item.pinned; void persist(); render(); return; }
  if (history) { const item = notes.find((entry) => entry.id === history.dataset.history); if (item) { openEditor(item); showHistory(item); } return; }
  if (exp) return exportText(notes.find((item) => item.id === exp.dataset.export));
  if (remove) { const item = notes.find((n) => n.id === remove.dataset.delete); if (item && window.confirm(`Delete “${item.title}”?`)) { notes = notes.filter((n) => n.id !== item.id); void persist(); render(); } return; }
  if (note) openEditor(note);
});
els.grid.addEventListener('keydown', (event) => {
  if ((event.key === 'Enter' || event.key === ' ') && event.target.matches('.note-card')) { event.preventDefault(); openEditor(notes.find((note) => note.id === event.target.dataset.open)); }
});
setTheme(localStorage.getItem('note-sharing-theme') === 'dark');
if (lockRecord) showLockedScreen(); else render();

