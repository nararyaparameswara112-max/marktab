import React, { useMemo, useState } from 'react';
import {
  BookOpen,
  Sparkles,
  Loader2,
  Clock,
  CheckCircle2,
  Lightbulb,
  AlertTriangle,
  Copy,
  Download,
  Printer,
  ChevronLeft,
  ChevronRight,
  RotateCw,
  Search,
  Check,
  KeyRound,
  Settings2,
  GraduationCap,
  Layers,
  ListChecks,
  Calculator,
  FileText,
} from 'lucide-react';
import type { DocumentTab, StudyConfig, StudyGuide, StudyStyle } from '../types';
import { studyGuideToMarkdown } from '../services/studyGenerator';

interface StudyGuideViewProps {
  tab: DocumentTab;
  guide: StudyGuide | null;
  generating: boolean;
  aiConnected: boolean;
  showSourcePdf: boolean;
  onGenerateGuide: (config: StudyConfig) => void;
  onUpdateGuide: (updater: (g: StudyGuide) => StudyGuide) => void;
  onSwitchToQuiz: () => void;
  onOpenSettings: () => void;
  onToast: (msg: string, kind?: 'info' | 'success' | 'error') => void;
}

const DEFAULT_CONFIG: StudyConfig = {
  style: 'full_guide',
  focusPrompt: '',
  language: 'auto',
};

const STYLE_CARDS: Array<{
  id: StudyStyle;
  title: string;
  desc: string;
  icon: React.FC<{ className?: string }>;
}> = [
  {
    id: 'full_guide',
    title: 'Full Exam Study Guide',
    desc: 'Deep breakdowns, examples, tips, glossary, flashcards & checklist',
    icon: GraduationCap,
  },
  {
    id: 'cram_sheet',
    title: 'Cram / Cheat Sheet',
    desc: 'High-yield rapid revision for the night before your exam',
    icon: Layers,
  },
  {
    id: 'beginner_deep_dive',
    title: 'Beginner Deep-Dive',
    desc: 'Step-by-step teaching from first principles & analogies',
    icon: BookOpen,
  },
  {
    id: 'formulas_defs',
    title: 'Formulas & Definitions',
    desc: 'Crisp rules, equations, glossary terms & when to apply them',
    icon: Calculator,
  },
];

const LANGUAGES = [
  { id: 'auto', label: 'Match document language' },
  { id: 'English', label: 'English' },
  { id: 'Indonesian', label: 'Bahasa Indonesia' },
  { id: 'Spanish', label: 'Spanish' },
  { id: 'French', label: 'French' },
  { id: 'German', label: 'German' },
  { id: 'Japanese', label: 'Japanese' },
  { id: 'Chinese', label: 'Chinese' },
];

