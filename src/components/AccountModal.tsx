import React, { useRef, useState } from 'react';
import {
  X,
  Cloud,
  CloudUpload,
  CloudDownload,
  LogOut,
  CheckCircle2,
  AlertCircle,
  Loader2,
  Copy,
  ExternalLink,
  Download,
  Upload,
  ChevronDown,
  ChevronUp,
  ShieldCheck,
} from 'lucide-react';
import type { GoogleUserProfile, SyncState } from '../types';
import type { SyncMeta } from '../services/googleAuthSync';

interface AccountModalProps {
  open: boolean;
  user: GoogleUserProfile | null;
  clientId: string;
  syncState: SyncState;
  syncError: string | null;
  syncMeta: SyncMeta;
  signingIn: boolean;
  hasActiveToken: boolean;
  onClose: () => void;
  onClientIdChange: (clientId: string) => void;
  onSignIn: () => void;
  onSignOut: () => void;
  onSyncNow: () => void;
  onRestoreFromCloud: () => void;
  onUpdateSyncMeta: (patch: Partial<SyncMeta>) => void;
  onExportBackup: () => void;
  onImportBackup: (file: File) => void;
  onToast: (msg: string, kind?: 'info' | 'success' | 'error') => void;
}

function formatTimeAgo(ts: number | null): string {
  if (!ts) return 'Not synced yet';
  const diff = Math.max(0, Math.round((Date.now() - ts) / 1000));
  if (diff < 15) return 'Just now';
  if (diff < 60) return `${diff}s ago`;
  if (diff < 3600) return `${Math.floor(diff / 60)}m ago`;
  if (diff < 86400) return `${Math.floor(diff / 3600)}h ago`;
  return new Date(ts).toLocaleDateString();
}

function GoogleLogo() {
  return (
    <svg viewBox="0 0 24 24" className="h-4 w-4 shrink-0" aria-hidden="true">
      <path
        fill="#4285F4"
        d="M23.49 12.27c0-.79-.07-1.54-.19-2.27H12v4.51h6.47c-.29 1.48-1.14 2.73-2.4 3.58v3h3.86c2.26-2.09 3.56-5.17 3.56-8.82z"
      />
      <path
        fill="#34A853"
        d="M12 24c3.24 0 5.95-1.08 7.93-2.91l-3.86-3c-1.08.72-2.45 1.16-4.07 1.16-3.13 0-5.78-2.11-6.73-4.96H1.29v3.09C3.26 21.3 7.31 24 12 24z"
      />
      <path
        fill="#FBBC05"
        d="M5.27 14.29c-.25-.72-.38-1.49-.38-2.29s.14-1.57.38-2.29V6.62H1.29C.47 8.24 0 10.06 0 12s.47 3.76 1.29 5.38l3.98-3.09z"
      />
      <path
        fill="#EA4335"
        d="M12 4.75c1.77 0 3.35.61 4.6 1.8l3.42-3.42C17.95 1.19 15.24 0 12 0 7.31 0 3.26 2.7 1.29 6.62l3.98 3.09c.95-2.85 3.6-4.96 6.73-4.96z"
      />
    </svg>
  );
}

