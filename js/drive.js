// drive.js — Google Drive integration
// Uses the 'drive.file' scope: the app can only see/touch files it created itself,
// never the rest of the user's Drive. Two kinds of files are written:
//   1. azv-ledger-data.json      — single live file, overwritten on every sync (the "current state")
//   2. azv-ledger-backup-*.json  — one new dated snapshot per calendar day (the safety net)

const DRIVE_SCOPE = 'https://www.googleapis.com/auth/drive.file';
const DATA_FILENAME = 'azv-ledger-data.json';

const Drive = {
  clientId: null,
  tokenClient: null,
  accessToken: null,
  tokenExpiresAt: 0,
  dataFileId: null,
  syncing: false,
  onStatusChange: null, // UI hook

  async init() {
    this.clientId = localStorage.getItem('azv-google-client-id') || '';
    if (!this.clientId || !window.google) return false;
    this.tokenClient = google.accounts.oauth2.initTokenClient({
      client_id: this.clientId,
      scope: DRIVE_SCOPE,
      callback: () => {}, // overridden per-call below
    });
    this.dataFileId = localStorage.getItem('azv-drive-file-id') || null;
    return true;
  },

  setClientId(id) {
    this.clientId = id.trim();
    localStorage.setItem('azv-google-client-id', this.clientId);
  },

  isConfigured() {
    return !!this.clientId;
  },

  isConnected() {
    return !!this.accessToken && Date.now() < this.tokenExpiresAt;
  },

  _status(text, kind = 'info') {
    if (this.onStatusChange) this.onStatusChange(text, kind);
  },

  // Waits briefly for the Google Identity Services script to finish loading (it's async/defer).
  async _waitForGoogle(timeoutMs = 6000) {
    const start = Date.now();
    while (!window.google && Date.now() - start < timeoutMs) {
      await new Promise(r => setTimeout(r, 150));
    }
    return !!window.google;
  },

  // Interactive: opens Google's consent popup. Must be called from a user click.
  async connect() {
    if (!this.tokenClient) {
      if (!this.clientId) throw new Error('Set your Google Client ID in Settings first.');
      const ready = await this._waitForGoogle();
      if (!ready) throw new Error('Google sign-in script did not load — check your connection and try again.');
      await this.init();
    }
    return new Promise((resolve, reject) => {
      if (!this.tokenClient) return reject(new Error('Set your Google Client ID in Settings first.'));
      this.tokenClient.callback = (resp) => {
        if (resp.error) return reject(resp);
        this.accessToken = resp.access_token;
        this.tokenExpiresAt = Date.now() + (resp.expires_in - 60) * 1000;
        localStorage.setItem('azv-drive-connected', '1');
        resolve(resp);
      };
      this.tokenClient.requestAccessToken({ prompt: 'consent' });
    });
  },

  // Silent-ish refresh, used on app resume. Falls back to doing nothing if it needs a prompt.
  async ensureToken() {
    if (this.isConnected()) return true;
    if (!localStorage.getItem('azv-drive-connected')) return false;
    if (!this.tokenClient) {
      const ready = await this._waitForGoogle(4000);
      if (!ready) return false;
      await this.init();
      if (!this.tokenClient) return false;
    }
    return new Promise((resolve) => {
      this.tokenClient.callback = (resp) => {
        if (resp.error) return resolve(false);
        this.accessToken = resp.access_token;
        this.tokenExpiresAt = Date.now() + (resp.expires_in - 60) * 1000;
        resolve(true);
      };
      try {
        this.tokenClient.requestAccessToken({ prompt: '' });
      } catch {
        resolve(false);
      }
    });
  },

  disconnect() {
    if (this.accessToken) {
      google.accounts.oauth2.revoke(this.accessToken, () => {});
    }
    this.accessToken = null;
    localStorage.removeItem('azv-drive-connected');
  },

  async _findDataFile() {
    if (this.dataFileId) return this.dataFileId;
    const q = encodeURIComponent(`name='${DATA_FILENAME}' and trashed=false`);
    const res = await fetch(`https://www.googleapis.com/drive/v3/files?q=${q}&spaces=drive&fields=files(id,modifiedTime)`, {
      headers: { Authorization: `Bearer ${this.accessToken}` },
    });
    const json = await res.json();
    if (json.files && json.files.length) {
      this.dataFileId = json.files[0].id;
      localStorage.setItem('azv-drive-file-id', this.dataFileId);
    }
    return this.dataFileId;
  },

  async _uploadJSON(filename, obj, fileId = null) {
    const boundary = 'azvledger-' + Date.now();
    const metadata = fileId ? {} : { name: filename };
    const body =
      `--${boundary}\r\nContent-Type: application/json; charset=UTF-8\r\n\r\n${JSON.stringify(metadata)}\r\n` +
      `--${boundary}\r\nContent-Type: application/json\r\n\r\n${JSON.stringify(obj)}\r\n--${boundary}--`;
    const url = fileId
      ? `https://www.googleapis.com/upload/drive/v3/files/${fileId}?uploadType=multipart`
      : `https://www.googleapis.com/upload/drive/v3/files?uploadType=multipart`;
    const res = await fetch(url, {
      method: fileId ? 'PATCH' : 'POST',
      headers: {
        Authorization: `Bearer ${this.accessToken}`,
        'Content-Type': `multipart/related; boundary=${boundary}`,
      },
      body,
    });
    if (!res.ok) throw new Error(`Drive upload failed: ${res.status}`);
    return res.json();
  },

  async _downloadJSON(fileId) {
    const res = await fetch(`https://www.googleapis.com/drive/v3/files/${fileId}?alt=media`, {
      headers: { Authorization: `Bearer ${this.accessToken}` },
    });
    if (res.status === 404) return null;
    if (!res.ok) throw new Error(`Drive download failed: ${res.status}`);
    return res.json();
  },

  // ---- snapshot of the local DB, used both for live sync and daily backup ----
  async _localSnapshot() {
    const snapshot = {};
    for (const store of DB.STORES) {
      snapshot[store] = await DB.getAllRaw(store);
    }
    snapshot._exportedAt = Date.now();
    return snapshot;
  },

  // Last-write-wins merge, per record, by updatedAt. Tombstones (deleted:true) participate too.
  async _mergeIn(remote) {
    if (!remote) return;
    for (const store of DB.STORES) {
      const remoteRecords = remote[store] || [];
      for (const rRec of remoteRecords) {
        const local = await DB.get(store, rRec.id);
        if (!local || (rRec.updatedAt || 0) > (local.updatedAt || 0)) {
          await DB.putRaw(store, rRec);
        }
      }
    }
  },

  // Full two-way sync: pull remote, merge, push merged result back.
  async sync({ silent = false } = {}) {
    if (this.syncing) return;
    if (!this.isConfigured()) return;
    const ok = await this.ensureToken();
    if (!ok) { if (!silent) this._status('Sign in to Drive to sync.', 'warn'); return; }
    this.syncing = true;
    if (!silent) this._status('Syncing…', 'info');
    try {
      await this._findDataFile();
      const remote = this.dataFileId ? await this._downloadJSON(this.dataFileId) : null;
      await this._mergeIn(remote);
      const merged = await this._localSnapshot();
      const result = await this._uploadJSON(DATA_FILENAME, merged, this.dataFileId);
      if (!this.dataFileId) {
        this.dataFileId = result.id;
        localStorage.setItem('azv-drive-file-id', this.dataFileId);
      }
      await DB.setSetting('lastSyncAt', Date.now());
      this._status('Synced with Google Drive', 'success');
      await this._maybeDailyBackup(merged);
      window.dispatchEvent(new CustomEvent('drive-synced'));
    } catch (err) {
      console.error(err);
      this._status('Sync failed — will retry', 'error');
    } finally {
      this.syncing = false;
    }
  },

  // Creates ONE dated snapshot file per calendar day — the "once a day" backup,
  // separate from the live-sync file so you always have rollback points.
  async _maybeDailyBackup(snapshot) {
    const today = new Date().toISOString().slice(0, 10);
    const lastBackupDate = await DB.getSetting('lastBackupDate', null);
    if (lastBackupDate === today) return;
    const filename = `azv-ledger-backup-${today}.json`;
    await this._uploadJSON(filename, snapshot);
    await DB.setSetting('lastBackupDate', today);
    this._status('Daily backup saved to Drive', 'success');
  },

  // Force-create a dated backup right now, regardless of whether today's already been done.
  async backupNow() {
    const ok = await this.ensureToken();
    if (!ok) throw new Error('Not connected to Drive.');
    const snapshot = await this._localSnapshot();
    const today = new Date().toISOString().slice(0, 10);
    const filename = `azv-ledger-backup-${today}-manual-${Date.now()}.json`;
    await this._uploadJSON(filename, snapshot);
    return filename;
  },
};

window.Drive = Drive;

// Debounced auto-sync whenever local data changes, plus periodic + resume-triggered syncs.
let _syncDebounce = null;
window.addEventListener('data-changed', () => {
  clearTimeout(_syncDebounce);
  _syncDebounce = setTimeout(() => Drive.sync({ silent: true }), 4000);
});
document.addEventListener('visibilitychange', () => {
  if (document.visibilityState === 'visible') Drive.sync({ silent: true });
});
setInterval(() => Drive.sync({ silent: true }), 5 * 60 * 1000); // safety-net poll every 5 min while app is open
