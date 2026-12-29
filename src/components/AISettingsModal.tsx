import React, { useState, useEffect } from 'react';
import { X, Sparkles, KeyRound, Eye, EyeOff, ExternalLink, CheckCircle2 } from 'lucide-react';
import type { AISettings } from '../types';

interface AISettingsModalProps {
  open: boolean;
  settings: AISettings;
  onClose: () => void;
  onSave: (next: AISettings) => void;
}

export const AISettingsModal: React.FC<AISettingsModalProps> = ({
  open,
  settings,
  onClose,
  onSave,
}) => {
  const [draft, setDraft] = useState<AISettings>(settings);
  const [showKey, setShowKey] = useState(false);

  useEffect(() => {
    if (open) setDraft(settings);
  }, [open, settings]);

  if (!open) return null;

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    onSave(draft);
    onClose();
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
            <div className="flex h-8 w-8 items-center justify-center rounded-xl bg-gradient-to-br from-indigo-500 to-violet-600 text-white shadow-sm">
              <Sparkles className="h-4 w-4" />
            </div>
            <div>
              <h2 className="text-[15px] font-bold text-slate-900 dark:text-white">
                AI Answer Checking
              </h2>
              <p className="text-[12px] text-slate-500 dark:text-slate-400">
                Powers ✓ / ✗ grading for typed boxes &amp; handwritten ink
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

        <form onSubmit={handleSubmit} className="space-y-4 p-5">
          {/* Provider Switcher */}
          <div>
            <label className="mb-1.5 block text-[12px] font-semibold text-slate-700 dark:text-slate-300">
              AI Provider
            </label>
            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => setDraft({ ...draft, provider: 'gemini' })}
                className={`flex items-center justify-center gap-2 rounded-xl border px-3 py-2 text-[13px] font-semibold transition ${
                  draft.provider === 'gemini'
                    ? 'border-indigo-500 bg-indigo-50 text-indigo-700 dark:border-indigo-400 dark:bg-indigo-500/15 dark:text-indigo-200'
                    : 'border-slate-200 text-slate-600 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800'
                }`}
              >
                <Sparkles className="h-3.5 w-3.5" />
                Google Gemini
              </button>
              <button
                type="button"
                onClick={() => setDraft({ ...draft, provider: 'openai' })}
                className={`flex items-center justify-center gap-2 rounded-xl border px-3 py-2 text-[13px] font-semibold transition ${
                  draft.provider === 'openai'
                    ? 'border-indigo-500 bg-indigo-50 text-indigo-700 dark:border-indigo-400 dark:bg-indigo-500/15 dark:text-indigo-200'
                    : 'border-slate-200 text-slate-600 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800'
                }`}
              >
                <KeyRound className="h-3.5 w-3.5" />
                OpenAI / Compatible
              </button>
            </div>
          </div>

          {draft.provider === 'gemini' ? (
            <div className="space-y-3">
              <div>
                <div className="mb-1 flex items-center justify-between">
                  <label className="text-[12px] font-semibold text-slate-700 dark:text-slate-300">
                    Gemini API Key
                  </label>
                  <a
                    href="https://aistudio.google.com/apikey"
                    target="_blank"
                    rel="noreferrer"
                    className="inline-flex items-center gap-1 text-[11.5px] font-medium text-indigo-600 hover:underline dark:text-indigo-400"
                  >
                    Get free key
                    <ExternalLink className="h-3 w-3" />
                  </a>
                </div>
                <div className="relative">
                  <input
                    type={showKey ? 'text' : 'password'}
                    value={draft.geminiApiKey}
                    onChange={(e) => setDraft({ ...draft, geminiApiKey: e.target.value })}
                    placeholder="AIzaSy..."
                    className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 pr-10 font-mono text-[13px] text-slate-900 outline-none focus:border-indigo-500 focus:ring-2 focus:ring-indigo-500/20 dark:border-slate-600 dark:bg-slate-900 dark:text-slate-100"
                  />
                  <button
                    type="button"
                    onClick={() => setShowKey((s) => !s)}
                    className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 dark:hover:text-slate-200"
                  >
                    {showKey ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                  </button>
                </div>
                <p className="mt-1 text-[11px] text-slate-500 dark:text-slate-400">
                  Stored only in your browser&apos;s localStorage. Requests go directly to Gemini.
                </p>
              </div>

              <div>
                <label className="mb-1 block text-[12px] font-semibold text-slate-700 dark:text-slate-300">
                  Model
                </label>
                <select
                  value={draft.geminiModel}
                  onChange={(e) => setDraft({ ...draft, geminiModel: e.target.value })}
                  className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-[13px] text-slate-900 outline-none focus:border-indigo-500 focus:ring-2 focus:ring-indigo-500/20 dark:border-slate-600 dark:bg-slate-900 dark:text-slate-100"
                >
                  <option value="gemini-3.5-flash-lite">gemini-3.5-flash-lite (Recommended — fast &amp; vision)</option>
                  <option value="gemini-2.5-pro">gemini-2.5-pro (Highest reasoning accuracy)</option>
                  <option value="gemini-2.5-flash">gemini-2.5-flash (Legacy — existing keys only)</option>
                </select>
              </div>
            </div>
          ) : (
            <div className="space-y-3">
              <div>
                <label className="mb-1 block text-[12px] font-semibold text-slate-700 dark:text-slate-300">
                  Base URL
                </label>
                <input
                  type="text"
                  value={draft.openaiBaseUrl}
                  onChange={(e) => setDraft({ ...draft, openaiBaseUrl: e.target.value })}
                  placeholder="https://api.openai.com/v1"
                  className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 font-mono text-[12.5px] text-slate-900 outline-none focus:border-indigo-500 focus:ring-2 focus:ring-indigo-500/20 dark:border-slate-600 dark:bg-slate-900 dark:text-slate-100"
                />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="mb-1 block text-[12px] font-semibold text-slate-700 dark:text-slate-300">
                    API Key
                  </label>
                  <input
                    type={showKey ? 'text' : 'password'}
                    value={draft.openaiApiKey}
                    onChange={(e) => setDraft({ ...draft, openaiApiKey: e.target.value })}
                    placeholder="sk-..."
                    className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 font-mono text-[12.5px] text-slate-900 outline-none focus:border-indigo-500 focus:ring-2 focus:ring-indigo-500/20 dark:border-slate-600 dark:bg-slate-900 dark:text-slate-100"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-[12px] font-semibold text-slate-700 dark:text-slate-300">
                    Model
                  </label>
                  <input
                    type="text"
                    value={draft.openaiModel}
                    onChange={(e) => setDraft({ ...draft, openaiModel: e.target.value })}
                    placeholder="gpt-4o-mini"
                    className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 font-mono text-[12.5px] text-slate-900 outline-none focus:border-indigo-500 focus:ring-2 focus:ring-indigo-500/20 dark:border-slate-600 dark:bg-slate-900 dark:text-slate-100"
                  />
                </div>
              </div>
            </div>
          )}

          {/* Grading preferences */}
          <div className="grid grid-cols-2 gap-3 border-t border-slate-200 pt-3 dark:border-slate-700">
            <div>
              <label className="mb-1 block text-[12px] font-semibold text-slate-700 dark:text-slate-300">
                Grading Strictness
              </label>
              <select
                value={draft.strictness}
                onChange={(e) =>
                  setDraft({
                    ...draft,
                    strictness: e.target.value as AISettings['strictness'],
                  })
                }
                className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-[13px] text-slate-900 outline-none focus:border-indigo-500 dark:border-slate-600 dark:bg-slate-900 dark:text-slate-100"
              >
                <option value="lenient">Lenient (accept typos)</option>
                <option value="standard">Standard (balanced)</option>
                <option value="strict">Strict (exact units &amp; spelling)</option>
              </select>
            </div>
            <div className="flex flex-col justify-end">
              <label className="flex cursor-pointer items-center gap-2 rounded-xl border border-slate-200 px-3 py-2 text-[12.5px] font-medium text-slate-700 dark:border-slate-700 dark:text-slate-200">
                <input
                  type="checkbox"
                  checked={draft.showCorrections}
                  onChange={(e) => setDraft({ ...draft, showCorrections: e.target.checked })}
                  className="h-4 w-4 rounded accent-indigo-600"
                />
                <span>Show corrections in popover</span>
              </label>
            </div>
          </div>

          <div className="rounded-xl bg-indigo-50/75 px-3.5 py-2.5 text-[11.5px] text-indigo-800 dark:bg-indigo-500/10 dark:text-indigo-200">
            <div className="flex items-start gap-2">
              <CheckCircle2 className="mt-0.5 h-3.5 w-3.5 shrink-0" />
              <p>
                <strong>Tip:</strong> Even without an API key, you can test the preloaded sample
                tabs or set an optional <em>Answer Key</em> directly on any Word Box!
              </p>
            </div>
          </div>

          <div className="flex items-center justify-end gap-2 pt-1">
            <button
              type="button"
              onClick={onClose}
              className="rounded-xl px-4 py-2 text-[13px] font-medium text-slate-600 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-800"
            >
              Cancel
            </button>
            <button
              type="submit"
              className="rounded-xl bg-gradient-to-r from-indigo-600 to-violet-600 px-5 py-2 text-[13px] font-semibold text-white shadow-sm hover:from-indigo-500 hover:to-violet-500"
            >
              Save Settings
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
