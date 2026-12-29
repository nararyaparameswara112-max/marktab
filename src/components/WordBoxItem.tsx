import React, { useEffect, useRef, useState } from 'react';
import {
  Check,
  X,
  Loader2,
  Trash2,
  Sparkles,
  GripHorizontal,
  KeyRound,
  AlertCircle,
  Eye,
  Minus,
} from 'lucide-react';
import type { WordBox } from '../types';

interface WordBoxItemProps {
  box: WordBox;
  containerWidth: number;
  containerHeight: number;
  zoom: number;
  isSelected: boolean;
  interactive: boolean; // false while pen/eraser/highlighter is active
  showCorrections: boolean;
  onSelect: () => void;
  onUpdate: (patch: Partial<WordBox>, pushHistory?: boolean) => void;
  onDelete: () => void;
  onCheck: () => void;
}

export const WordBoxItem: React.FC<WordBoxItemProps> = ({
  box,
  containerWidth,
  containerHeight,
  zoom,
  isSelected,
  interactive,
  showCorrections,
  onSelect,
  onUpdate,
  onDelete,
  onCheck,
}) => {
  const [popoverOpen, setPopoverOpen] = useState(false);
  const [keyEditorOpen, setKeyEditorOpen] = useState(false);
  const [revealCorrection, setRevealCorrection] = useState(showCorrections);
  const textareaRef = useRef<HTMLTextAreaElement>(null);
  const dragStateRef = useRef<{
    mode: 'move' | 'resize';
    startX: number;
    startY: number;
    origX: number;
    origY: number;
    origW: number;
    origH: number;
  } | null>(null);

  useEffect(() => {
    setRevealCorrection(showCorrections);
  }, [showCorrections]);

  useEffect(() => {
    if (isSelected && !box.isHandwritingCheck && textareaRef.current && interactive) {
      // Only auto-focus empty newly created boxes or direct selection
      if (box.text === '') {
        textareaRef.current.focus();
      }
    }
  }, [isSelected, box.isHandwritingCheck, interactive]);

  const startPointerAction = (
    e: React.PointerEvent,
    mode: 'move' | 'resize'
  ) => {
    e.stopPropagation();
    e.preventDefault();
    onSelect();
    (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
    dragStateRef.current = {
      mode,
      startX: e.clientX,
      startY: e.clientY,
      origX: box.x,
      origY: box.y,
      origW: box.w,
      origH: box.h,
    };
  };

  const handlePointerMove = (e: React.PointerEvent) => {
    const st = dragStateRef.current;
    if (!st || containerWidth <= 0 || containerHeight <= 0) return;
    e.stopPropagation();

    const dx = (e.clientX - st.startX) / containerWidth;
    const dy = (e.clientY - st.startY) / containerHeight;

    if (st.mode === 'move') {
      const nextX = Math.min(Math.max(0, st.origX + dx), 1 - box.w);
      const nextY = Math.min(Math.max(0, st.origY + dy), 1 - box.h);
      onUpdate({ x: nextX, y: nextY }, false);
    } else {
      const nextW = Math.min(Math.max(0.06, st.origW + dx), 1 - box.x);
      const nextH = Math.min(Math.max(0.032, st.origH + dy), 1 - box.y);
      onUpdate({ w: nextW, h: nextH }, false);
    }
  };

  const handlePointerUp = (e: React.PointerEvent) => {
    if (!dragStateRef.current) return;
    e.stopPropagation();
    dragStateRef.current = null;
    onUpdate({}, true);
  };

  const verdict = box.grade?.verdict;

  const borderClasses = box.isHandwritingCheck
    ? verdict === 'correct'
      ? 'border-emerald-500/80 bg-emerald-500/5 border-dashed'
      : verdict === 'incorrect'
        ? 'border-rose-500/80 bg-rose-500/5 border-dashed'
        : verdict === 'partial'
          ? 'border-amber-500/80 bg-amber-500/5 border-dashed'
          : 'border-indigo-500/75 bg-indigo-500/5 border-dashed'
    : verdict === 'correct'
      ? 'border-emerald-500/75 bg-emerald-50/70'
      : verdict === 'incorrect'
        ? 'border-rose-500/75 bg-rose-50/70'
        : verdict === 'partial'
          ? 'border-amber-500/75 bg-amber-50/70'
          : isSelected
            ? 'border-indigo-500 bg-white/95 shadow-[0_0_0_3px_rgba(99,102,241,0.14)]'
            : 'border-indigo-400/55 bg-indigo-50/40 hover:border-indigo-500/80 hover:bg-white/85';

  const widthScale = containerWidth > 0 ? containerWidth / 794 : zoom;
  const scaledFont = Math.max(9, Math.round((box.fontSize || 14) * widthScale));

  return (
    <div
      style={{
        left: `${box.x * 100}%`,
        top: `${box.y * 100}%`,
        width: `${box.w * 100}%`,
        height: `${box.h * 100}%`,
        pointerEvents: interactive ? 'auto' : 'none',
      }}
      onClick={(e) => {
        e.stopPropagation();
        if (interactive) onSelect();
      }}
      className={[
        'group absolute rounded-lg border-[1.5px] transition-colors',
        borderClasses,
        isSelected ? 'z-30' : 'z-20',
      ].join(' ')}
    >
      {/* Text Input (hidden for handwriting check region boxes) */}
      {!box.isHandwritingCheck ? (
        <textarea
          ref={textareaRef}
          value={box.text}
          onChange={(e) => {
            onUpdate(
              {
                text: e.target.value,
                // Keep grade cleared when user modifies their answer so they re-check
                grade: undefined,
                error: undefined,
              },
              false
            );
            setPopoverOpen(false);
          }}
          onFocus={() => onSelect()}
          onKeyDown={(e) => {
            if (e.key === 'Enter' && !e.shiftKey) {
              e.preventDefault();
              onCheck();
            }
            if (e.key === 'Escape') {
              (e.currentTarget as HTMLTextAreaElement).blur();
            }
          }}
          placeholder="Type answer..."
          style={{ fontSize: `${scaledFont}px`, lineHeight: 1.2 }}
          className="h-full w-full resize-none rounded-lg bg-transparent px-1.5 py-1 font-medium text-slate-900 placeholder:text-slate-400/80 focus:outline-none sm:px-2.5 sm:py-1.5"
        />
      ) : (
        <div className="pointer-events-none flex h-full w-full items-start justify-start p-1">
          <span className="rounded bg-indigo-600/85 px-1.5 py-0.5 text-[9.5px] font-semibold uppercase tracking-wide text-white shadow-sm">
            Ink Check
          </span>
        </div>
      )}

      {/* Selected Mini Floating Toolbar (Move / Check / Key / Delete) */}
      {isSelected && interactive && (
        <div
          onClick={(e) => e.stopPropagation()}
          className="no-print animate-fade-slide-up absolute -top-9 left-0 z-40 flex items-center gap-0.5 rounded-lg border border-slate-200 bg-white px-1 py-0.5 shadow-lg dark:border-slate-700 dark:bg-[#1e2530]"
        >
          <button
            type="button"
            title="Drag to move box"
            onPointerDown={(e) => startPointerAction(e, 'move')}
            onPointerMove={handlePointerMove}
            onPointerUp={handlePointerUp}
            className="flex h-6 w-6 cursor-grab items-center justify-center rounded text-slate-400 hover:bg-slate-100 hover:text-slate-700 active:cursor-grabbing dark:hover:bg-slate-700 dark:hover:text-slate-200"
          >
            <GripHorizontal className="h-3.5 w-3.5" />
          </button>

          <button
            type="button"
            onClick={onCheck}
            disabled={box.grading}
            title="Check this answer with AI (Enter)"
            className="flex h-6 items-center gap-1 rounded bg-indigo-600 px-2 text-[11px] font-semibold text-white transition hover:bg-indigo-500 disabled:opacity-60"
          >
            {box.grading ? (
              <Loader2 className="h-3 w-3 animate-spin" />
            ) : (
              <Sparkles className="h-3 w-3" />
            )}
            <span>Check</span>
          </button>

          {!box.isHandwritingCheck && (
            <button
              type="button"
              onClick={() => setKeyEditorOpen((o) => !o)}
              title="Set optional answer key for offline instant checking"
              className={`flex h-6 w-6 items-center justify-center rounded transition ${
                box.expectedAnswer || keyEditorOpen
                  ? 'bg-amber-100 text-amber-700 dark:bg-amber-500/20 dark:text-amber-300'
                  : 'text-slate-500 hover:bg-slate-100 hover:text-slate-700 dark:text-slate-400 dark:hover:bg-slate-700'
              }`}
            >
              <KeyRound className="h-3 w-3" />
            </button>
          )}

          <button
            type="button"
            onClick={onDelete}
            title="Delete box"
            className="flex h-6 w-6 items-center justify-center rounded text-slate-400 transition hover:bg-rose-50 hover:text-rose-600 dark:hover:bg-rose-500/15 dark:hover:text-rose-400"
          >
            <Trash2 className="h-3 w-3" />
          </button>
        </div>
      )}

      {/* Optional Answer Key inline editor */}
      {isSelected && keyEditorOpen && (
        <div
          onClick={(e) => e.stopPropagation()}
          className="no-print animate-fade-slide-up absolute left-0 top-full z-50 mt-1.5 flex w-56 items-center gap-1.5 rounded-lg border border-amber-300/80 bg-white p-1.5 shadow-xl dark:border-amber-500/40 dark:bg-[#1e2530]"
        >
          <KeyRound className="h-3.5 w-3.5 shrink-0 text-amber-500" />
          <input
            type="text"
            value={box.expectedAnswer || ''}
            onChange={(e) => onUpdate({ expectedAnswer: e.target.value }, false)}
            onKeyDown={(e) => {
              if (e.key === 'Enter') {
                setKeyEditorOpen(false);
                onUpdate({}, true);
              }
            }}
            placeholder="Expected answer (e.g. 42)"
            className="min-w-0 flex-1 bg-transparent text-[11.5px] text-slate-800 outline-none placeholder:text-slate-400 dark:text-slate-100"
          />
          <button
            type="button"
            onClick={() => {
              setKeyEditorOpen(false);
              onUpdate({}, true);
            }}
            className="rounded bg-amber-500 px-1.5 py-0.5 text-[10px] font-semibold text-white hover:bg-amber-600"
          >
            OK
          </button>
        </div>
      )}

      {/* Resize corner handle */}
      {isSelected && interactive && (
        <div
          onPointerDown={(e) => startPointerAction(e, 'resize')}
          onPointerMove={handlePointerMove}
          onPointerUp={handlePointerUp}
          title="Drag to resize"
          className="no-print absolute -bottom-1.5 -right-1.5 z-40 h-3.5 w-3.5 cursor-nwse-resize rounded-full border-2 border-white bg-indigo-600 shadow-sm transition hover:scale-125"
        />
      )}

      {/* Grading Status / ✓ Checkmark / ✗ Cross Badge */}
      <div className="pointer-events-auto absolute -right-2.5 top-1/2 z-40 -translate-y-1/2 sm:-right-4">
        {box.grading && (
          <div
            title="Checking with AI..."
            className="flex h-6 w-6 items-center justify-center rounded-full border-2 border-white bg-indigo-600 text-white shadow-md sm:h-7 sm:w-7"
          >
            <Loader2 className="h-3 w-3 animate-spin sm:h-3.5 sm:w-3.5" />
          </div>
        )}

        {!box.grading && box.error && !box.grade && (
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              setPopoverOpen((p) => !p);
            }}
            title={box.error}
            className="animate-shake-x flex h-6 w-6 items-center justify-center rounded-full border-2 border-white bg-orange-500 text-white shadow-md transition hover:scale-110 sm:h-7 sm:w-7"
          >
            <AlertCircle className="h-3.5 w-3.5 sm:h-4 sm:w-4" strokeWidth={2.5} />
          </button>
        )}

        {!box.grading && box.grade && (
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              setPopoverOpen((p) => !p);
            }}
            title="Click to view AI feedback"
            className={[
              'animate-pop-in flex h-6 w-6 items-center justify-center rounded-full border-2 border-white text-white shadow-md transition hover:scale-110 sm:h-7 sm:w-7',
              verdict === 'correct'
                ? 'bg-emerald-500 shadow-emerald-500/35'
                : verdict === 'partial'
                  ? 'bg-amber-500 shadow-amber-500/35'
                  : 'bg-rose-500 shadow-rose-500/35',
            ].join(' ')}
          >
            {verdict === 'correct' && <Check className="h-3.5 w-3.5 sm:h-4 sm:w-4" strokeWidth={3.4} />}
            {verdict === 'incorrect' && <X className="h-3.5 w-3.5 sm:h-4 sm:w-4" strokeWidth={3.4} />}
            {verdict === 'partial' && <Minus className="h-3.5 w-3.5 sm:h-4 sm:w-4" strokeWidth={3.4} />}
          </button>
        )}
      </div>

      {/* Feedback Popover */}
      {popoverOpen && (box.grade || box.error) && (
        <div
          onClick={(e) => e.stopPropagation()}
          className="no-print animate-fade-slide-up absolute -right-4 top-full z-50 mt-2 w-64 rounded-xl border border-slate-200 bg-white p-3 text-left shadow-xl dark:border-slate-700 dark:bg-[#1e2530]"
        >
          <div className="mb-1.5 flex items-center justify-between gap-2">
            {box.grade ? (
              <span
                className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[11px] font-bold uppercase tracking-wide ${
                  verdict === 'correct'
                    ? 'bg-emerald-500/15 text-emerald-700 dark:bg-emerald-400/20 dark:text-emerald-300'
                    : verdict === 'partial'
                      ? 'bg-amber-500/15 text-amber-700 dark:bg-amber-400/20 dark:text-amber-300'
                      : 'bg-rose-500/15 text-rose-700 dark:bg-rose-400/20 dark:text-rose-300'
                }`}
              >
                {verdict === 'correct' && <Check className="h-3 w-3" strokeWidth={3} />}
                {verdict === 'incorrect' && <X className="h-3 w-3" strokeWidth={3} />}
                {verdict === 'partial' && <Minus className="h-3 w-3" strokeWidth={3} />}
                {verdict === 'correct'
                  ? 'Correct'
                  : verdict === 'partial'
                    ? 'Almost'
                    : 'Incorrect'}
              </span>
            ) : (
              <span className="text-[11px] font-bold text-orange-600">Check Error</span>
            )}
            <button
              type="button"
              onClick={() => setPopoverOpen(false)}
              className="rounded p-0.5 text-slate-400 hover:bg-slate-100 hover:text-slate-600 dark:hover:bg-slate-700"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          </div>

          {box.grade?.question && (
            <p className="mb-1 text-[11px] font-medium text-slate-400 line-clamp-2">
              {box.grade.question}
            </p>
          )}

          <p className="text-[12.5px] leading-snug text-slate-700 dark:text-slate-200">
            {box.grade ? box.grade.feedback : box.error}
          </p>

          {box.grade?.correction && (
            <div className="mt-2 rounded-lg bg-slate-100 px-2.5 py-1.5 text-[12px] dark:bg-slate-800">
              {revealCorrection ? (
                <div className="flex items-baseline justify-between gap-2">
                  <span className="text-[10.5px] font-semibold uppercase text-slate-500">
                    Answer
                  </span>
                  <span className="font-semibold text-emerald-700 dark:text-emerald-300">
                    {box.grade.correction}
                  </span>
                </div>
              ) : (
                <button
                  type="button"
                  onClick={() => setRevealCorrection(true)}
                  className="flex w-full items-center justify-center gap-1 text-[11.5px] font-semibold text-indigo-600 hover:underline dark:text-indigo-400"
                >
                  <Eye className="h-3 w-3" />
                  Reveal expected answer
                </button>
              )}
            </div>
          )}

          {box.grade && (
            <div className="mt-2 flex items-center justify-between border-t border-slate-100 pt-1.5 text-[10.5px] text-slate-400 dark:border-slate-700/70">
              <span>
                Checked by{' '}
                {box.grade.checkedBy === 'gemini'
                  ? 'Gemini AI'
                  : box.grade.checkedBy === 'openai'
                    ? 'AI'
                    : 'Answer Key'}
              </span>
              <button
                type="button"
                onClick={onCheck}
                className="font-semibold text-indigo-600 hover:underline dark:text-indigo-400"
              >
                Re-check
              </button>
            </div>
          )}
        </div>
      )}
    </div>
  );
};
