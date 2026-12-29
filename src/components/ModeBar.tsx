import React from 'react';
import { PenTool, HelpCircle, BookOpen, Columns2, Upload } from 'lucide-react';
import type { AppMode, DocumentTab } from '../types';

interface ModeBarProps {
  mode: AppMode;
  activeTab: DocumentTab | null;
  hasQuiz: boolean;
  hasGuide: boolean;
  showSourcePdf: boolean;
  onModeChange: (mode: AppMode) => void;
  onToggleSourcePdf: () => void;
  onUploadClick: () => void;
}

const MODES: Array<{
  id: AppMode;
  label: string;
  shortLabel: string;
  desc: string;
  icon: React.FC<{ className?: string }>;
  activeClass: string;
}> = [
  {
    id: 'annotate',
    label: 'Annotate & Check',
    shortLabel: 'Annotate',
    desc: 'Word boxes, mouse writing & ✓ / ✗ checking',
    icon: PenTool,
    activeClass: 'bg-slate-900 text-white shadow-sm dark:bg-white dark:text-slate-900',
  },
  {
    id: 'quiz',
    label: 'AI Quiz Mode',
    shortLabel: 'Quiz',
    desc: 'Analyze this PDF & generate practice questions',
    icon: HelpCircle,
    activeClass: 'bg-gradient-to-r from-indigo-600 to-violet-600 text-white shadow-sm',
  },
  {
    id: 'study',
    label: 'Study Guide Mode',
    shortLabel: 'Guide',
    desc: 'Turn this PDF into exam study notes & flashcards',
    icon: BookOpen,
    activeClass: 'bg-gradient-to-r from-sky-600 to-indigo-600 text-white shadow-sm',
  },
];

export const ModeBar: React.FC<ModeBarProps> = ({
  mode,
  activeTab,
  hasQuiz,
  hasGuide,
  showSourcePdf,
  onModeChange,
  onToggleSourcePdf,
  onUploadClick,
}) => {
  return (
    <div className="no-print flex min-h-[40px] w-full shrink-0 items-center justify-between gap-2 overflow-x-auto border-b border-slate-200/90 bg-white px-2.5 py-1 no-scrollbar dark:border-slate-700/70 dark:bg-[#1e2530] sm:px-3">
      {/* Left: Segmented 3-Mode Switcher */}
      <div className="flex shrink-0 items-center gap-1 rounded-xl bg-slate-100/90 p-0.5 dark:bg-slate-800/90">
        {MODES.map((m) => {
          const Icon = m.icon;
          const active = mode === m.id;
          const hasSavedDot =
            (m.id === 'quiz' && hasQuiz && !active) ||
            (m.id === 'study' && hasGuide && !active);
          return (
            <button
              key={m.id}
              type="button"
              title={m.desc}
              onClick={() => onModeChange(m.id)}
              className={`relative flex h-7 items-center gap-1.5 rounded-[9px] px-2.5 text-[11.5px] font-semibold transition sm:px-3 sm:text-[12px] ${
                active
                  ? m.activeClass
                  : 'text-slate-600 hover:bg-white/70 hover:text-slate-900 dark:text-slate-300 dark:hover:bg-white/10 dark:hover:text-white'
              }`}
            >
              <Icon className="h-3.5 w-3.5 shrink-0" />
              <span className="whitespace-nowrap sm:hidden">{m.shortLabel}</span>
              <span className="hidden whitespace-nowrap sm:inline">{m.label}</span>
              {hasSavedDot && (
                <span
                  className={`h-1.5 w-1.5 rounded-full ${
                    m.id === 'quiz' ? 'bg-indigo-500' : 'bg-sky-500'
                  }`}
                  title="Saved output ready for this tab"
                />
              )}
            </button>
          );
        })}
      </div>

      {/* Right: Mode-specific quick actions for Quiz & Study modes */}
      {mode !== 'annotate' && activeTab && (
        <div className="flex items-center gap-2">
          <span className="hidden truncate text-[12px] text-slate-400 md:inline">
            Active: <span className="font-medium text-slate-600 dark:text-slate-200">{activeTab.name}</span>
          </span>
          <button
            type="button"
            onClick={onToggleSourcePdf}
            title="Show or hide the original PDF side by side"
            className={`flex h-7 items-center gap-1.5 rounded-lg border px-2.5 text-[12px] font-medium transition ${
              showSourcePdf
                ? 'border-indigo-500 bg-indigo-50 text-indigo-700 dark:border-indigo-400 dark:bg-indigo-500/15 dark:text-indigo-200'
                : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200'
            }`}
          >
            <Columns2 className="h-3.5 w-3.5" />
            <span className="hidden sm:inline">{showSourcePdf ? 'Hide PDF' : 'Show PDF'}</span>
          </button>
          <button
            type="button"
            onClick={onUploadClick}
            title="Upload another PDF or DOC"
            className="hidden h-7 items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-2.5 text-[12px] font-medium text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 sm:flex"
          >
            <Upload className="h-3.5 w-3.5" />
            <span>Upload</span>
          </button>
        </div>
      )}
    </div>
  );
};
