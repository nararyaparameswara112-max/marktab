import React, { useState } from 'react';
import {
  Plus,
  X,
  Columns2,
  Square,
  Sparkles,
  Sun,
  Moon,
  FileText,
  Image as ImageIcon,
  FileType2,
  UserCircle2,
  Loader2,
} from 'lucide-react';
import type { AppMode, DocumentTab, FileKind, GoogleUserProfile, SplitLayout, SyncState } from '../types';

interface TabBarProps {
  tabs: DocumentTab[];
  activeTabId: string | null;
  secondaryTabId: string | null;
  splitLayout: SplitLayout;
  focusedPane: 'left' | 'right';
  appMode: AppMode;
  aiConnected: boolean;
  darkMode: boolean;
  googleUser: GoogleUserProfile | null;
  syncState: SyncState;
  onSelectTab: (tabId: string) => void;
  onCloseTab: (tabId: string) => void;
  onReorderTabs: (fromId: string, toId: string) => void;
  onUploadClick: () => void;
  onToggleSplit: () => void;
  onOpenSettings: () => void;
  onOpenAccount: () => void;
  onToggleDarkMode: () => void;
}

function FileBadge({ kind, name }: { kind: FileKind; name: string }) {
  const lower = name.toLowerCase();
  if (kind === 'pdf' || (kind === 'sample' && lower.endsWith('.pdf'))) {
    return (
      <span className="inline-flex h-4 w-4 shrink-0 items-center justify-center rounded-[4px] bg-rose-500/15 text-rose-600 dark:bg-rose-400/20 dark:text-rose-300">
        <FileText className="h-3 w-3" strokeWidth={2.2} />
      </span>
    );
  }
  if (kind === 'docx' || kind === 'doc' || (kind === 'sample' && lower.endsWith('.docx'))) {
    return (
      <span className="inline-flex h-4 w-4 shrink-0 items-center justify-center rounded-[4px] bg-blue-500/15 text-blue-600 dark:bg-blue-400/20 dark:text-blue-300">
        <FileType2 className="h-3 w-3" strokeWidth={2.2} />
      </span>
    );
  }
  if (kind === 'image') {
    return (
      <span className="inline-flex h-4 w-4 shrink-0 items-center justify-center rounded-[4px] bg-emerald-500/15 text-emerald-600 dark:bg-emerald-400/20 dark:text-emerald-300">
        <ImageIcon className="h-3 w-3" strokeWidth={2.2} />
      </span>
    );
  }
  return (
    <span className="inline-flex h-4 w-4 shrink-0 items-center justify-center rounded-[4px] bg-slate-500/15 text-slate-600 dark:bg-slate-400/20 dark:text-slate-300">
      <FileText className="h-3 w-3" strokeWidth={2.2} />
    </span>
  );
}

