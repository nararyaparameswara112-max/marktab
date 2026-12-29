import React from 'react';
import {
  MousePointer2,
  Type,
  PenTool,
  Highlighter,
  Eraser,
  ScanSearch,
  Undo2,
  Redo2,
  Trash2,
  ZoomIn,
  ZoomOut,
  ChevronLeft,
  ChevronRight,
  Sparkles,
  Check,
  X,
  Upload,
  RotateCcw,
  Loader2,
  Printer,
} from 'lucide-react';
import type { DocumentTab, DrawingStyle, ToolMode } from '../types';

interface ToolbarProps {
  activeTab: DocumentTab | null;
  tool: ToolMode;
  drawingStyle: DrawingStyle;
  canUndo: boolean;
  canRedo: boolean;
  checkingAll: boolean;
  onToolChange: (tool: ToolMode) => void;
  onDrawingStyleChange: (patch: Partial<DrawingStyle>) => void;
  onUndo: () => void;
  onRedo: () => void;
  onClearInk: () => void;
  onZoomChange: (zoom: number) => void;
  onPageChange: (page: number) => void;
  onCheckAll: () => void;
  onClearGrades: () => void;
  onUploadClick: () => void;
  onPrint: () => void;
}

const PEN_COLORS = [
  { hex: '#1e293b', label: 'Ink Black' },
  { hex: '#2563eb', label: 'Royal Blue' },
  { hex: '#dc2626', label: 'Red Pen' },
  { hex: '#16a34a', label: 'Green' },
  { hex: '#7c3aed', label: 'Purple' },
];

const HIGHLIGHTER_COLORS = [
  { hex: '#fde047', label: 'Yellow' },
  { hex: '#86efac', label: 'Mint' },
  { hex: '#93c5fd', label: 'Sky' },
  { hex: '#f9a8d4', label: 'Pink' },
];

const TOOLS: Array<{
  id: ToolMode;
  label: string;
  shortcut: string;
  icon: React.FC<{ className?: string }>;
  accent?: string;
}> = [
  { id: 'select', label: 'Select', shortcut: 'V', icon: MousePointer2 },
  { id: 'textbox', label: 'Word Box', shortcut: 'T', icon: Type },
  { id: 'pen', label: 'Write', shortcut: 'P', icon: PenTool },
  { id: 'highlighter', label: 'Highlight', shortcut: 'H', icon: Highlighter },
  { id: 'eraser', label: 'Erase', shortcut: 'E', icon: Eraser },
  { id: 'checkArea', label: 'Check Ink', shortcut: 'C', icon: ScanSearch },
];

