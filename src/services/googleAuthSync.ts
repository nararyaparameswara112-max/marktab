import type { CloudBackupPayload, GoogleUserProfile } from '../types';

const GIS_SCRIPT_SRC = 'https://accounts.google.com/gsi/client';
const DRIVE_STATE_FILE_NAME = 'marktab_progress_v1.json';
const DRIVE_SCOPES = 'openid email profile https://www.googleapis.com/auth/drive.appdata';

const CLIENT_ID_STORAGE_KEY = 'marktab_google_client_id_v1';
const USER_STORAGE_KEY = 'marktab_google_user_v1';
const TOKEN_STORAGE_KEY = 'marktab_google_token_v1';
const SYNC_META_KEY = 'marktab_google_sync_meta_v1';

export const DEFAULT_GOOGLE_CLIENT_ID =
  (import.meta.env.VITE_GOOGLE_CLIENT_ID as string | undefined)?.trim() || '';

interface TokenResponse {
  access_token: string;
  expires_in: number;
  error?: string;
  error_description?: string;
}

interface StoredToken {
  accessToken: string;
  expiresAt: number;
}

export interface SyncMeta {
  lastSyncedAt: number | null;
  autoSync: boolean;
  includeFiles: boolean;
}

// Minimal ambient typing for Google Identity Services global
declare global {
  interface Window {
    google?: {
      accounts?: {
        oauth2?: {
          initTokenClient: (config: {
            client_id: string;
            scope: string;
            callback: (resp: TokenResponse) => void;
            error_callback?: (err: { type?: string; message?: string }) => void;
          }) => {
            requestAccessToken: (opts?: { prompt?: string }) => void;
          };
          revoke?: (token: string, done?: () => void) => void;
        };
      };
    };
  }
}

export function loadGoogleClientId(): string {
  try {
    return localStorage.getItem(CLIENT_ID_STORAGE_KEY)?.trim() || DEFAULT_GOOGLE_CLIENT_ID;
  } catch {
    return DEFAULT_GOOGLE_CLIENT_ID;
  }
}

export function saveGoogleClientId(clientId: string): void {
  try {
    if (clientId.trim()) {
      localStorage.setItem(CLIENT_ID_STORAGE_KEY, clientId.trim());
    } else {
      localStorage.removeItem(CLIENT_ID_STORAGE_KEY);
    }
  } catch {
    // ignore
  }
}

export function loadStoredUser(): GoogleUserProfile | null {
  try {
    const raw = localStorage.getItem(USER_STORAGE_KEY);
    return raw ? (JSON.parse(raw) as GoogleUserProfile) : null;
  } catch {
    return null;
  }
}

export function saveStoredUser(user: GoogleUserProfile | null): void {
  try {
    if (user) localStorage.setItem(USER_STORAGE_KEY, JSON.stringify(user));
    else localStorage.removeItem(USER_STORAGE_KEY);
  } catch {
    // ignore
  }
}

