import React, { useMemo, useState } from 'react';
import {
  Sparkles,
  Check,
  X,
  Minus,
  Loader2,
  Lightbulb,
  RotateCcw,
  BookOpen,
  FileText,
  Settings2,
  Award,
  KeyRound,
  AlertTriangle,
  RefreshCw,
} from 'lucide-react';
import type {
  DocumentTab,
  GeneratedQuiz,
  QuizConfig,
  QuizDifficulty,
  QuizQuestion,
  QuizQuestionType,
} from '../types';

interface QuizModeViewProps {
  tab: DocumentTab;
  quiz: GeneratedQuiz | null;
  generating: boolean;
  aiConnected: boolean;
  showSourcePdf: boolean;
  onGenerateQuiz: (config: QuizConfig) => void;
  onAnswerChange: (questionId: string, value: string) => void;
  onCheckQuestion: (questionId: string) => void;
  onCheckAll: () => void;
  onRetryMissed: () => void;
  onResetQuiz: () => void;
  onSwitchToStudy: () => void;
  onOpenSettings: () => void;
}

const DEFAULT_CONFIG: QuizConfig = {
  count: 8,
  difficulty: 'mixed',
  types: ['mcq', 'short', 'fill_blank', 'true_false'],
  focusPrompt: '',
  language: 'auto',
};

const TYPE_OPTIONS: Array<{ id: QuizQuestionType; label: string }> = [
  { id: 'mcq', label: 'Multiple Choice' },
  { id: 'true_false', label: 'True / False' },
  { id: 'fill_blank', label: 'Fill in the Blank' },
  { id: 'short', label: 'Short Answer' },
];