export const StudyGuideView: React.FC<StudyGuideViewProps> = ({
  tab,
  guide,
  generating,
  aiConnected,
  showSourcePdf,
  onGenerateGuide,
  onUpdateGuide,
  onSwitchToQuiz,
  onOpenSettings,
  onToast,
}) => {
  const [configOpen, setConfigOpen] = useState(!guide);
  const [config, setConfig] = useState<StudyConfig>(() => guide?.config || DEFAULT_CONFIG);
  const [termQuery, setTermQuery] = useState('');
  const [cardIndex, setCardIndex] = useState(0);
  const [cardFlipped, setCardFlipped] = useState(false);

  const filteredTerms = useMemo(() => {
    const terms = guide?.keyTerms || [];
    const q = termQuery.trim().toLowerCase();
    if (!q) return terms;
    return terms.filter(
      (t) =>
        t.term.toLowerCase().includes(q) ||
        t.definition.toLowerCase().includes(q) ||
        (t.example || '').toLowerCase().includes(q)
    );
  }, [guide, termQuery]);

  const checklistDone = useMemo(() => {
    const items = guide?.checklist || [];
    return {
      done: items.filter((i) => i.checked).length,
      total: items.length,
    };
  }, [guide]);

  const masteredCards = useMemo(() => {
    const cards = guide?.flashcards || [];
    return {
      mastered: cards.filter((c) => c.status === 'mastered').length,
      total: cards.length,
    };
  }, [guide]);

  const handleGenerate = () => {
    onGenerateGuide(config);
    setConfigOpen(false);
    setCardIndex(0);
    setCardFlipped(false);
  };

  const handleCopyMarkdown = async () => {
    if (!guide) return;
    try {
      await navigator.clipboard.writeText(studyGuideToMarkdown(guide));
      onToast('Study guide copied as Markdown!', 'success');
    } catch {
      onToast('Could not copy to clipboard.', 'error');
    }
  };

  const handleDownloadMarkdown = () => {
    if (!guide) return;
    const md = studyGuideToMarkdown(guide);
    const blob = new Blob([md], { type: 'text/markdown;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${tab.name.replace(/\.[^.]+$/, '')}_StudyGuide.md`;
    a.click();
    URL.revokeObjectURL(url);
    onToast('Downloaded study guide (.md)!', 'success');
  };

  const jumpTo = (id: string) => {
    const el = document.getElementById(id);
    if (el) el.scrollIntoView({ behavior: 'smooth', block: 'start' });
  };

  // Generating Spinner State
  if (generating) {
    return (
      <div className="flex flex-1 flex-col items-center justify-center bg-[#f4f6fa] p-8 dark:bg-[#11161d]">
        <div className="w-full max-w-md rounded-3xl border border-sky-200/80 bg-white p-10 text-center shadow-lg dark:border-sky-500/25 dark:bg-[#1e2530]">
          <div className="mx-auto mb-4 flex h-14 w-14 items-center justify-center rounded-2xl bg-gradient-to-br from-sky-500 to-indigo-600 text-white shadow-lg shadow-sky-500/30">
            <Loader2 className="h-7 w-7 animate-spin" />
          </div>
          <h2 className="text-lg font-bold text-slate-900 dark:text-white">
            Building your study guide...
          </h2>
          <p className="mt-2 text-[13.5px] leading-relaxed text-slate-600 dark:text-slate-300">
            AI is synthesizing <span className="font-semibold">{tab.name}</span> into clear lessons,
            worked examples, key terms, flashcards, and an exam readiness checklist.
          </p>
        </div>
      </div>
    );
  }

  // Setup / Generator View
  if (!guide || configOpen) {
    return (
      <div className="flex-1 overflow-auto bg-[#f4f6fa] px-6 py-8 dark:bg-[#11161d]">
        <div className={`mx-auto ${showSourcePdf ? 'max-w-2xl' : 'max-w-4xl'}`}>
          <div className="rounded-3xl border border-slate-200/90 bg-white p-6 shadow-sm dark:border-slate-700/80 dark:bg-[#1e2530] sm:p-8">
            <div className="flex flex-wrap items-start justify-between gap-4">
              <div className="flex items-start gap-3.5">
                <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-gradient-to-br from-sky-500 to-indigo-600 text-white shadow-md shadow-sky-500/25">
                  <BookOpen className="h-6 w-6" />
                </div>
                <div>
                  <h1 className="text-xl font-bold tracking-tight text-slate-900 dark:text-white">
                    AI Study Guide Builder
                  </h1>
                  <p className="mt-0.5 text-[13.5px] text-slate-500 dark:text-slate-400">
                    Turn <span className="font-semibold text-slate-700 dark:text-slate-200">{tab.name}</span> into structured exam prep &amp; learning material.
                  </p>
                </div>
              </div>

              {guide && (
                <button
                  type="button"
                  onClick={() => setConfigOpen(false)}
                  className="rounded-xl border border-slate-200 px-3 py-1.5 text-[12.5px] font-medium text-slate-600 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800"
                >
                  Back to study guide
                </button>
              )}
            </div>

            {!aiConnected && (
              <div className="mt-5 flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-amber-300/70 bg-amber-50/90 px-4 py-3 text-[12.5px] text-amber-900 dark:border-amber-500/30 dark:bg-amber-500/10 dark:text-amber-200">
                <div className="flex items-center gap-2">
                  <KeyRound className="h-4 w-4 shrink-0" />
                  <span>
                    {tab.kind === 'sample'
                      ? 'Preview mode ready for sample tabs! Add a Gemini API key to convert any uploaded exam PDF.'
                      : 'Connect your Gemini API key to turn this uploaded document into a full study guide.'}
                  </span>
                </div>
                <button
                  type="button"
                  onClick={onOpenSettings}
                  className="shrink-0 rounded-lg bg-amber-600 px-3 py-1 text-[12px] font-semibold text-white hover:bg-amber-700"
                >
                  Connect AI
                </button>
              </div>
            )}

            {/* Style Picker */}
            <div className="mt-6">
              <label className="mb-2.5 block text-[12px] font-semibold uppercase tracking-wide text-slate-500 dark:text-slate-400">
                Choose Learning Format
              </label>
              <div className="grid gap-3 sm:grid-cols-2">
                {STYLE_CARDS.map((card) => {
                  const Icon = card.icon;
                  const active = config.style === card.id;
                  return (
                    <button
                      key={card.id}
                      type="button"
                      onClick={() => setConfig({ ...config, style: card.id })}
                      className={`flex items-start gap-3 rounded-2xl border-[1.5px] p-4 text-left transition ${
                        active
                          ? 'border-sky-500 bg-sky-50/80 shadow-sm dark:border-sky-400 dark:bg-sky-500/15'
                          : 'border-slate-200 hover:border-slate-300 hover:bg-slate-50 dark:border-slate-700 dark:hover:bg-slate-800/70'
                      }`}
                    >
                      <div
                        className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-xl ${
                          active
                            ? 'bg-sky-600 text-white'
                            : 'bg-slate-100 text-slate-500 dark:bg-slate-800 dark:text-slate-300'
                        }`}
                      >
                        <Icon className="h-4.5 w-4.5 h-[18px] w-[18px]" />
                      </div>
                      <div>
                        <p className="text-[13.5px] font-bold text-slate-900 dark:text-white">
                          {card.title}
                        </p>
                        <p className="mt-0.5 text-[12px] leading-snug text-slate-500 dark:text-slate-400">
                          {card.desc}
                        </p>
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Focus + Language */}
            <div className="mt-5 grid gap-4 sm:grid-cols-3">
              <div className="sm:col-span-2">
                <label className="mb-1.5 block text-[12px] font-semibold uppercase tracking-wide text-slate-500 dark:text-slate-400">
                  Exam Goal / Custom Focus <span className="font-normal normal-case">(optional)</span>
                </label>
                <input
                  type="text"
                  value={config.focusPrompt}
                  onChange={(e) => setConfig({ ...config, focusPrompt: e.target.value })}
                  placeholder="e.g., Midterm tomorrow — emphasize definitions, comparisons & worked examples"
                  className="w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-[13px] text-slate-900 outline-none focus:border-sky-500 focus:ring-2 focus:ring-sky-500/20 dark:border-slate-600 dark:bg-slate-900 dark:text-slate-100"
                />
              </div>

              <div>
                <label className="mb-1.5 block text-[12px] font-semibold uppercase tracking-wide text-slate-500 dark:text-slate-400">
                  Language
                </label>
                <select
                  value={config.language}
                  onChange={(e) => setConfig({ ...config, language: e.target.value })}
                  className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2.5 text-[13px] text-slate-900 outline-none focus:border-sky-500 dark:border-slate-600 dark:bg-slate-900 dark:text-slate-100"
                >
                  {LANGUAGES.map((l) => (
                    <option key={l.id} value={l.id}>
                      {l.label}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div className="mt-7 flex flex-wrap items-center justify-between gap-3 border-t border-slate-200 pt-5 dark:border-slate-700/80">
              <div className="flex items-center gap-2 text-[12px] text-slate-500 dark:text-slate-400">
                <FileText className="h-4 w-4" />
                <span>
                  Source: {tab.pageCount} page{tab.pageCount === 1 ? '' : 's'}
                </span>
              </div>

              <div className="flex items-center gap-2.5">
                <button
                  type="button"
                  onClick={onSwitchToQuiz}
                  className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3.5 py-2.5 text-[13px] font-medium text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700"
                >
                  <Sparkles className="h-4 w-4 text-indigo-500" />
                  Make Quiz Instead
                </button>
                <button
                  type="button"
                  onClick={handleGenerate}
                  className="inline-flex items-center gap-2 rounded-xl bg-gradient-to-r from-sky-600 to-indigo-600 px-6 py-2.5 text-[13.5px] font-semibold text-white shadow-md shadow-sky-500/25 transition hover:from-sky-500 hover:to-indigo-500 active:scale-[0.98]"
                >
                  <BookOpen className="h-4 w-4" />
                  Build Study Guide
                </button>
              </div>
            </div>
          </div>
        </div>
      </div>
    );
  }

  const safeCardIdx =
    guide.flashcards.length > 0 ? Math.min(cardIndex, guide.flashcards.length - 1) : 0;
  const activeCard = guide.flashcards[safeCardIdx];

  return (
    <div className="print-flow flex flex-1 overflow-hidden bg-[#f4f6fa] dark:bg-[#11161d]">
      {/* Left Sticky Contents Sidebar (hidden when split-with-PDF or printing) */}
      {!showSourcePdf && (
        <aside className="no-print hidden w-60 shrink-0 overflow-y-auto border-r border-slate-200/80 bg-white/70 px-4 py-6 dark:border-slate-800 dark:bg-[#171d26] lg:block">
          <div className="mb-3 flex items-center gap-2 text-[11px] font-bold uppercase tracking-wider text-slate-400">
            <BookOpen className="h-3.5 w-3.5" />
            <span>Study Guide Outline</span>
          </div>
          <nav className="space-y-1 text-[12.5px]">
            <button
              type="button"
              onClick={() => jumpTo('sg-overview')}
              className="block w-full rounded-lg px-2.5 py-1.5 text-left font-medium text-slate-600 hover:bg-slate-100 hover:text-slate-900 dark:text-slate-300 dark:hover:bg-slate-800"
            >
              Overview &amp; Takeaways
            </button>

            <div className="py-1">
              {guide.sections.map((sec, idx) => (
                <button
                  key={sec.id}
                  type="button"
                  onClick={() => jumpTo(`sg-${sec.id}`)}
                  className="block w-full truncate rounded-lg px-2.5 py-1.5 text-left text-slate-600 hover:bg-slate-100 hover:text-slate-900 dark:text-slate-400 dark:hover:bg-slate-800 dark:hover:text-slate-100"
                  title={sec.title}
                >
                  {idx + 1}. {sec.title}
                </button>
              ))}
            </div>

            {guide.formulas.length > 0 && (
              <button
                type="button"
                onClick={() => jumpTo('sg-formulas')}
                className="block w-full rounded-lg px-2.5 py-1.5 text-left font-medium text-slate-600 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-800"
              >
                Formulas &amp; Rules ({guide.formulas.length})
              </button>
            )}
            {guide.keyTerms.length > 0 && (
              <button
                type="button"
                onClick={() => jumpTo('sg-terms')}
                className="block w-full rounded-lg px-2.5 py-1.5 text-left font-medium text-slate-600 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-800"
              >
                Key Terms ({guide.keyTerms.length})
              </button>
            )}
            {guide.flashcards.length > 0 && (
              <button
                type="button"
                onClick={() => jumpTo('sg-flashcards')}
                className="flex w-full items-center justify-between rounded-lg px-2.5 py-1.5 text-left font-medium text-slate-600 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-800"
              >
                <span>Flashcards</span>
                <span className="text-[11px] font-semibold text-sky-600 dark:text-sky-400">
                  {masteredCards.mastered}/{masteredCards.total}
                </span>
              </button>
            )}
            {guide.checklist.length > 0 && (
              <button
                type="button"
                onClick={() => jumpTo('sg-checklist')}
                className="flex w-full items-center justify-between rounded-lg px-2.5 py-1.5 text-left font-medium text-slate-600 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-800"
              >
                <span>Exam Checklist</span>
                <span className="text-[11px] font-semibold text-emerald-600 dark:text-emerald-400">
                  {checklistDone.done}/{checklistDone.total}
                </span>
              </button>
            )}
          </nav>

          {/* Compact progress meter */}
          {checklistDone.total > 0 && (
            <div className="mt-6 rounded-xl border border-slate-200/80 bg-white p-3 dark:border-slate-700/70 dark:bg-slate-900/50">
              <div className="mb-1.5 flex items-center justify-between text-[11px] font-semibold">
                <span className="text-slate-500 dark:text-slate-400">Exam Readiness</span>
                <span className="text-emerald-600 dark:text-emerald-400">
                  {Math.round((checklistDone.done / checklistDone.total) * 100)}%
                </span>
              </div>
              <div className="h-1.5 w-full overflow-hidden rounded-full bg-slate-100 dark:bg-slate-800">
                <div
                  className="h-full rounded-full bg-emerald-500 transition-all duration-300"
                  style={{ width: `${(checklistDone.done / checklistDone.total) * 100}%` }}
                />
              </div>
            </div>
          )}
        </aside>
      )}

      {/* Main Study Guide Reader */}
      <div className="print-flow flex-1 overflow-auto px-5 py-6 sm:px-8">
        <div className="mx-auto max-w-4xl space-y-6 pb-20">
          {/* Sample Preview Notice */}
          {guide.isSamplePreview && (
            <div className="no-print flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-amber-300/70 bg-amber-50 px-4 py-2.5 text-[12.5px] text-amber-900 dark:border-amber-500/30 dark:bg-amber-500/10 dark:text-amber-200">
              <div className="flex items-center gap-2">
                <AlertTriangle className="h-4 w-4 shrink-0" />
                <span>
                  Showing a <strong>sample study guide preview</strong>. Add your Gemini API key to generate custom study guides from any real exam PDF.
                </span>
              </div>
              <button
                type="button"
                onClick={onOpenSettings}
                className="rounded-lg bg-amber-600 px-2.5 py-1 text-[11.5px] font-semibold text-white hover:bg-amber-700"
              >
                Add API Key
              </button>
            </div>
          )}

          {/* Hero Card */}
          <header
            id="sg-overview"
            className="print-break-inside-avoid rounded-3xl border border-slate-200/90 bg-white p-6 shadow-sm dark:border-slate-700/80 dark:bg-[#1e2530] sm:p-8"
          >
            <div className="flex flex-wrap items-start justify-between gap-4">
              <div>
                <div className="mb-2 flex flex-wrap items-center gap-2">
                  <span className="inline-flex items-center gap-1 rounded-full bg-sky-50 px-2.5 py-0.5 text-[11px] font-semibold text-sky-700 dark:bg-sky-500/15 dark:text-sky-300">
                    <GraduationCap className="h-3.5 w-3.5" />
                    {guide.generatedBy === 'sample' ? 'Sample Preview' : 'AI Study Guide'}
                  </span>
                  <span className="inline-flex items-center gap-1 text-[11.5px] font-medium text-slate-400">
                    <Clock className="h-3 w-3" />~{guide.estimatedMinutes} min study
                  </span>
                  <span className="text-[11.5px] text-slate-400">• {tab.name}</span>
                </div>
                <h1 className="text-2xl font-bold tracking-tight text-slate-900 dark:text-white sm:text-[28px]">
                  {guide.title}
                </h1>
                <p className="mt-1 text-[14px] text-slate-500 dark:text-slate-400">
                  {guide.subtitle}
                </p>
              </div>

              <div className="no-print flex flex-wrap items-center gap-1.5">
                <button
                  type="button"
                  onClick={handleCopyMarkdown}
                  title="Copy as Markdown"
                  className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-2.5 py-1.5 text-[12px] font-medium text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200"
                >
                  <Copy className="h-3.5 w-3.5" />
                  Copy
                </button>
                <button
                  type="button"
                  onClick={handleDownloadMarkdown}
                  title="Download Markdown file"
                  className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-2.5 py-1.5 text-[12px] font-medium text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200"
                >
                  <Download className="h-3.5 w-3.5" />
                  .md
                </button>
                <button
                  type="button"
                  onClick={() => window.print()}
                  title="Print or Save as PDF"
                  className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-2.5 py-1.5 text-[12px] font-medium text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200"
                >
                  <Printer className="h-3.5 w-3.5" />
                  PDF
                </button>
                <button
                  type="button"
                  onClick={() => setConfigOpen(true)}
                  className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-2.5 py-1.5 text-[12px] font-medium text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200"
                >
                  <Settings2 className="h-3.5 w-3.5" />
                  Rebuild
                </button>
                <button
                  type="button"
                  onClick={onSwitchToQuiz}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-gradient-to-r from-indigo-600 to-violet-600 px-3 py-1.5 text-[12px] font-semibold text-white shadow-sm hover:from-indigo-500 hover:to-violet-500"
                >
                  <Sparkles className="h-3.5 w-3.5" />
                  Quiz Me
                </button>
              </div>
            </div>

            <p className="mt-5 text-[14.5px] leading-relaxed text-slate-700 dark:text-slate-200">
              {guide.overview}
            </p>

            {guide.keyTakeaways.length > 0 && (
              <div className="mt-5 rounded-2xl border border-sky-200/70 bg-sky-50/60 p-4 dark:border-sky-500/20 dark:bg-sky-500/10">
                <h2 className="mb-2.5 text-[12px] font-bold uppercase tracking-wider text-sky-800 dark:text-sky-300">
                  High-Yield Takeaways
                </h2>
                <ul className="space-y-1.5">
                  {guide.keyTakeaways.map((item, i) => (
                    <li
                      key={i}
                      className="flex items-start gap-2 text-[13.5px] leading-snug text-slate-800 dark:text-slate-100"
                    >
                      <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-sky-600 dark:text-sky-400" />
                      <span>{item}</span>
                    </li>
                  ))}
                </ul>
              </div>
            )}
          </header>

          {/* Study Sections */}
          {guide.sections.map((sec, idx) => (
            <section
              key={sec.id}
              id={`sg-${sec.id}`}
              className="print-break-inside-avoid rounded-2xl border border-slate-200/90 bg-white p-6 shadow-sm dark:border-slate-700/80 dark:bg-[#1e2530]"
            >
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 pb-3 dark:border-slate-700/70">
                <div className="flex items-center gap-2.5">
                  <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-xl bg-sky-600 text-[12.5px] font-bold text-white">
                    {idx + 1}
                  </span>
                  <h2 className="text-lg font-bold tracking-tight text-slate-900 dark:text-white">
                    {sec.title}
                  </h2>
                </div>
                {sec.sourceRef && (
                  <span className="rounded-full bg-slate-100 px-2.5 py-0.5 text-[11px] font-medium text-slate-500 dark:bg-slate-800 dark:text-slate-400">
                    {sec.sourceRef}
                  </span>
                )}
              </div>

              {sec.summary && (
                <p className="mt-3 text-[13.5px] font-semibold text-sky-700 dark:text-sky-300">
                  {sec.summary}
                </p>
              )}

              {sec.explanation && (
                <p className="mt-2.5 text-[14px] leading-relaxed text-slate-700 dark:text-slate-200">
                  {sec.explanation}
                </p>
              )}

              {sec.keyPoints.length > 0 && (
                <ul className="mt-3.5 space-y-1.5 pl-1">
                  {sec.keyPoints.map((kp, ki) => (
                    <li
                      key={ki}
                      className="flex items-start gap-2.5 text-[13.5px] text-slate-700 dark:text-slate-200"
                    >
                      <span className="mt-2 h-1.5 w-1.5 shrink-0 rounded-full bg-sky-500" />
                      <span className="leading-snug">{kp}</span>
                    </li>
                  ))}
                </ul>
              )}

              {sec.comparisonRows && sec.comparisonRows.length > 0 && (
                <div className="mt-4 overflow-hidden rounded-xl border border-slate-200 dark:border-slate-700">
                  <table className="w-full text-left text-[13px]">
                    <thead className="bg-slate-50 text-[11px] uppercase tracking-wider text-slate-500 dark:bg-slate-800/80 dark:text-slate-400">
                      <tr>
                        <th className="px-3.5 py-2 font-semibold">Aspect</th>
                        <th className="px-3.5 py-2 font-semibold">Key Detail</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100 dark:divide-slate-700/70">
                      {sec.comparisonRows.map((row, ri) => (
                        <tr key={ri}>
                          <td className="px-3.5 py-2 font-semibold text-slate-900 dark:text-slate-100">
                            {row.aspect}
                          </td>
                          <td className="px-3.5 py-2 text-slate-700 dark:text-slate-300">
                            {row.detail}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}

              {/* Callout boxes */}
              <div className="mt-4 space-y-2.5">
                {sec.example && (
                  <div className="rounded-xl border border-indigo-200/70 bg-indigo-50/70 px-4 py-3 text-[13px] text-indigo-950 dark:border-indigo-500/20 dark:bg-indigo-500/10 dark:text-indigo-200">
                    <span className="font-bold">Worked Example: </span>
                    <span>{sec.example}</span>
                  </div>
                )}
                {sec.examTip && (
                  <div className="flex items-start gap-2 rounded-xl border border-amber-200/70 bg-amber-50/80 px-4 py-3 text-[13px] text-amber-900 dark:border-amber-500/20 dark:bg-amber-500/10 dark:text-amber-200">
                    <Lightbulb className="mt-0.5 h-4 w-4 shrink-0 text-amber-600 dark:text-amber-400" />
                    <div>
                      <span className="font-bold">Exam Tip: </span>
                      <span>{sec.examTip}</span>
                    </div>
                  </div>
                )}
                {sec.commonMistake && (
                  <div className="flex items-start gap-2 rounded-xl border border-rose-200/70 bg-rose-50/75 px-4 py-3 text-[13px] text-rose-900 dark:border-rose-500/20 dark:bg-rose-500/10 dark:text-rose-200">
                    <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-rose-600 dark:text-rose-400" />
                    <div>
                      <span className="font-bold">Common Mistake: </span>
                      <span>{sec.commonMistake}</span>
                    </div>
                  </div>
                )}
              </div>
            </section>
          ))}

          {/* Formulas & Core Rules */}
          {guide.formulas.length > 0 && (
            <section
              id="sg-formulas"
              className="print-break-inside-avoid rounded-2xl border border-slate-200/90 bg-white p-6 shadow-sm dark:border-slate-700/80 dark:bg-[#1e2530]"
            >
              <div className="mb-4 flex items-center gap-2">
                <Calculator className="h-5 w-5 text-indigo-600 dark:text-indigo-400" />
                <h2 className="text-lg font-bold text-slate-900 dark:text-white">
                  Formulas &amp; Core Rules
                </h2>
              </div>
              <div className="grid gap-3 sm:grid-cols-2">
                {guide.formulas.map((f, i) => (
                  <div
                    key={i}
                    className="rounded-xl border border-indigo-100 bg-indigo-50/50 p-4 dark:border-indigo-500/20 dark:bg-indigo-500/5"
                  >
                    <p className="text-[12px] font-bold uppercase tracking-wide text-indigo-700 dark:text-indigo-300">
                      {f.name}
                    </p>
                    <p className="mt-1.5 rounded-lg bg-white px-3 py-2 font-mono text-[13.5px] font-semibold text-slate-900 shadow-sm dark:bg-slate-900 dark:text-white">
                      {f.expression}
                    </p>
                    <p className="mt-2 text-[12.5px] text-slate-600 dark:text-slate-300">
                      {f.whenToUse}
                    </p>
                  </div>
                ))}
              </div>
            </section>
          )}

          {/* Key Terms Glossary */}
          {guide.keyTerms.length > 0 && (
            <section
              id="sg-terms"
              className="rounded-2xl border border-slate-200/90 bg-white p-6 shadow-sm dark:border-slate-700/80 dark:bg-[#1e2530]"
            >
              <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
                <h2 className="text-lg font-bold text-slate-900 dark:text-white">
                  Key Terms &amp; Definitions
                </h2>
                <div className="no-print relative w-full sm:w-56">
                  <Search className="absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
                  <input
                    type="text"
                    value={termQuery}
                    onChange={(e) => setTermQuery(e.target.value)}
                    placeholder="Filter terms..."
                    className="w-full rounded-xl border border-slate-200 bg-slate-50 py-1.5 pl-8 pr-3 text-[12.5px] text-slate-800 outline-none focus:border-sky-500 focus:bg-white dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
                  />
                </div>
              </div>
              <div className="grid gap-3 sm:grid-cols-2">
                {filteredTerms.map((t, i) => (
                  <div
                    key={i}
                    className="print-break-inside-avoid rounded-xl border border-slate-200/80 bg-slate-50/60 p-3.5 dark:border-slate-700/70 dark:bg-slate-800/50"
                  >
                    <p className="text-[13.5px] font-bold text-slate-900 dark:text-white">
                      {t.term}
                    </p>
                    <p className="mt-1 text-[13px] leading-snug text-slate-600 dark:text-slate-300">
                      {t.definition}
                    </p>
                    {t.example && (
                      <p className="mt-1.5 text-[12px] italic text-slate-500 dark:text-slate-400">
                        e.g., {t.example}
                      </p>
                    )}
                  </div>
                ))}
              </div>
            </section>
          )}

          {/* Interactive Flip Flashcards */}
          {guide.flashcards.length > 0 && activeCard && (
            <section
              id="sg-flashcards"
              className="no-print rounded-2xl border border-slate-200/90 bg-white p-6 shadow-sm dark:border-slate-700/80 dark:bg-[#1e2530]"
            >
              <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h2 className="text-lg font-bold text-slate-900 dark:text-white">
                    Active Recall Flashcards
                  </h2>
                  <p className="text-[12.5px] text-slate-500 dark:text-slate-400">
                    Click the card to flip • {masteredCards.mastered} of {masteredCards.total} mastered
                  </p>
                </div>
                <span className="rounded-full bg-slate-100 px-3 py-1 text-[12px] font-semibold tabular-nums text-slate-700 dark:bg-slate-800 dark:text-slate-200">
                  Card {safeCardIdx + 1} / {guide.flashcards.length}
                </span>
              </div>

              {/* 3D Flip Card */}
              <div
                onClick={() => setCardFlipped((f) => !f)}
                className="perspective-1000 mx-auto h-52 max-w-xl cursor-pointer select-none"
              >
                <div
                  className={`transform-style-3d relative h-full w-full transition-transform duration-500 ${
                    cardFlipped ? 'rotate-y-180' : ''
                  }`}
                >
                  {/* Front */}
                  <div className="backface-hidden absolute inset-0 flex flex-col items-center justify-center rounded-2xl border-2 border-indigo-200 bg-gradient-to-br from-indigo-50 via-white to-sky-50 p-6 text-center shadow-md dark:border-indigo-500/40 dark:from-indigo-950/60 dark:via-[#222a38] dark:to-sky-950/50">
                    <span className="mb-2 text-[10.5px] font-bold uppercase tracking-widest text-indigo-500">
                      Prompt
                    </span>
                    <p className="text-lg font-bold leading-snug text-slate-900 dark:text-white">
                      {activeCard.front}
                    </p>
                    <span className="mt-4 inline-flex items-center gap-1 text-[11.5px] text-slate-400">
                      <RotateCw className="h-3 w-3" />
                      Tap to reveal answer
                    </span>
                  </div>

                  {/* Back */}
                  <div className="backface-hidden rotate-y-180 absolute inset-0 flex flex-col items-center justify-center rounded-2xl border-2 border-emerald-300 bg-gradient-to-br from-emerald-50 via-white to-teal-50 p-6 text-center shadow-md dark:border-emerald-500/40 dark:from-emerald-950/60 dark:via-[#222a38] dark:to-teal-950/50">
                    <span className="mb-2 text-[10.5px] font-bold uppercase tracking-widest text-emerald-600 dark:text-emerald-400">
                      Answer
                    </span>
                    <p className="text-[16px] font-semibold leading-relaxed text-slate-900 dark:text-white">
                      {activeCard.back}
                    </p>
                  </div>
                </div>
              </div>

              {/* Flashcard Controls */}
              <div className="mx-auto mt-4 flex max-w-xl flex-wrap items-center justify-between gap-2">
                <button
                  type="button"
                  onClick={() => {
                    setCardFlipped(false);
                    setCardIndex((i) => (i - 1 + guide.flashcards.length) % guide.flashcards.length);
                  }}
                  className="inline-flex items-center gap-1 rounded-xl border border-slate-200 px-3 py-1.5 text-[12.5px] font-medium text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-200 dark:hover:bg-slate-800"
                >
                  <ChevronLeft className="h-4 w-4" />
                  Prev
                </button>

                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      onUpdateGuide((g) => ({
                        ...g,
                        flashcards: g.flashcards.map((c, ci) =>
                          ci === safeCardIdx ? { ...c, status: 'review' } : c
                        ),
                      }));
                      setCardFlipped(false);
                      setCardIndex((i) => (i + 1) % guide.flashcards.length);
                    }}
                    className="rounded-xl bg-amber-100 px-3 py-1.5 text-[12px] font-semibold text-amber-800 hover:bg-amber-200 dark:bg-amber-500/20 dark:text-amber-300"
                  >
                    Review Again
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      onUpdateGuide((g) => ({
                        ...g,
                        flashcards: g.flashcards.map((c, ci) =>
                          ci === safeCardIdx ? { ...c, status: 'mastered' } : c
                        ),
                      }));
                      setCardFlipped(false);
                      setCardIndex((i) => (i + 1) % guide.flashcards.length);
                    }}
                    className="inline-flex items-center gap-1 rounded-xl bg-emerald-600 px-3 py-1.5 text-[12px] font-semibold text-white hover:bg-emerald-700"
                  >
                    <Check className="h-3.5 w-3.5" strokeWidth={2.8} />
                    Got It
                  </button>
                </div>

                <button
                  type="button"
                  onClick={() => {
                    setCardFlipped(false);
                    setCardIndex((i) => (i + 1) % guide.flashcards.length);
                  }}
                  className="inline-flex items-center gap-1 rounded-xl border border-slate-200 px-3 py-1.5 text-[12.5px] font-medium text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-200 dark:hover:bg-slate-800"
                >
                  Next
                  <ChevronRight className="h-4 w-4" />
                </button>
              </div>
            </section>
          )}

          {/* Exam Readiness Checklist */}
          {guide.checklist.length > 0 && (
            <section
              id="sg-checklist"
              className="print-break-inside-avoid rounded-2xl border border-slate-200/90 bg-white p-6 shadow-sm dark:border-slate-700/80 dark:bg-[#1e2530]"
            >
              <div className="mb-3 flex items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <ListChecks className="h-5 w-5 text-emerald-600 dark:text-emerald-400" />
                  <h2 className="text-lg font-bold text-slate-900 dark:text-white">
                    Exam Readiness Checklist
                  </h2>
                </div>
                <span className="text-[12.5px] font-semibold text-emerald-600 dark:text-emerald-400">
                  {checklistDone.done}/{checklistDone.total} ready
                </span>
              </div>
              <div className="space-y-2">
                {guide.checklist.map((item) => (
                  <label
                    key={item.id}
                    className={`flex cursor-pointer items-center gap-3 rounded-xl border px-3.5 py-2.5 text-[13.5px] transition ${
                      item.checked
                        ? 'border-emerald-200 bg-emerald-50/70 text-emerald-900 line-through opacity-85 dark:border-emerald-500/30 dark:bg-emerald-500/10 dark:text-emerald-200'
                        : 'border-slate-200 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-200 dark:hover:bg-slate-800/60'
                    }`}
                  >
                    <input
                      type="checkbox"
                      checked={!!item.checked}
                      onChange={() =>
                        onUpdateGuide((g) => ({
                          ...g,
                          checklist: g.checklist.map((c) =>
                            c.id === item.id ? { ...c, checked: !c.checked } : c
                          ),
                        }))
                      }
                      className="h-4 w-4 rounded accent-emerald-600"
                    />
                    <span>{item.text}</span>
                  </label>
                ))}
              </div>
            </section>
          )}
        </div>
      </div>
    </div>
  );
};