export const AccountModal: React.FC<AccountModalProps> = ({
  open,
  user,
  clientId,
  syncState,
  syncError,
  syncMeta,
  signingIn,
  hasActiveToken,
  onClose,
  onClientIdChange,
  onSignIn,
  onSignOut,
  onSyncNow,
  onRestoreFromCloud,
  onUpdateSyncMeta,
  onExportBackup,
  onImportBackup,
  onToast,
}) => {
  const [setupExpanded, setSetupExpanded] = useState(!clientId.trim());
  const importRef = useRef<HTMLInputElement>(null);

  if (!open) return null;

  const origin = typeof window !== 'undefined' ? window.location.origin : 'http://localhost:5173';

  const copyOrigin = async () => {
    try {
      await navigator.clipboard.writeText(origin);
      onToast(`Copied ${origin}`, 'success');
    } catch {
      onToast('Could not copy URL.', 'error');
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/45 p-4 backdrop-blur-sm"
      onClick={onClose}
    >
      <div
        className="animate-fade-slide-up w-full max-w-lg overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-2xl dark:border-slate-700 dark:bg-[#1e2530]"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="flex items-center justify-between border-b border-slate-200 px-5 py-4 dark:border-slate-700">
          <div className="flex items-center gap-2.5">
            <div className="flex h-8 w-8 items-center justify-center rounded-xl bg-gradient-to-br from-sky-500 to-indigo-600 text-white shadow-sm">
              <Cloud className="h-4 w-4" />
            </div>
            <div>
              <h2 className="text-[15px] font-bold text-slate-900 dark:text-white">
                Google Account &amp; Cloud Sync
              </h2>
              <p className="text-[12px] text-slate-500 dark:text-slate-400">
                Save tabs, word boxes, drawings, quizzes &amp; study guides privately
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="flex h-8 w-8 items-center justify-center rounded-lg text-slate-400 hover:bg-slate-100 hover:text-slate-700 dark:hover:bg-slate-800 dark:hover:text-slate-200"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="max-h-[78vh] space-y-4 overflow-y-auto p-5">
          {user ? (
            /* Signed-in Profile & Sync Controls */
            <div className="space-y-4">
              <div className="flex items-center justify-between gap-3 rounded-2xl border border-slate-200/90 bg-slate-50/70 p-3.5 dark:border-slate-700 dark:bg-slate-800/50">
                <div className="flex min-w-0 items-center gap-3">
                  {user.picture ? (
                    <img
                      src={user.picture}
                      alt={user.name}
                      className="h-11 w-11 shrink-0 rounded-full border border-white shadow-sm"
                      referrerPolicy="no-referrer"
                    />
                  ) : (
                    <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-indigo-600 text-sm font-bold text-white">
                      {user.name.slice(0, 1).toUpperCase()}
                    </div>
                  )}
                  <div className="min-w-0">
                    <p className="truncate text-[14px] font-bold text-slate-900 dark:text-white">
                      {user.name}
                    </p>
                    <p className="truncate text-[12px] text-slate-500 dark:text-slate-400">
                      {user.email}
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={onSignOut}
                  className="inline-flex shrink-0 items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 py-1.5 text-[12px] font-medium text-slate-700 hover:bg-rose-50 hover:text-rose-600 dark:border-slate-600 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-rose-500/15 dark:hover:text-rose-300"
                >
                  <LogOut className="h-3.5 w-3.5" />
                  Sign out
                </button>
              </div>

              {/* Sync status bar */}
              <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-slate-200 px-3.5 py-2.5 text-[12.5px] dark:border-slate-700">
                <div className="flex items-center gap-2">
                  {syncState === 'syncing' && (
                    <Loader2 className="h-4 w-4 animate-spin text-indigo-500" />
                  )}
                  {syncState === 'synced' && (
                    <CheckCircle2 className="h-4 w-4 text-emerald-500" />
                  )}
                  {syncState === 'error' && (
                    <AlertCircle className="h-4 w-4 text-rose-500" />
                  )}
                  {syncState === 'idle' && (
                    <Cloud className="h-4 w-4 text-slate-400" />
                  )}
                  <span className="font-medium text-slate-700 dark:text-slate-200">
                    {syncState === 'syncing'
                      ? 'Syncing with Google Drive...'
                      : syncState === 'error'
                        ? syncError || 'Sync failed'
                        : !hasActiveToken
                          ? 'Session expired — click Reconnect to resume cloud sync'
                          : `Last synced: ${formatTimeAgo(syncMeta.lastSyncedAt)}`}
                  </span>
                </div>
              </div>

              {/* Reconnect if session token expired */}
              {!hasActiveToken && (
                <button
                  type="button"
                  disabled={signingIn}
                  onClick={onSignIn}
                  className="flex w-full items-center justify-center gap-2.5 rounded-xl border border-slate-300 bg-white py-2.5 text-[13.5px] font-semibold text-slate-800 shadow-sm transition hover:bg-slate-50 dark:border-slate-600 dark:bg-slate-900 dark:text-white dark:hover:bg-slate-800"
                >
                  {signingIn ? <Loader2 className="h-4 w-4 animate-spin" /> : <GoogleLogo />}
                  Reconnect Google Account
                </button>
              )}

              {/* Cloud Actions */}
              {hasActiveToken && (
                <div className="grid grid-cols-2 gap-2.5">
                  <button
                    type="button"
                    disabled={syncState === 'syncing'}
                    onClick={onSyncNow}
                    className="flex items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-indigo-600 to-violet-600 px-3 py-2.5 text-[13px] font-semibold text-white shadow-sm hover:from-indigo-500 hover:to-violet-500 disabled:opacity-50"
                  >
                    <CloudUpload className="h-4 w-4" />
                    Save to Cloud Now
                  </button>
                  <button
                    type="button"
                    disabled={syncState === 'syncing'}
                    onClick={onRestoreFromCloud}
                    className="flex items-center justify-center gap-2 rounded-xl border border-slate-200 bg-white px-3 py-2.5 text-[13px] font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100 dark:hover:bg-slate-700"
                  >
                    <CloudDownload className="h-4 w-4" />
                    Restore from Cloud
                  </button>
                </div>
              )}

              {/* Sync toggles */}
              <div className="space-y-2 rounded-xl border border-slate-200/80 p-3 dark:border-slate-700/80">
                <label className="flex cursor-pointer items-center justify-between gap-2 text-[13px]">
                  <span className="font-medium text-slate-700 dark:text-slate-200">
                    Auto-sync changes to Google Drive
                  </span>
                  <input
                    type="checkbox"
                    checked={syncMeta.autoSync}
                    onChange={(e) => onUpdateSyncMeta({ autoSync: e.target.checked })}
                    className="h-4 w-4 rounded accent-indigo-600"
                  />
                </label>
                <label className="flex cursor-pointer items-center justify-between gap-2 text-[13px]">
                  <div>
                    <p className="font-medium text-slate-700 dark:text-slate-200">
                      Include uploaded PDF/DOC files
                    </p>
                    <p className="text-[11px] text-slate-500 dark:text-slate-400">
                      Syncs files up to 4 MB inside your private Drive App Data folder
                    </p>
                  </div>
                  <input
                    type="checkbox"
                    checked={syncMeta.includeFiles}
                    onChange={(e) => onUpdateSyncMeta({ includeFiles: e.target.checked })}
                    className="h-4 w-4 rounded accent-indigo-600"
                  />
                </label>
              </div>
            </div>
          ) : (
            /* Signed-out View */
            <div className="space-y-4">
              <div className="rounded-2xl border border-sky-200/80 bg-sky-50/70 p-4 dark:border-sky-500/20 dark:bg-sky-500/10">
                <div className="flex items-start gap-2.5 text-[12.5px] text-sky-900 dark:text-sky-200">
                  <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-sky-600 dark:text-sky-400" />
                  <p>
                    Progress is stored privately in <strong>your own Google Drive App Data folder</strong>{' '}
                    (never shared with any third-party server or cluttering your Drive).
                  </p>
                </div>
              </div>

              <button
                type="button"
                disabled={signingIn || !clientId.trim()}
                onClick={onSignIn}
                className="flex w-full items-center justify-center gap-2.5 rounded-xl border border-slate-300 bg-white px-4 py-3 text-[14px] font-semibold text-slate-800 shadow-sm transition hover:border-slate-400 hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-50 dark:border-slate-600 dark:bg-slate-900 dark:text-white dark:hover:bg-slate-800"
              >
                {signingIn ? <Loader2 className="h-4 w-4 animate-spin" /> : <GoogleLogo />}
                <span>{signingIn ? 'Signing in...' : 'Sign in with Google'}</span>
              </button>

              {/* Google OAuth Client ID Setup */}
              <div className="rounded-2xl border border-slate-200 dark:border-slate-700">
                <button
                  type="button"
                  onClick={() => setSetupExpanded((s) => !s)}
                  className="flex w-full items-center justify-between px-4 py-3 text-left text-[12.5px] font-semibold text-slate-700 hover:bg-slate-50 dark:text-slate-200 dark:hover:bg-slate-800/50"
                >
                  <span>
                    {clientId.trim() ? 'Google OAuth Client ID (Configured)' : 'One-time setup: Add Google OAuth Client ID'}
                  </span>
                  {setupExpanded ? (
                    <ChevronUp className="h-4 w-4 text-slate-400" />
                  ) : (
                    <ChevronDown className="h-4 w-4 text-slate-400" />
                  )}
                </button>

                {setupExpanded && (
                  <div className="space-y-3 border-t border-slate-200 px-4 py-3.5 text-[12px] text-slate-600 dark:border-slate-700 dark:text-slate-300">
                    <div>
                      <label className="mb-1 block font-semibold text-slate-700 dark:text-slate-200">
                        OAuth 2.0 Web Client ID
                      </label>
                      <input
                        type="text"
                        value={clientId}
                        onChange={(e) => onClientIdChange(e.target.value)}
                        placeholder="1234567890-abcdefg.apps.googleusercontent.com"
                        className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 font-mono text-[11.5px] text-slate-900 outline-none focus:border-indigo-500 focus:ring-2 focus:ring-indigo-500/20 dark:border-slate-600 dark:bg-slate-900 dark:text-slate-100"
                      />
                    </div>

                    <ol className="list-decimal space-y-1.5 pl-4 leading-relaxed">
                      <li>
                        Open{' '}
                        <a
                          href="https://console.cloud.google.com/apis/credentials"
                          target="_blank"
                          rel="noreferrer"
                          className="inline-flex items-center gap-0.5 font-medium text-indigo-600 hover:underline dark:text-indigo-400"
                        >
                          Google Cloud Credentials
                          <ExternalLink className="h-3 w-3" />
                        </a>{' '}
                        and create or select a project.
                      </li>
                      <li>
                        Enable the <strong>Google Drive API</strong> in APIs &amp; Services → Library.
                      </li>
                      <li>
                        Create an <strong>OAuth 2.0 Client ID</strong> (type: <em>Web application</em>).
                      </li>
                      <li>
                        Add this Authorized JavaScript Origin:
                        <div className="mt-1 flex items-center gap-1.5">
                          <code className="rounded bg-slate-100 px-2 py-0.5 font-mono text-[11px] text-slate-800 dark:bg-slate-800 dark:text-slate-200">
                            {origin}
                          </code>
                          <button
                            type="button"
                            onClick={copyOrigin}
                            className="inline-flex items-center gap-1 rounded px-1.5 py-0.5 text-[11px] font-medium text-indigo-600 hover:bg-indigo-50 dark:text-indigo-400 dark:hover:bg-indigo-500/10"
                          >
                            <Copy className="h-3 w-3" />
                            Copy
                          </button>
                        </div>
                      </li>
                    </ol>
                  </div>
                )}
              </div>
            </div>
          )}

          {/* Local Backup Export / Import (always available immediately!) */}
          <div className="border-t border-slate-200 pt-4 dark:border-slate-700">
            <p className="mb-2 text-[11.5px] font-semibold uppercase tracking-wide text-slate-500 dark:text-slate-400">
              Instant Backup File (Works Offline Too)
            </p>
            <input
              ref={importRef}
              type="file"
              accept=".json,application/json"
              className="hidden"
              onChange={(e) => {
                const file = e.target.files?.[0];
                if (file) {
                  onImportBackup(file);
                  e.target.value = '';
                }
              }}
            />
            <div className="grid grid-cols-2 gap-2.5">
              <button
                type="button"
                onClick={onExportBackup}
                className="flex items-center justify-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 py-2 text-[12.5px] font-medium text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700"
              >
                <Download className="h-3.5 w-3.5" />
                Export Backup
              </button>
              <button
                type="button"
                onClick={() => importRef.current?.click()}
                className="flex items-center justify-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 py-2 text-[12.5px] font-medium text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700"
              >
                <Upload className="h-3.5 w-3.5" />
                Import Backup
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