const DIFF_OPTIONS: Array<{ id: QuizDifficulty; label: string }> = [
  { id: 'easy', label: 'Easy' },
  { id: 'medium', label: 'Medium' },
  { id: 'hard', label: 'Hard' },
  { id: 'mixed', label: 'Mixed' },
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

export const QuizModeView: React.FC<QuizModeViewProps> = ({
  tab,
  quiz,
  generating,
  aiConnected,
  showSourcePdf,
  onGenerateQuiz,
  onAnswerChange,
  onCheckQuestion,
  onCheckAll,
  onRetryMissed,
  onResetQuiz,
  onSwitchToStudy,
  onOpenSettings,
}) => {
  const [configOpen, setConfigOpen] = useState(!quiz);
  const [config, setConfig] = useState<QuizConfig>(() => quiz?.config || DEFAULT_CONFIG);
  const [openHints, setOpenHints] = useState<Record<string, boolean>>({});
  const [checkingAll, setCheckingAll] = useState(false);

  const stats = useMemo(() => {
    const qs = quiz?.questions || [];
    const total = qs.length;
    const answered = qs.filter((q) => (q.userAnswer || '').trim().length > 0).length;
    const graded = qs.filter((q) => q.grade).length;
    const correct = qs.filter((q) => q.grade?.verdict === 'correct').length;
    const partial = qs.filter((q) => q.grade?.verdict === 'partial').length;
    const incorrect = qs.filter((q) => q.grade?.verdict === 'incorrect').length;
    const pct = graded > 0 ? Math.round(((correct + partial * 0.5) / total) * 100) : 0;

    const weakTopics: Record<string, number> = {};
    for (const q of qs) {
      if (q.grade && q.grade.verdict !== 'correct') {
        weakTopics[q.topic] = (weakTopics[q.topic] || 0) + 1;
      }
    }

    return {
      total,
      answered,
      graded,
      correct,
      partial,
      incorrect,
      pct,
      weakTopics: Object.entries(weakTopics).sort((a, b) => b[1] - a[1]),
    };
  }, [quiz]);

  const toggleType = (id: QuizQuestionType) => {
    setConfig((prev) => {
      const exists = prev.types.includes(id);
      if (exists && prev.types.length === 1) return prev; // keep at least 1 type selected
      return {
        ...prev,
        types: exists ? prev.types.filter((t) => t !== id) : [...prev.types, id],
      };
    });
  };

  const handleGenerate = () => {
    onGenerateQuiz(config);
    setConfigOpen(false);
    setOpenHints({});
  };

  const handleCheckAllClick = async () => {
    setCheckingAll(true);
    try {
      await onCheckAll();
    } finally {
      setCheckingAll(false);
    }
  };

  const containerMax = showSourcePdf ? 'max-w-2xl' : 'max-w-4xl';

  // Loading state while AI analyzes the PDF
  if (generating) {
    return (
      <div className="flex flex-1 flex-col items-center justify-center bg-[#f4f6fa] p-8 dark:bg-[#11161d]">
        <div className="w-full max-w-md rounded-3xl border border-indigo-200/80 bg-white p-10 text-center shadow-lg dark:border-indigo-500/25 dark:bg-[#1e2530]">
          <div className="mx-auto mb-4 flex h-14 w-14 items-center justify-center rounded-2xl bg-gradient-to-br from-indigo-500 to-violet-600 text-white shadow-lg shadow-indigo-500/30">
            <Loader2 className="h-7 w-7 animate-spin" />
          </div>
          <h2 className="text-lg font-bold text-slate-900 dark:text-white">
            Analyzing {tab.name}...
          </h2>
          <p className="mt-2 text-[13.5px] leading-relaxed text-slate-600 dark:text-slate-300">
            AI is reading your document and crafting {config.count} tailored practice questions
            with hints, explanations, and answer keys.
          </p>
        </div>
      </div>
    );
  }

  // Setup / Generator View
  if (!quiz || configOpen) {
    return (
      <div className="flex-1 overflow-auto bg-[#f4f6fa] px-6 py-8 dark:bg-[#11161d]">
        <div className={`mx-auto ${containerMax}`}>
          <div className="rounded-3xl border border-slate-200/90 bg-white p-6 shadow-sm dark:border-slate-700/80 dark:bg-[#1e2530] sm:p-8">
            <div className="flex flex-wrap items-start justify-between gap-4">
              <div className="flex items-start gap-3.5">
                <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-gradient-to-br from-indigo-500 to-violet-600 text-white shadow-md shadow-indigo-500/25">
                  <Sparkles className="h-6 w-6" />
                </div>
                <div>
                  <h1 className="text-xl font-bold tracking-tight text-slate-900 dark:text-white">
                    AI Quiz Generator
                  </h1>
                  <p className="mt-0.5 text-[13.5px] text-slate-500 dark:text-slate-400">
                    Analyze <span className="font-semibold text-slate-700 dark:text-slate-200">{tab.name}</span> and build an interactive practice test.
                  </p>
                </div>
              </div>

              {quiz && (
                <button
                  type="button"
                  onClick={() => setConfigOpen(false)}
                  className="rounded-xl border border-slate-200 px-3 py-1.5 text-[12.5px] font-medium text-slate-600 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800"
                >
                  Back to quiz
                </button>
              )}
            </div>

            {!aiConnected && (
              <div className="mt-5 flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-amber-300/70 bg-amber-50/90 px-4 py-3 text-[12.5px] text-amber-900 dark:border-amber-500/30 dark:bg-amber-500/10 dark:text-amber-200">
                <div className="flex items-center gap-2">
                  <KeyRound className="h-4 w-4 shrink-0" />
                  <span>
                    {tab.kind === 'sample'
                      ? 'Preview mode available for sample tabs! Add a Gemini API key to analyze any uploaded PDF or DOC.'
                      : 'Connect your Gemini API key to generate AI questions from this uploaded document.'}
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

            <div className="mt-6 grid gap-5 sm:grid-cols-2">
              {/* Count */}
              <div>
                <label className="mb-2 block text-[12px] font-semibold uppercase tracking-wide text-slate-500 dark:text-slate-400">
                  Number of Questions
                </label>
                <div className="grid grid-cols-4 gap-2">
                  {[5, 8, 10, 15].map((n) => (
                    <button
                      key={n}
                      type="button"
                      onClick={() => setConfig({ ...config, count: n })}
                      className={`rounded-xl border py-2 text-[13.5px] font-semibold transition ${
                        config.count === n
                          ? 'border-indigo-500 bg-indigo-50 text-indigo-700 shadow-sm dark:border-indigo-400 dark:bg-indigo-500/15 dark:text-indigo-200'
                          : 'border-slate-200 text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800'
                      }`}
                    >
                      {n}
                    </button>
                  ))}
                </div>
              </div>

              {/* Difficulty */}
              <div>
                <label className="mb-2 block text-[12px] font-semibold uppercase tracking-wide text-slate-500 dark:text-slate-400">
                  Difficulty Level
                </label>
                <div className="grid grid-cols-4 gap-2">
                  {DIFF_OPTIONS.map((d) => (
                    <button
                      key={d.id}
                      type="button"
                      onClick={() => setConfig({ ...config, difficulty: d.id })}
                      className={`rounded-xl border py-2 text-[12.5px] font-semibold transition ${
                        config.difficulty === d.id
                          ? 'border-indigo-500 bg-indigo-50 text-indigo-700 shadow-sm dark:border-indigo-400 dark:bg-indigo-500/15 dark:text-indigo-200'
                          : 'border-slate-200 text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800'
                      }`}
                    >
                      {d.label}
                    </button>
                  ))}
                </div>
              </div>
            </div>

            {/* Question Types */}
            <div className="mt-5">
              <label className="mb-2 block text-[12px] font-semibold uppercase tracking-wide text-slate-500 dark:text-slate-400">
                Question Types
              </label>
              <div className="flex flex-wrap gap-2">
                {TYPE_OPTIONS.map((opt) => {
                  const active = config.types.includes(opt.id);
                  return (
                    <button
                      key={opt.id}
                      type="button"
                      onClick={() => toggleType(opt.id)}
                      className={`inline-flex items-center gap-1.5 rounded-xl border px-3.5 py-2 text-[12.5px] font-semibold transition ${
                        active
                          ? 'border-indigo-500 bg-indigo-600 text-white shadow-sm'
                          : 'border-slate-200 bg-white text-slate-600 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800/70 dark:text-slate-300'
                      }`}
                    >
                      {active && <Check className="h-3.5 w-3.5" strokeWidth={2.8} />}
                      {opt.label}
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Focus + Language */}
            <div className="mt-5 grid gap-4 sm:grid-cols-3">
              <div className="sm:col-span-2">
                <label className="mb-1.5 block text-[12px] font-semibold uppercase tracking-wide text-slate-500 dark:text-slate-400">
                  Focus / Exam Instructions <span className="font-normal normal-case">(optional)</span>
                </label>
                <input
                  type="text"
                  value={config.focusPrompt}
                  onChange={(e) => setConfig({ ...config, focusPrompt: e.target.value })}
                  placeholder="e.g., Focus on Chapter 2 formulas and tricky exam scenarios..."
                  className="w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-[13px] text-slate-900 outline-none focus:border-indigo-500 focus:ring-2 focus:ring-indigo-500/20 dark:border-slate-600 dark:bg-slate-900 dark:text-slate-100"
                />
              </div>

              <div>
                <label className="mb-1.5 block text-[12px] font-semibold uppercase tracking-wide text-slate-500 dark:text-slate-400">
                  Language
                </label>
                <select
                  value={config.language}
                  onChange={(e) => setConfig({ ...config, language: e.target.value })}
                  className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2.5 text-[13px] text-slate-900 outline-none focus:border-indigo-500 dark:border-slate-600 dark:bg-slate-900 dark:text-slate-100"
                >
                  {LANGUAGES.map((l) => (
                    <option key={l.id} value={l.id}>
                      {l.label}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            {/* Action Footer */}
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
                  onClick={onSwitchToStudy}
                  className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3.5 py-2.5 text-[13px] font-medium text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700"
                >
                  <BookOpen className="h-4 w-4 text-sky-600 dark:text-sky-400" />
                  Make Study Guide Instead
                </button>
                <button
                  type="button"
                  onClick={handleGenerate}
                  className="inline-flex items-center gap-2 rounded-xl bg-gradient-to-r from-indigo-600 to-violet-600 px-6 py-2.5 text-[13.5px] font-semibold text-white shadow-md shadow-indigo-500/25 transition hover:from-indigo-500 hover:to-violet-500 active:scale-[0.98]"
                >
                  <Sparkles className="h-4 w-4" />
                  Generate {config.count} Questions
                </button>
              </div>
            </div>
          </div>
        </div>
      </div>
    );
  }

  // Active Interactive Quiz Runner
  const allGraded = stats.graded === stats.total && stats.total > 0;

  return (
    <div className="flex-1 overflow-auto bg-[#f4f6fa] px-5 py-6 dark:bg-[#11161d]">
      <div className={`mx-auto ${containerMax} space-y-5 pb-16`}>
        {/* Sample Preview Banner */}
        {quiz.isSamplePreview && (
          <div className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-amber-300/70 bg-amber-50 px-4 py-2.5 text-[12.5px] text-amber-900 dark:border-amber-500/30 dark:bg-amber-500/10 dark:text-amber-200">
            <div className="flex items-center gap-2">
              <AlertTriangle className="h-4 w-4 shrink-0" />
              <span>
                Showing a <strong>built-in sample quiz</strong>. Add your Gemini API key to generate live custom quizzes from any uploaded PDF.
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

        {/* Quiz Header Card */}
        <div className="rounded-2xl border border-slate-200/90 bg-white p-5 shadow-sm dark:border-slate-700/80 dark:bg-[#1e2530]">
          <div className="flex flex-wrap items-start justify-between gap-4">
            <div className="min-w-0 flex-1">
              <div className="mb-1 flex flex-wrap items-center gap-2">
                <span className="inline-flex items-center gap-1 rounded-full bg-indigo-50 px-2.5 py-0.5 text-[11px] font-semibold text-indigo-700 dark:bg-indigo-500/15 dark:text-indigo-300">
                  <Sparkles className="h-3 w-3" />
                  {quiz.generatedBy === 'sample' ? 'Sample Preview' : 'AI Generated Quiz'}
                </span>
                <span className="text-[11.5px] text-slate-400">
                  {tab.name} • {stats.total} questions
                </span>
              </div>
              <h1 className="text-xl font-bold tracking-tight text-slate-900 dark:text-white">
                {quiz.title}
              </h1>
              <p className="mt-1 text-[13px] text-slate-500 dark:text-slate-400">{quiz.summary}</p>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => setConfigOpen(true)}
                className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 py-1.5 text-[12px] font-medium text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200"
              >
                <Settings2 className="h-3.5 w-3.5" />
                New Quiz
              </button>
              <button
                type="button"
                onClick={onResetQuiz}
                className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 py-1.5 text-[12px] font-medium text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200"
                title="Clear all answers and try again"
              >
                <RotateCcw className="h-3.5 w-3.5" />
                Reset
              </button>
              <button
                type="button"
                disabled={checkingAll || stats.answered === 0}
                onClick={handleCheckAllClick}
                className="inline-flex items-center gap-1.5 rounded-xl bg-gradient-to-r from-indigo-600 to-violet-600 px-4 py-1.5 text-[12.5px] font-semibold text-white shadow-sm hover:from-indigo-500 hover:to-violet-500 disabled:opacity-45"
              >
                {checkingAll ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                ) : (
                  <Check className="h-3.5 w-3.5" strokeWidth={2.8} />
                )}
                Check All
              </button>
            </div>
          </div>

          {/* Progress bar + live score pills */}
          <div className="mt-4 flex flex-wrap items-center gap-3">
            <div className="h-2 min-w-[160px] flex-1 overflow-hidden rounded-full bg-slate-100 dark:bg-slate-800">
              <div
                className="h-full rounded-full bg-gradient-to-r from-indigo-500 to-violet-500 transition-all duration-300"
                style={{ width: `${stats.total > 0 ? (stats.answered / stats.total) * 100 : 0}%` }}
              />
            </div>
            <span className="text-[12px] font-medium tabular-nums text-slate-500 dark:text-slate-400">
              {stats.answered}/{stats.total} answered
            </span>
            {stats.graded > 0 && (
              <div className="flex items-center gap-2 rounded-lg bg-slate-100 px-2.5 py-1 text-[12px] font-semibold dark:bg-slate-800">
                <span className="inline-flex items-center gap-0.5 text-emerald-600 dark:text-emerald-400">
                  <Check className="h-3.5 w-3.5" strokeWidth={3} />
                  {stats.correct}
                </span>
                <span className="inline-flex items-center gap-0.5 text-rose-600 dark:text-rose-400">
                  <X className="h-3.5 w-3.5" strokeWidth={3} />
                  {stats.incorrect}
                </span>
                {stats.partial > 0 && (
                  <span className="text-amber-600 dark:text-amber-400">~{stats.partial}</span>
                )}
              </div>
            )}
          </div>
        </div>

        {/* Summary Banner when all questions are graded */}
        {allGraded && (
          <div className="animate-fade-slide-up rounded-2xl border border-indigo-200 bg-gradient-to-br from-indigo-50 via-white to-violet-50 p-6 shadow-sm dark:border-indigo-500/30 dark:from-indigo-950/50 dark:via-[#1e2530] dark:to-violet-950/40">
            <div className="flex flex-wrap items-center justify-between gap-4">
              <div className="flex items-center gap-4">
                <div className="flex h-16 w-16 flex-col items-center justify-center rounded-2xl bg-gradient-to-br from-indigo-600 to-violet-600 text-white shadow-md">
                  <Award className="mb-0.5 h-5 w-5" />
                  <span className="text-[14px] font-bold leading-none">{stats.pct}%</span>
                </div>
                <div>
                  <h2 className="text-lg font-bold text-slate-900 dark:text-white">
                    {stats.pct >= 85
                      ? 'Outstanding work!'
                      : stats.pct >= 65
                        ? 'Solid progress — almost mastered!'
                        : 'Great practice run — review the missed topics below!'}
                  </h2>
                  <p className="text-[13px] text-slate-600 dark:text-slate-300">
                    {stats.correct} correct • {stats.partial} partial • {stats.incorrect} missed out of {stats.total} questions.
                  </p>
                </div>
              </div>

              <div className="flex flex-wrap gap-2">
                {stats.incorrect + stats.partial > 0 && (
                  <button
                    type="button"
                    onClick={onRetryMissed}
                    className="inline-flex items-center gap-1.5 rounded-xl bg-rose-600 px-3.5 py-2 text-[12.5px] font-semibold text-white hover:bg-rose-700"
                  >
                    <RefreshCw className="h-3.5 w-3.5" />
                    Retry Missed ({stats.incorrect + stats.partial})
                  </button>
                )}
                <button
                  type="button"
                  onClick={onSwitchToStudy}
                  className="inline-flex items-center gap-1.5 rounded-xl border border-indigo-200 bg-white px-3.5 py-2 text-[12.5px] font-semibold text-indigo-700 hover:bg-indigo-50 dark:border-indigo-500/30 dark:bg-slate-800 dark:text-indigo-300"
                >
                  <BookOpen className="h-3.5 w-3.5" />
                  Open Study Guide
                </button>
              </div>
            </div>

            {stats.weakTopics.length > 0 && (
              <div className="mt-4 flex flex-wrap items-center gap-2 border-t border-indigo-100 pt-3 dark:border-indigo-500/20">
                <span className="text-[11.5px] font-semibold uppercase tracking-wide text-slate-500 dark:text-slate-400">
                  Focus Next:
                </span>
                {stats.weakTopics.map(([topic, count]) => (
                  <span
                    key={topic}
                    className="rounded-full bg-rose-500/10 px-2.5 py-0.5 text-[11.5px] font-semibold text-rose-700 dark:bg-rose-400/15 dark:text-rose-300"
                  >
                    {topic} ({count})
                  </span>
                ))}
              </div>
            )}
          </div>
        )}

        {/* Question Cards */}
        <div className="space-y-4">
          {quiz.questions.map((q: QuizQuestion, index: number) => {
            const verdict = q.grade?.verdict;
            const diffBadge =
              q.difficulty === 'easy'
                ? 'bg-emerald-500/10 text-emerald-700 dark:text-emerald-300'
                : q.difficulty === 'hard'
                  ? 'bg-rose-500/10 text-rose-700 dark:text-rose-300'
                  : 'bg-amber-500/10 text-amber-700 dark:text-amber-300';

            const cardBorder =
              verdict === 'correct'
                ? 'border-emerald-300 dark:border-emerald-500/50'
                : verdict === 'incorrect'
                  ? 'border-rose-300 dark:border-rose-500/50'
                  : verdict === 'partial'
                    ? 'border-amber-300 dark:border-amber-500/50'
                    : 'border-slate-200/90 dark:border-slate-700/80';

            const isChoice = (q.type === 'mcq' || q.type === 'true_false') && q.options;

            return (
              <div
                key={q.id}
                className={`rounded-2xl border bg-white p-5 shadow-sm transition dark:bg-[#1e2530] ${cardBorder}`}
              >
                {/* Meta Row */}
                <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="flex h-6 w-6 items-center justify-center rounded-lg bg-slate-900 text-[11.5px] font-bold text-white dark:bg-indigo-500">
                      {index + 1}
                    </span>
                    <span className={`rounded-full px-2 py-0.5 text-[10.5px] font-bold uppercase ${diffBadge}`}>
                      {q.difficulty}
                    </span>
                    <span className="rounded-full bg-slate-100 px-2.5 py-0.5 text-[11px] font-medium text-slate-600 dark:bg-slate-800 dark:text-slate-300">
                      {q.topic}
                    </span>
                    {q.sourceRef && (
                      <span className="text-[11px] text-slate-400">• {q.sourceRef}</span>
                    )}
                  </div>

                  {/* Animated ✓ / ✗ Status Badge */}
                  <div className="flex items-center gap-2">
                    {q.hint && (
                      <button
                        type="button"
                        onClick={() => setOpenHints((prev) => ({ ...prev, [q.id]: !prev[q.id] }))}
                        className="inline-flex items-center gap-1 rounded-lg px-2 py-1 text-[11.5px] font-medium text-amber-600 hover:bg-amber-50 dark:text-amber-400 dark:hover:bg-amber-500/10"
                      >
                        <Lightbulb className="h-3.5 w-3.5" />
                        Hint
                      </button>
                    )}

                    {q.grading && (
                      <span className="flex h-7 w-7 items-center justify-center rounded-full bg-indigo-600 text-white">
                        <Loader2 className="h-3.5 w-3.5 animate-spin" />
                      </span>
                    )}
                    {!q.grading && verdict && (
                      <span
                        className={`animate-pop-in flex h-7 w-7 items-center justify-center rounded-full text-white shadow-sm ${
                          verdict === 'correct'
                            ? 'bg-emerald-500'
                            : verdict === 'partial'
                              ? 'bg-amber-500'
                              : 'bg-rose-500'
                        }`}
                      >
                        {verdict === 'correct' && <Check className="h-4 w-4" strokeWidth={3.4} />}
                        {verdict === 'incorrect' && <X className="h-4 w-4" strokeWidth={3.4} />}
                        {verdict === 'partial' && <Minus className="h-4 w-4" strokeWidth={3.4} />}
                      </span>
                    )}
                  </div>
                </div>

                {/* Question Text */}
                <p className="text-[15px] font-semibold leading-relaxed text-slate-900 dark:text-white">
                  {q.question}
                </p>

                {/* Hint Callout */}
                {openHints[q.id] && q.hint && (
                  <div className="animate-fade-slide-up mt-2.5 flex items-start gap-2 rounded-xl bg-amber-50 px-3.5 py-2 text-[12.5px] text-amber-800 dark:bg-amber-500/10 dark:text-amber-200">
                    <Lightbulb className="mt-0.5 h-3.5 w-3.5 shrink-0" />
                    <span>{q.hint}</span>
                  </div>
                )}

                {/* Answer Input Area */}
                <div className="mt-4">
                  {isChoice ? (
                    <div className={`grid gap-2.5 ${q.type === 'true_false' ? 'sm:grid-cols-2' : 'sm:grid-cols-2'}`}>
                      {q.options!.map((opt, oi) => {
                        const selected = (q.userAnswer || '') === opt;
                        const isCorrectOpt =
                          opt.toLowerCase() === q.correctAnswer.toLowerCase();

                        let optClass =
                          'border-slate-200 bg-slate-50/70 text-slate-800 hover:border-indigo-300 hover:bg-indigo-50/40 dark:border-slate-700 dark:bg-slate-800/60 dark:text-slate-100 dark:hover:border-indigo-500/50';

                        if (q.grade) {
                          if (isCorrectOpt) {
                            optClass =
                              'border-emerald-500 bg-emerald-50 text-emerald-900 dark:border-emerald-400 dark:bg-emerald-500/15 dark:text-emerald-200';
                          } else if (selected && !isCorrectOpt) {
                            optClass =
                              'border-rose-500 bg-rose-50 text-rose-900 dark:border-rose-400 dark:bg-rose-500/15 dark:text-rose-200';
                          } else {
                            optClass =
                              'border-slate-200/70 bg-slate-50/40 text-slate-400 dark:border-slate-800 dark:bg-slate-900/30 dark:text-slate-500';
                          }
                        } else if (selected) {
                          optClass =
                            'border-indigo-500 bg-indigo-50 text-indigo-900 ring-2 ring-indigo-500/15 dark:border-indigo-400 dark:bg-indigo-500/20 dark:text-indigo-100';
                        }

                        return (
                          <button
                            key={oi}
                            type="button"
                            onClick={() => {
                              onAnswerChange(q.id, opt);
                            }}
                            className={`flex items-center justify-between gap-2.5 rounded-xl border-[1.5px] px-3.5 py-2.5 text-left text-[13.5px] font-medium transition ${optClass}`}
                          >
                            <div className="flex items-center gap-2.5">
                              <span className="flex h-5 w-5 shrink-0 items-center justify-center rounded-md bg-white/80 text-[11px] font-bold text-slate-500 shadow-sm dark:bg-slate-900/70 dark:text-slate-300">
                                {q.type === 'true_false' ? (opt === 'True' ? 'T' : 'F') : String.fromCharCode(65 + oi)}
                              </span>
                              <span>{opt}</span>
                            </div>
                            {q.grade && isCorrectOpt && (
                              <Check className="h-4 w-4 shrink-0 text-emerald-600 dark:text-emerald-400" strokeWidth={3} />
                            )}
                            {q.grade && selected && !isCorrectOpt && (
                              <X className="h-4 w-4 shrink-0 text-rose-600 dark:text-rose-400" strokeWidth={3} />
                            )}
                          </button>
                        );
                      })}
                    </div>
                  ) : (
                    <div className="flex flex-col gap-2 sm:flex-row">
                      <input
                        type="text"
                        value={q.userAnswer || ''}
                        onChange={(e) => onAnswerChange(q.id, e.target.value)}
                        onKeyDown={(e) => {
                          if (e.key === 'Enter') {
                            e.preventDefault();
                            onCheckQuestion(q.id);
                          }
                        }}
                        placeholder={
                          q.type === 'fill_blank'
                            ? 'Type the missing word or phrase...'
                            : 'Write your answer here...'
                        }
                        className="flex-1 rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-[14px] text-slate-900 outline-none focus:border-indigo-500 focus:ring-2 focus:ring-indigo-500/20 dark:border-slate-600 dark:bg-slate-900 dark:text-slate-100"
                      />
                    </div>
                  )}

                  {/* Per-question Check button */}
                  {!q.grade && (
                    <div className="mt-3 flex justify-end">
                      <button
                        type="button"
                        disabled={q.grading || !(q.userAnswer || '').trim()}
                        onClick={() => onCheckQuestion(q.id)}
                        className="inline-flex items-center gap-1.5 rounded-xl bg-slate-900 px-3.5 py-1.5 text-[12px] font-semibold text-white transition hover:bg-indigo-600 disabled:opacity-35 dark:bg-indigo-600 dark:hover:bg-indigo-500"
                      >
                        {q.grading ? (
                          <Loader2 className="h-3.5 w-3.5 animate-spin" />
                        ) : (
                          <Sparkles className="h-3.5 w-3.5" />
                        )}
                        Check Answer
                      </button>
                    </div>
                  )}
                </div>

                {/* Grading Feedback & Explanation */}
                {q.grade && (
                  <div
                    className={`animate-fade-slide-up mt-4 rounded-xl px-4 py-3 text-[13px] ${
                      verdict === 'correct'
                        ? 'bg-emerald-50 text-emerald-900 dark:bg-emerald-500/10 dark:text-emerald-200'
                        : verdict === 'partial'
                          ? 'bg-amber-50 text-amber-900 dark:bg-amber-500/10 dark:text-amber-200'
                          : 'bg-rose-50 text-rose-900 dark:bg-rose-500/10 dark:text-rose-200'
                    }`}
                  >
                    <p className="font-semibold">
                      {verdict === 'correct'
                        ? '✓ Correct!'
                        : verdict === 'partial'
                          ? '~ Almost right!'
                          : '✗ Not quite right'}
                    </p>
                    <p className="mt-1 leading-relaxed opacity-95">{q.grade.feedback}</p>
                    {q.grade.correction && (
                      <p className="mt-2 border-t border-current/15 pt-2 text-[12.5px]">
                        <span className="font-semibold">Expected answer: </span>
                        <span className="font-bold">{q.grade.correction}</span>
                      </p>
                    )}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
};