export const TabBar: React.FC<TabBarProps> = ({
  tabs,
  activeTabId,
  secondaryTabId,
  splitLayout,
  focusedPane,
  appMode,
  aiConnected,
  darkMode,
  googleUser,
  syncState,
  onSelectTab,
  onCloseTab,
  onReorderTabs,
  onUploadClick,
  onToggleSplit,
  onOpenSettings,
  onOpenAccount,
  onToggleDarkMode,
}) => {
  const [draggingId, setDraggingId] = useState<string | null>(null);
  const [dragOverId, setDragOverId] = useState<string | null>(null);

  const tabActiveBg = darkMode ? '#1e2530' : '#ffffff';

  return (
    <header
      className="no-print flex min-h-[44px] w-full shrink-0 select-none items-end justify-between gap-1.5 bg-[#dfe5ee] px-1.5 pt-[max(env(safe-area-inset-top,0px),6px)] dark:bg-[#10141a] sm:gap-2 sm:px-2"
      style={{ '--tab-active-bg': tabActiveBg } as React.CSSProperties}
    >
      {/* Left: Brand mark + Chrome-style tabs */}
      <div className="flex min-w-0 flex-1 items-end gap-1.5">
        {/* Compact Brand */}
        <div
          className="mb-1.5 flex shrink-0 items-center gap-1.5 pl-1 pr-2"
          title="MarkTab — AI PDF & DOC Checker"
        >
          <div className="flex h-6 w-6 items-center justify-center rounded-lg bg-gradient-to-br from-indigo-500 via-violet-500 to-fuchsia-500 text-white shadow-sm">
            <svg viewBox="0 0 24 24" className="h-3.5 w-3.5" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round">
              <polyline points="20 6 9 17 4 12" />
            </svg>
          </div>
          <span className="hidden text-[13px] font-bold tracking-tight text-slate-800 dark:text-slate-100 sm:inline">
            MarkTab
          </span>
        </div>

        {/* Horizontal Chrome Tabs */}
        <div className="no-scrollbar flex min-w-0 flex-1 items-end gap-0.5 overflow-x-auto px-1">
          {tabs.map((tab, idx) => {
            const isPrimary = tab.id === activeTabId;
            const isSecondary = splitLayout === 'split' && tab.id === secondaryTabId;
            const isFocusedTab =
              splitLayout === 'split'
                ? (focusedPane === 'left' && isPrimary) || (focusedPane === 'right' && isSecondary)
                : isPrimary;

            const graded = tab.boxes.filter((b) => b.grade);
            const correctCount = graded.filter((b) => b.grade?.verdict === 'correct').length;

            const prevTab = tabs[idx - 1];
            const prevIsActive =
              prevTab &&
              (prevTab.id === activeTabId || (splitLayout === 'split' && prevTab.id === secondaryTabId));

            return (
              <div
                key={tab.id}
                draggable
                onDragStart={(e) => {
                  setDraggingId(tab.id);
                  e.dataTransfer.setData('text/marktab-id', tab.id);
                  e.dataTransfer.effectAllowed = 'move';
                }}
                onDragEnd={() => {
                  setDraggingId(null);
                  setDragOverId(null);
                }}
                onDragOver={(e) => {
                  e.preventDefault();
                  if (draggingId && draggingId !== tab.id) {
                    setDragOverId(tab.id);
                  }
                }}
                onDragLeave={() => {
                  if (dragOverId === tab.id) setDragOverId(null);
                }}
                onDrop={(e) => {
                  e.preventDefault();
                  const fromId = e.dataTransfer.getData('text/marktab-id') || draggingId;
                  if (fromId && fromId !== tab.id) {
                    onReorderTabs(fromId, tab.id);
                  }
                  setDragOverId(null);
                  setDraggingId(null);
                }}
                onClick={() => onSelectTab(tab.id)}
                title={tab.name}
                className={[
                  'group relative flex h-[34px] max-w-[180px] min-w-[84px] shrink-0 cursor-pointer items-center gap-1.5 rounded-t-[10px] px-2 text-[12px] transition-all duration-150 sm:max-w-[220px] sm:min-w-[116px] sm:gap-2 sm:px-3 sm:text-[12.5px]',
                  isFocusedTab
                    ? 'chrome-tab-active z-20 bg-white font-semibold text-slate-900 dark:bg-[#1e2530] dark:text-slate-50'
                    : isPrimary || isSecondary
                      ? 'z-10 bg-white/70 font-medium text-slate-800 hover:bg-white/90 dark:bg-[#1e2530]/65 dark:text-slate-200 dark:hover:bg-[#1e2530]/90'
                      : 'text-slate-600 hover:bg-white/45 hover:text-slate-900 dark:text-slate-400 dark:hover:bg-white/5 dark:hover:text-slate-200',
                  draggingId === tab.id ? 'opacity-50' : '',
                  dragOverId === tab.id ? 'ring-2 ring-indigo-500 ring-inset' : '',
                ].join(' ')}
              >
                {/* Chrome subtle divider between inactive tabs */}
                {!isFocusedTab && !isPrimary && !isSecondary && idx > 0 && !prevIsActive && (
                  <span className="pointer-events-none absolute left-0 top-2 bottom-2 w-px bg-slate-400/35 dark:bg-slate-600/40" />
                )}

                <FileBadge kind={tab.kind} name={tab.name} />

                <span className="flex-1 truncate">{tab.name}</span>

                {/* Split pane indicator dot */}
                {splitLayout === 'split' && (isPrimary || isSecondary) && (
                  <span
                    className={`h-1.5 w-1.5 shrink-0 rounded-full ${
                      isPrimary ? 'bg-indigo-500' : 'bg-violet-500'
                    }`}
                    title={isPrimary ? 'Shown on Left Pane' : 'Shown on Right Pane'}
                  />
                )}

                {/* Tiny score pill if graded */}
                {graded.length > 0 && (
                  <span
                    className={`shrink-0 rounded-full px-1.5 py-0.5 text-[10px] font-semibold leading-none ${
                      correctCount === graded.length
                        ? 'bg-emerald-500/15 text-emerald-700 dark:bg-emerald-400/20 dark:text-emerald-300'
                        : 'bg-amber-500/15 text-amber-700 dark:bg-amber-400/20 dark:text-amber-300'
                    }`}
                  >
                    {correctCount}/{graded.length}
                  </span>
                )}

                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    onCloseTab(tab.id);
                  }}
                  title="Close tab"
                  className="flex h-[18px] w-[18px] shrink-0 items-center justify-center rounded-full text-slate-400 opacity-60 transition hover:bg-slate-200/80 hover:text-slate-700 hover:opacity-100 group-hover:opacity-100 dark:hover:bg-slate-700 dark:hover:text-slate-200"
                >
                  <X className="h-3 w-3" strokeWidth={2.2} />
                </button>
              </div>
            );
          })}

          {/* Chrome '+' New Tab / Upload button */}
          <button
            type="button"
            onClick={onUploadClick}
            title="Upload PDF, DOC, DOCX, or image (supports multiple files)"
            className="mb-1 ml-1 flex h-[28px] w-[28px] shrink-0 items-center justify-center rounded-full text-slate-600 transition hover:bg-white/70 hover:text-slate-900 dark:text-slate-300 dark:hover:bg-white/10 dark:hover:text-white"
          >
            <Plus className="h-4 w-4" strokeWidth={2.2} />
          </button>
        </div>
      </div>

      {/* Right: Split View, AI Status, Theme */}
      <div className="mb-1.5 flex shrink-0 items-center gap-1.5 pr-1">
        {appMode === 'annotate' && (
          <button
            type="button"
            onClick={onToggleSplit}
            title={
              splitLayout === 'split'
                ? 'Switch to single view'
                : 'View two tabs side by side'
            }
            className={`flex h-7 items-center gap-1.5 rounded-lg px-2.5 text-[12px] font-medium transition ${
              splitLayout === 'split'
                ? 'bg-indigo-600 text-white shadow-sm hover:bg-indigo-700'
                : 'bg-white/65 text-slate-700 hover:bg-white dark:bg-white/10 dark:text-slate-200 dark:hover:bg-white/15'
            }`}
          >
            {splitLayout === 'split' ? (
              <Columns2 className="h-3.5 w-3.5" />
            ) : (
              <Square className="h-3.5 w-3.5" />
            )}
            <span className="hidden md:inline">
              {splitLayout === 'split' ? 'Split On' : 'Side by Side'}
            </span>
          </button>
        )}

        <button
          type="button"
          onClick={onOpenSettings}
          title="Configure AI checking settings & API key"
          className={`flex h-7 items-center gap-1.5 rounded-lg px-2.5 text-[12px] font-medium transition ${
            aiConnected
              ? 'bg-emerald-500/15 text-emerald-700 hover:bg-emerald-500/25 dark:bg-emerald-400/15 dark:text-emerald-300 dark:hover:bg-emerald-400/25'
              : 'bg-amber-500/15 text-amber-800 hover:bg-amber-500/25 dark:bg-amber-400/15 dark:text-amber-300 dark:hover:bg-amber-400/25'
          }`}
        >
          <Sparkles className="h-3.5 w-3.5" />
          <span className="hidden lg:inline">
            {aiConnected ? 'AI Ready' : 'Connect AI'}
          </span>
          <span
            className={`h-1.5 w-1.5 rounded-full ${
              aiConnected ? 'bg-emerald-500' : 'bg-amber-500'
            }`}
          />
        </button>

        <button
          type="button"
          onClick={onOpenAccount}
          title={
            googleUser
              ? `Signed in as ${googleUser.email} — click to sync or manage account`
              : 'Sign in with Google to save your progress to the cloud'
          }
          className="flex h-7 items-center gap-1.5 rounded-lg bg-white/75 px-2 text-[12px] font-medium text-slate-700 transition hover:bg-white dark:bg-white/10 dark:text-slate-100 dark:hover:bg-white/15"
        >
          {googleUser ? (
            <>
              {googleUser.picture ? (
                <img
                  src={googleUser.picture}
                  alt={googleUser.name}
                  className="h-4.5 h-[18px] w-[18px] rounded-full"
                  referrerPolicy="no-referrer"
                />
              ) : (
                <span className="flex h-[18px] w-[18px] items-center justify-center rounded-full bg-indigo-600 text-[10px] font-bold text-white">
                  {googleUser.name.slice(0, 1).toUpperCase()}
                </span>
              )}
              <span className="hidden max-w-[92px] truncate xl:inline">
                {googleUser.name.split(' ')[0]}
              </span>
              {syncState === 'syncing' ? (
                <Loader2 className="h-3 w-3 animate-spin text-indigo-500" />
              ) : (
                <span
                  className={`h-1.5 w-1.5 rounded-full ${
                    syncState === 'error'
                      ? 'bg-rose-500'
                      : syncState === 'synced'
                        ? 'bg-emerald-500'
                        : 'bg-sky-500'
                  }`}
                />
              )}
            </>
          ) : (
            <>
              <UserCircle2 className="h-3.5 w-3.5 text-slate-600 dark:text-slate-300" />
              <span className="hidden xl:inline">Sign in</span>
            </>
          )}
        </button>

        <button
          type="button"
          onClick={onToggleDarkMode}
          title={darkMode ? 'Switch to light mode' : 'Switch to dark mode'}
          className="flex h-7 w-7 items-center justify-center rounded-lg bg-white/65 text-slate-600 transition hover:bg-white hover:text-slate-900 dark:bg-white/10 dark:text-slate-300 dark:hover:bg-white/15 dark:hover:text-white"
        >
          {darkMode ? <Sun className="h-3.5 w-3.5" /> : <Moon className="h-3.5 w-3.5" />}
        </button>
      </div>
    </header>
  );
};