export function loadValidAccessToken(): string | null {
  try {
    const raw = sessionStorage.getItem(TOKEN_STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as StoredToken;
    if (Date.now() < parsed.expiresAt - 60_000) {
      return parsed.accessToken;
    }
    sessionStorage.removeItem(TOKEN_STORAGE_KEY);
    return null;
  } catch {
    return null;
  }
}

export function saveAccessToken(token: string, expiresInSec: number): void {
  try {
    const data: StoredToken = {
      accessToken: token,
      expiresAt: Date.now() + expiresInSec * 1000,
    };
    sessionStorage.setItem(TOKEN_STORAGE_KEY, JSON.stringify(data));
  } catch {
    // ignore
  }
}

export function clearAccessToken(): void {
  try {
    sessionStorage.removeItem(TOKEN_STORAGE_KEY);
  } catch {
    // ignore
  }
}

export function loadSyncMeta(): SyncMeta {
  try {
    const raw = localStorage.getItem(SYNC_META_KEY);
    if (!raw) return { lastSyncedAt: null, autoSync: true, includeFiles: true };
    return {
      lastSyncedAt: null,
      autoSync: true,
      includeFiles: true,
      ...(JSON.parse(raw) as Partial<SyncMeta>),
    };
  } catch {
    return { lastSyncedAt: null, autoSync: true, includeFiles: true };
  }
}

export function saveSyncMeta(meta: SyncMeta): void {
  try {
    localStorage.setItem(SYNC_META_KEY, JSON.stringify(meta));
  } catch {
    // ignore
  }
}

let gisLoadPromise: Promise<void> | null = null;

export function ensureGoogleIdentityLoaded(): Promise<void> {
  if (window.google?.accounts?.oauth2) {
    return Promise.resolve();
  }
  if (gisLoadPromise) return gisLoadPromise;

  gisLoadPromise = new Promise<void>((resolve, reject) => {
    const existing = document.querySelector(`script[src="${GIS_SCRIPT_SRC}"]`);
    if (existing) {
      existing.addEventListener('load', () => resolve());
      existing.addEventListener('error', () => reject(new Error('Failed to load Google Sign-In script.')));
      return;
    }
    const script = document.createElement('script');
    script.src = GIS_SCRIPT_SRC;
    script.async = true;
    script.defer = true;
    script.onload = () => resolve();
    script.onerror = () => {
      gisLoadPromise = null;
      reject(new Error('Could not load Google Sign-In. Check your internet connection.'));
    };
    document.head.appendChild(script);
  });

  return gisLoadPromise;
}

export async function signInWithGoogle(
  clientId: string,
  prompt: 'consent' | 'select_account' | '' = 'select_account'
): Promise<{ user: GoogleUserProfile; accessToken: string; expiresIn: number }> {
  const trimmed = clientId.trim();
  if (!trimmed) {
    throw new Error('NO_CLIENT_ID');
  }

  await ensureGoogleIdentityLoaded();
  const oauth2 = window.google?.accounts?.oauth2;
  if (!oauth2) {
    throw new Error('Google Identity Services failed to initialize.');
  }

  const tokenResp = await new Promise<TokenResponse>((resolve, reject) => {
    const client = oauth2.initTokenClient({
      client_id: trimmed,
      scope: DRIVE_SCOPES,
      callback: (resp) => {
        if (resp.error) {
          reject(new Error(resp.error_description || resp.error || 'Google sign-in failed.'));
        } else {
          resolve(resp);
        }
      },
      error_callback: (err) => {
        reject(new Error(err.message || err.type || 'Google sign-in popup was closed.'));
      },
    });
    client.requestAccessToken({ prompt });
  });

  const profileRes = await fetch('https://www.googleapis.com/oauth2/v3/userinfo', {
    headers: { Authorization: `Bearer ${tokenResp.access_token}` },
  });
  if (!profileRes.ok) {
    throw new Error('Signed in, but could not fetch your Google profile.');
  }
  const user = (await profileRes.json()) as GoogleUserProfile;

  saveAccessToken(tokenResp.access_token, tokenResp.expires_in || 3500);
  saveStoredUser(user);

  return {
    user,
    accessToken: tokenResp.access_token,
    expiresIn: tokenResp.expires_in || 3500,
  };
}

export function signOutGoogle(accessToken: string | null): void {
  try {
    if (accessToken && window.google?.accounts?.oauth2?.revoke) {
      window.google.accounts.oauth2.revoke(accessToken, () => {});
    }
  } catch {
    // ignore
  }
  clearAccessToken();
  saveStoredUser(null);
}

// ==========================================
// GOOGLE DRIVE APPDATA FOLDER SYNC
// ==========================================

async function findStateFileId(accessToken: string): Promise<string | null> {
  const q = encodeURIComponent(`name='${DRIVE_STATE_FILE_NAME}' and trashed=false`);
  const url = `https://www.googleapis.com/drive/v3/files?spaces=appDataFolder&fields=files(id,name,modifiedTime)&q=${q}`;
  const res = await fetch(url, {
    headers: { Authorization: `Bearer ${accessToken}` },
  });

  if (res.status === 401) throw new Error('TOKEN_EXPIRED');
  if (!res.ok) {
    const errText = await res.text().catch(() => '');
    throw new Error(`Google Drive error (${res.status}): ${errText.slice(0, 120) || 'Check that Google Drive API is enabled.'}`);
  }

  const data = (await res.json()) as { files?: Array<{ id: string }> };
  return data.files?.[0]?.id || null;
}

export async function uploadBackupToDrive(
  accessToken: string,
  payload: CloudBackupPayload
): Promise<{ fileId: string; savedAt: number }> {
  const existingId = await findStateFileId(accessToken);

  const metadata = existingId
    ? { name: DRIVE_STATE_FILE_NAME, mimeType: 'application/json' }
    : {
        name: DRIVE_STATE_FILE_NAME,
        parents: ['appDataFolder'],
        mimeType: 'application/json',
      };

  const boundary = '-------marktab_drive_boundary_v1';
  const body = [
    `--${boundary}`,
    'Content-Type: application/json; charset=UTF-8',
    '',
    JSON.stringify(metadata),
    `--${boundary}`,
    'Content-Type: application/json; charset=UTF-8',
    '',
    JSON.stringify(payload),
    `--${boundary}--`,
  ].join('\r\n');

  const url = existingId
    ? `https://www.googleapis.com/upload/drive/v3/files/${existingId}?uploadType=multipart`
    : 'https://www.googleapis.com/upload/drive/v3/files?uploadType=multipart';

  const res = await fetch(url, {
    method: existingId ? 'PATCH' : 'POST',
    headers: {
      Authorization: `Bearer ${accessToken}`,
      'Content-Type': `multipart/related; boundary=${boundary}`,
    },
    body,
  });

  if (res.status === 401) throw new Error('TOKEN_EXPIRED');
  if (!res.ok) {
    const errText = await res.text().catch(() => '');
    throw new Error(`Cloud save failed (${res.status}): ${errText.slice(0, 120)}`);
  }

  const data = (await res.json()) as { id: string };
  return { fileId: data.id, savedAt: payload.savedAt };
}

export async function downloadBackupFromDrive(
  accessToken: string
): Promise<CloudBackupPayload | null> {
  const fileId = await findStateFileId(accessToken);
  if (!fileId) return null;

  const res = await fetch(`https://www.googleapis.com/drive/v3/files/${fileId}?alt=media`, {
    headers: { Authorization: `Bearer ${accessToken}` },
  });

  if (res.status === 401) throw new Error('TOKEN_EXPIRED');
  if (!res.ok) {
    throw new Error(`Could not load cloud backup (${res.status}).`);
  }

  const data = (await res.json()) as CloudBackupPayload;
  if (!data || !Array.isArray(data.tabs)) {
    throw new Error('Cloud backup file looks invalid.');
  }
  return data;
}

// ==========================================
// BINARY BUFFER <-> BASE64 HELPERS
// ==========================================

export function arrayBufferToBase64(buffer: ArrayBuffer): string {
  const bytes = new Uint8Array(buffer);
  const chunk = 0x8000;
  let binary = '';
  for (let i = 0; i < bytes.length; i += chunk) {
    binary += String.fromCharCode(...bytes.subarray(i, i + chunk));
  }
  return btoa(binary);
}

export function base64ToArrayBuffer(base64: string): ArrayBuffer {
  const binary = atob(base64);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  return bytes.buffer;
}