export const Toolbar: React.FC<ToolbarProps> = ({
  activeTab,
  tool,
  drawingStyle,
  canUndo,
  canRedo,
  checkingAll,
  onToolChange,
  onDrawingStyleChange,
  onUndo,
  onRedo,
  onClearInk,
  onZoomChange,
  onPageChange,
  onCheckAll,
  onClearGrades,
  onUploadClick,
  onPrint,
}) => {
  const boxes = activeTab?.boxes || [];
  const correctCount = boxes.filter((b) => b.grade?.verdict === 'correct').length;
  const wrongCount = boxes.filter((b) => b.grade?.verdict === 'incorrect').length;
  const partialCount = boxes.filter((b) => b.grade?.verdict === 'partial').length;
  const hasGrades = correctCount + wrongCount + partialCount > 0;

  const isInkTool = tool === 'pen' || tool === 'highlighter' || tool === 'eraser';

  return (
    <div className="no-print flex min-h-[48px] w-full shrink-0 flex-wrap items-center justify-between gap-2 border-b border-slate-200/90 bg-white px-3 py-1.5 shadow-[0_1px_3px_rgba(15,23,42,0.04)] dark:border-slate-700/70 dark:bg-[#1e2530]">
      {/* Left: Tool Selector + Ink Options */}
      <div className="flex flex-wrap items-center gap-2">
        <div className="flex items-center rounded-xl bg-slate-100 p-0.5 dark:bg-slate-800/90">
          {TOOLS.map((item) => {
            const Icon = item.icon;
            const active = tool === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => onToolChange(item.id)}
                title={`${item.label} (${item.shortcut})`}
                className={`flex h-8 items-center gap-1.5 rounded-[10px] px-2.5 text-[12px] font-medium transition ${
                  active
                    ? item.id === 'checkArea'
                      ? 'bg-indigo-600 text-white shadow-sm'
                      : 'bg-white text-slate-900 shadow-sm dark:bg-[#2c3545] dark:text-white'
                    : 'text-slate-600 hover:text-slate-900 dark:text-slate-300 dark:hover:text-white'
                }`}
              >
                <Icon className="h-3.5 w-3.5" />
                <span className="hidden xl:inline">{item.label}</span>
              </button>
            );
          })}
        </div>

        {/* Contextual Drawing Style Controls */}
        {isInkTool && (
          <div className="animate-fade-slide-up flex items-center gap-2 rounded-xl border border-slate-200/80 bg-slate-50 px-2.5 py-1 dark:border-slate-700 dark:bg-slate-800/60">
            {tool === 'pen' && (
              <>
                <div className="flex items-center gap-1">
                  {PEN_COLORS.map((c) => (
                    <button
                      key={c.hex}
                      type="button"
                      title={c.label}
                      onClick={() => onDrawingStyleChange({ penColor: c.hex })}
                      className={`h-4.5 w-4.5 h-[18px] w-[18px] rounded-full border-2 transition ${
                        drawingStyle.penColor === c.hex
                          ? 'scale-110 border-indigo-500 ring-2 ring-indigo-500/25'
                          : 'border-white dark:border-slate-700'
                      }`}
                      style={{ backgroundColor: c.hex }}
                    />
                  ))}
                </div>
                <div className="h-4 w-px bg-slate-200 dark:bg-slate-700" />
                <label className="flex items-center gap-1.5 text-[11px] font-medium text-slate-500 dark:text-slate-400">
                  <span>{drawingStyle.penWidth}px</span>
                  <input
                    type="range"
                    min={1}
                    max={10}
                    step={0.5}
                    value={drawingStyle.penWidth}
                    onChange={(e) => onDrawingStyleChange({ penWidth: Number(e.target.value) })}
                    className="h-1 w-14 cursor-pointer accent-indigo-600"
                  />
                </label>
              </>
            )}

            {tool === 'highlighter' && (
              <>
                <div className="flex items-center gap-1">
                  {HIGHLIGHTER_COLORS.map((c) => (
                    <button
                      key={c.hex}
                      type="button"
                      title={c.label}
                      onClick={() => onDrawingStyleChange({ highlighterColor: c.hex })}
                      className={`h-[18px] w-[18px] rounded-full border-2 transition ${
                        drawingStyle.highlighterColor === c.hex
                          ? 'scale-110 border-indigo-500 ring-2 ring-indigo-500/25'
                          : 'border-white dark:border-slate-700'
                      }`}
                      style={{ backgroundColor: c.hex }}
                    />
                  ))}
                </div>
                <div className="h-4 w-px bg-slate-200 dark:bg-slate-700" />
                <label className="flex items-center gap-1.5 text-[11px] font-medium text-slate-500 dark:text-slate-400">
                  <span>{drawingStyle.highlighterWidth}px</span>
                  <input
                    type="range"
                    min={10}
                    max={34}
                    step={2}
                    value={drawingStyle.highlighterWidth}
                    onChange={(e) =>
                      onDrawingStyleChange({ highlighterWidth: Number(e.target.value) })
                    }
                    className="h-1 w-14 cursor-pointer accent-indigo-600"
                  />
                </label>
              </>
            )}

            {tool === 'eraser' && (
              <label className="flex items-center gap-1.5 text-[11px] font-medium text-slate-500 dark:text-slate-400">
                <span>Eraser {drawingStyle.eraserWidth}px</span>
                <input
                  type="range"
                  min={8}
                  max={40}
                  step={2}
                  value={drawingStyle.eraserWidth}
                  onChange={(e) => onDrawingStyleChange({ eraserWidth: Number(e.target.value) })}
                  className="h-1 w-16 cursor-pointer accent-indigo-600"
                />
              </label>
            )}

            <div className="h-4 w-px bg-slate-200 dark:bg-slate-700" />

            <button
              type="button"
              onClick={() => onDrawingStyleChange({ stylusOnly: !drawingStyle.stylusOnly })}
              title="Stylus Only / Palm Rejection (ignore fingers on Android tablets & iPad so resting hand scrolls instead of drawing)"
              className={`flex h-6 items-center gap-1 rounded-md px-2 text-[11px] font-semibold transition ${
                drawingStyle.stylusOnly
                  ? 'bg-indigo-600 text-white shadow-sm'
                  : 'text-slate-600 hover:bg-slate-200/70 dark:text-slate-300 dark:hover:bg-slate-700'
              }`}
            >
              <PenTool className="h-3 w-3" />
              <span className="hidden sm:inline">
                {drawingStyle.stylusOnly ? 'Stylus Only' : 'All Touch'}
              </span>
            </button>

            <div className="h-4 w-px bg-slate-200 dark:bg-slate-700" />

            <button
              type="button"
              onClick={onClearInk}
              title="Clear all drawings on this page"
              disabled={!activeTab || activeTab.strokes.length === 0}
              className="flex h-6 w-6 items-center justify-center rounded-md text-slate-500 transition hover:bg-rose-50 hover:text-rose-600 disabled:opacity-35 dark:text-slate-400 dark:hover:bg-rose-500/15 dark:hover:text-rose-400"
            >
              <Trash2 className="h-3.5 w-3.5" />
            </button>
          </div>
        )}

        {/* Undo / Redo */}
        <div className="flex items-center gap-0.5 border-l border-slate-200 pl-2 dark:border-slate-700">
          <button
            type="button"
            onClick={onUndo}
            disabled={!canUndo}
            title="Undo (Ctrl+Z)"
            className="flex h-7 w-7 items-center justify-center rounded-lg text-slate-600 transition hover:bg-slate-100 disabled:opacity-30 dark:text-slate-300 dark:hover:bg-slate-800"
          >
            <Undo2 className="h-3.5 w-3.5" />
          </button>
          <button
            type="button"
            onClick={onRedo}
            disabled={!canRedo}
            title="Redo (Ctrl+Y)"
            className="flex h-7 w-7 items-center justify-center rounded-lg text-slate-600 transition hover:bg-slate-100 disabled:opacity-30 dark:text-slate-300 dark:hover:bg-slate-800"
          >
            <Redo2 className="h-3.5 w-3.5" />
          </button>
        </div>
      </div>

      {/* Center: Page & Zoom (visible on both mobile & desktop!) */}
      {activeTab && (
        <div className="flex items-center gap-1 rounded-xl bg-slate-100/80 px-1 py-0.5 dark:bg-slate-800/70">
          {activeTab.pageCount > 1 && (
            <>
              <button
                type="button"
                disabled={activeTab.currentPage <= 1}
                onClick={() => onPageChange(activeTab.currentPage - 1)}
                className="flex h-7 w-6 items-center justify-center rounded-lg text-slate-600 hover:bg-white disabled:opacity-30 dark:text-slate-300 dark:hover:bg-slate-700"
                title="Previous page"
              >
                <ChevronLeft className="h-3.5 w-3.5" />
              </button>
              <span className="min-w-[40px] text-center text-[11px] font-medium tabular-nums text-slate-700 dark:text-slate-200 sm:min-w-[44px] sm:text-[11.5px]">
                {activeTab.currentPage}/{activeTab.pageCount}
              </span>
              <button
                type="button"
                disabled={activeTab.currentPage >= activeTab.pageCount}
                onClick={() => onPageChange(activeTab.currentPage + 1)}
                className="flex h-7 w-6 items-center justify-center rounded-lg text-slate-600 hover:bg-white disabled:opacity-30 dark:text-slate-300 dark:hover:bg-slate-700"
                title="Next page"
              >
                <ChevronRight className="h-3.5 w-3.5" />
              </button>
              <div className="mx-0.5 h-4 w-px bg-slate-300/70 dark:bg-slate-600/70" />
            </>
          )}

          <button
            type="button"
            onClick={() => onZoomChange(Math.max(0.5, Number((activeTab.zoom - 0.15).toFixed(2))))}
            title="Zoom out"
            className="flex h-7 w-6 items-center justify-center rounded-lg text-slate-600 hover:bg-white dark:text-slate-300 dark:hover:bg-slate-700"
          >
            <ZoomOut className="h-3.5 w-3.5" />
          </button>
          <button
            type="button"
            onClick={() => onZoomChange(1)}
            title="Reset zoom to fit screen"
            className="min-w-[38px] rounded-md px-1 py-0.5 text-center text-[11px] font-medium tabular-nums text-slate-700 hover:bg-white dark:text-slate-200 dark:hover:bg-slate-700 sm:min-w-[44px] sm:text-[11.5px]"
          >
            {Math.round(activeTab.zoom * 100)}%
          </button>
          <button
            type="button"
            onClick={() => onZoomChange(Math.min(2.5, Number((activeTab.zoom + 0.15).toFixed(2))))}
            title="Zoom in"
            className="flex h-7 w-6 items-center justify-center rounded-lg text-slate-600 hover:bg-white dark:text-slate-300 dark:hover:bg-slate-700"
          >
            <ZoomIn className="h-3.5 w-3.5" />
          </button>
        </div>
      )}

      {/* Right: Score + AI Check All + Upload + Print */}
      <div className="flex items-center gap-2">
        {hasGrades && (
          <div className="flex items-center gap-1.5 rounded-lg bg-slate-100 px-2 py-1 text-[11.5px] font-semibold dark:bg-slate-800">
            <span className="inline-flex items-center gap-0.5 text-emerald-600 dark:text-emerald-400">
              <Check className="h-3.5 w-3.5" strokeWidth={2.8} />
              {correctCount}
            </span>
            <span className="inline-flex items-center gap-0.5 text-rose-600 dark:text-rose-400">
              <X className="h-3.5 w-3.5" strokeWidth={2.8} />
              {wrongCount}
            </span>
            {partialCount > 0 && (
              <span className="inline-flex items-center gap-0.5 text-amber-600 dark:text-amber-400">
                ~{partialCount}
              </span>
            )}
            <button
              type="button"
              onClick={onClearGrades}
              title="Reset all checkmarks and crosses"
              className="ml-0.5 text-slate-400 transition hover:text-slate-700 dark:hover:text-slate-200"
            >
              <RotateCcw className="h-3 w-3" />
            </button>
          </div>
        )}

        <button
          type="button"
          onClick={onUploadClick}
          title="Upload PDF, DOCX, or DOC files"
          className="hidden h-8 items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-2.5 text-[12px] font-medium text-slate-700 transition hover:border-slate-300 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700 sm:flex"
        >
          <Upload className="h-3.5 w-3.5" />
          <span>Upload</span>
        </button>

        <button
          type="button"
          onClick={onPrint}
          title="Print / Save as PDF"
          className="hidden h-8 w-8 items-center justify-center rounded-xl border border-slate-200 bg-white text-slate-600 transition hover:bg-slate-50 hover:text-slate-900 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300 dark:hover:bg-slate-700 sm:flex"
        >
          <Printer className="h-3.5 w-3.5" />
        </button>

        <button
          type="button"
          disabled={!activeTab || boxes.length === 0 || checkingAll}
          onClick={onCheckAll}
          title="Check every word box with AI and place ✓ or ✗ marks"
          className="flex h-8 items-center gap-1.5 rounded-xl bg-gradient-to-r from-indigo-600 to-violet-600 px-3.5 text-[12px] font-semibold text-white shadow-sm shadow-indigo-500/25 transition hover:from-indigo-500 hover:to-violet-500 active:scale-[0.98] disabled:cursor-not-allowed disabled:opacity-45"
        >
          {checkingAll ? (
            <Loader2 className="h-3.5 w-3.5 animate-spin" />
          ) : (
            <Sparkles className="h-3.5 w-3.5" />
          )}
          <span>{checkingAll ? 'Checking...' : 'Check All'}</span>
        </button>
      </div>
    </div>
  );
};
