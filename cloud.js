(() => {
  const config = window.NOTESPACE_CLOUD_CONFIG || {};
  const baseUrl = String(config.url || '').replace(/\/+$/, '');
  const anonKey = String(config.anonKey || '');
  const SESSION_KEY = 'notespace-cloud-session-v1';
  let session = readSession();
  let syncTimer = null;

  function configured() { return Boolean(baseUrl && anonKey); }
  function readSession() {
    try { return JSON.parse(localStorage.getItem(SESSION_KEY) || 'null'); }
    catch { return null; }
  }
  function saveSession(value) {
    session = value;
    if (value) localStorage.setItem(SESSION_KEY, JSON.stringify(value));
    else localStorage.removeItem(SESSION_KEY);
  }
  async function parseResponse(response) {
    const text = await response.text();
    let body = {};
    try { body = text ? JSON.parse(text) : {}; } catch { body = { message: text }; }
    if (!response.ok) throw new Error(body.msg || body.message || body.error_description || body.error || `Request failed (${response.status})`);
    return body;
  }
  async function authRequest(path, body) {
    if (!configured()) throw new Error('Online sync has not been connected yet.');
    const response = await fetch(`${baseUrl}/auth/v1/${path}`, {
      method: 'POST', headers: { apikey: anonKey, 'Content-Type': 'application/json' }, body: JSON.stringify(body)
    });
    return parseResponse(response);
  }
  async function refreshSession() {
    if (!session?.refresh_token) return null;
    try {
      const refreshed = await authRequest('token?grant_type=refresh_token', { refresh_token: session.refresh_token });
      saveSession({ ...refreshed, expires_at: Date.now() + Number(refreshed.expires_in || 3600) * 1000 });
      return session;
    } catch { saveSession(null); return null; }
  }
  async function getSession() {
    if (!session) return null;
    if (Number(session.expires_at || 0) < Date.now() + 60000) return refreshSession();
    return session;
  }
  async function authorizedFetch(path, options = {}, retry = true) {
    const active = await getSession();
    if (!active?.access_token) throw new Error('Sign in to use cloud sync.');
    const response = await fetch(`${baseUrl}${path}`, {
      ...options,
      headers: { apikey: anonKey, Authorization: `Bearer ${active.access_token}`, 'Content-Type': 'application/json', ...(options.headers || {}) }
    });
    if (response.status === 401 && retry && await refreshSession()) return authorizedFetch(path, options, false);
    return parseResponse(response);
  }
  async function signUp(email, password) {
    const result = await authRequest('signup', { email, password });
    if (result.access_token) saveSession({ ...result, expires_at: Date.now() + Number(result.expires_in || 3600) * 1000 });
    return result;
  }
  async function signIn(email, password) {
    const result = await authRequest('token?grant_type=password', { email, password });
    saveSession({ ...result, expires_at: Date.now() + Number(result.expires_in || 3600) * 1000 });
    return result;
  }
  async function signOut() {
    try { if (await getSession()) await authorizedFetch('/auth/v1/logout', { method: 'POST' }); }
    finally { saveSession(null); }
  }
  async function sync(vault) {
    const active = await getSession();
    if (!active?.user?.id) throw new Error('Sign in to sync your notes.');
    const owner = active.user.id;
    const remote = await authorizedFetch(`/rest/v1/notespace_notes?select=note_id,payload,updated_at,is_deleted&owner_id=eq.${encodeURIComponent(owner)}`);
    const merged = new Map((vault.notes || []).map((note) => [note.id, note]));
    const tombstones = { ...(vault.tombstones || {}) };
    for (const row of remote) {
      const local = merged.get(row.note_id);
      const localTime = Date.parse(local?.updatedAt || 0) || 0;
      const remoteTime = Date.parse(row.updated_at || 0) || 0;
      const deletedTime = Date.parse(tombstones[row.note_id] || 0) || 0;
      if (row.is_deleted) {
        if (remoteTime >= localTime) merged.delete(row.note_id);
        if (remoteTime >= deletedTime) tombstones[row.note_id] = row.updated_at;
      } else if (deletedTime >= remoteTime && deletedTime >= localTime) {
        merged.delete(row.note_id);
      } else if (!local || remoteTime > localTime) {
        merged.set(row.note_id, row.payload);
        delete tombstones[row.note_id];
      }
    }
    const remoteById = new Map(remote.map((row) => [row.note_id, row]));
    const writes = [];
    for (const note of merged.values()) {
      const row = remoteById.get(note.id);
      const localTime = Date.parse(note.updatedAt || 0) || 0;
      const remoteTime = Date.parse(row?.updated_at || 0) || 0;
      if (!row || row.is_deleted || localTime > remoteTime) writes.push({ owner_id: owner, note_id: note.id, payload: note, updated_at: note.updatedAt || new Date().toISOString(), is_deleted: false });
    }
    for (const [id, deletedAt] of Object.entries(tombstones)) {
      const row = remoteById.get(id);
      if (!row || Date.parse(deletedAt) > Date.parse(row.updated_at || 0)) writes.push({ owner_id: owner, note_id: id, payload: {}, updated_at: deletedAt, is_deleted: true });
      else if (row.is_deleted) delete tombstones[id];
    }
    if (writes.length) await authorizedFetch('/rest/v1/notespace_notes?on_conflict=owner_id,note_id', {
      method: 'POST', headers: { Prefer: 'resolution=merge-duplicates,return=minimal' }, body: JSON.stringify(writes)
    });

    const folderRows = await authorizedFetch(`/rest/v1/notespace_folders?select=folder_name&owner_id=eq.${encodeURIComponent(owner)}`);
    const allFolders = [...new Set([...(vault.folders || []), ...folderRows.map((row) => row.folder_name)])];
    const missingFolders = allFolders.filter((folder) => !folderRows.some((row) => row.folder_name === folder));
    if (missingFolders.length) await authorizedFetch('/rest/v1/notespace_folders?on_conflict=owner_id,folder_name', {
      method: 'POST', headers: { Prefer: 'resolution=merge-duplicates,return=minimal' },
      body: JSON.stringify(missingFolders.map((folder_name) => ({ owner_id: owner, folder_name })))
    });
    return { notes: [...merged.values()], folders: allFolders, tombstones };
  }
  async function createShare(noteId) {
    const active = await getSession();
    if (!active?.user?.id) throw new Error('Sign in before creating a share link.');
    const result = await authorizedFetch('/rest/v1/notespace_shares?on_conflict=owner_id,note_id', {
      method: 'POST', headers: { Prefer: 'resolution=merge-duplicates,return=representation' },
      body: JSON.stringify({ owner_id: active.user.id, note_id: noteId })
    });
    if (!result?.[0]?.share_token) throw new Error('The share link could not be created.');
    return result[0].share_token;
  }
  async function revokeShare(noteId) {
    const active = await getSession();
    if (!active?.user?.id) throw new Error('Sign in before managing share links.');
    await authorizedFetch(`/rest/v1/notespace_shares?owner_id=eq.${encodeURIComponent(active.user.id)}&note_id=eq.${encodeURIComponent(noteId)}`, { method: 'DELETE' });
  }
  async function getSharedNote(token) {
    if (!configured()) throw new Error('Online sharing has not been connected yet.');
    const response = await fetch(`${baseUrl}/rest/v1/rpc/get_notespace_shared_note`, {
      method: 'POST', headers: { apikey: anonKey, 'Content-Type': 'application/json' },
      body: JSON.stringify({ requested_token: token })
    });
    return parseResponse(response);
  }
  function scheduleSync(getVault, onResult, onError) {
    if (!configured() || !session) return;
    clearTimeout(syncTimer);
    syncTimer = setTimeout(async () => {
      try { const result = await sync(getVault()); onResult?.(result); }
      catch (error) { onError?.(error); }
    }, 1200);
  }
  window.NotespaceCloud = { configured, getSession, signUp, signIn, signOut, sync, createShare, revokeShare, getSharedNote, scheduleSync };
})();

