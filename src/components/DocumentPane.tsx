import React, { useEffect, useRef, useState } from 'react';
import * as pdfjsLib from 'pdfjs-dist';
import pdfWorkerUrl from 'pdfjs-dist/build/pdf.worker.min.mjs?url';
import { renderAsync as renderDocxAsync } from 'docx-preview';
import { AlertTriangle, FileText, X, Loader2 } from 'lucide-react';
import type { DocumentTab, DrawingStyle, InkStroke, ToolMode, WordBox } from '../types';
import { loadTabFile } from '../services/storage';
import { renderSampleWorksheetToCanvas } from '../utils/sampleCanvasRenderer';
import { InkOverlay } from './InkOverlay';
import { WordBoxItem } from './WordBoxItem';

pdfjsLib.GlobalWorkerOptions.workerSrc = pdfWorkerUrl;

interface DocumentPaneProps {
  tab: DocumentTab;
  allTabs: DocumentTab[];
  paneRole: 'single' | 'left' | 'right';
  isFocusedPane: boolean;
  tool: ToolMode;
  drawingStyle: DrawingStyle;
  selectedBoxId: string | null;
  showCorrections: boolean;
  onFocusPane: () => void;
  onSwitchPaneTab?: (tabId: string) => void;
  onCloseSplit?: () => void;
  onDropTabOnPane?: (tabId: string) => void;
  onSelectBox: (boxId: string | null) => void;
  onUpdateTab: (tabId: string, updater: (t: DocumentTab) => DocumentTab, pushHistory?: boolean) => void;
  onCreateBox: (
    tabId: string,
    pageIndex: number,
    rect: { x: number; y: number; w: number; h: number },
    isHandwriting: boolean
  ) => void;
  onCheckBox: (tabId: string, boxId: string) => void;
  registerCanvas: (tabId: string, pageIndex: number, canvas: HTMLCanvasElement | null) => void;
}

interface PageSize {
  width: number;
  height: number;
}

const BASE_PAGE_WIDTH = 794; // comfortable crisp A4/Letter width at 100% zoom

export const DocumentPane: React.FC<DocumentPaneProps> = ({
  tab,
  allTabs,
  paneRole,
  isFocusedPane,
  tool,
  drawingStyle,
  selectedBoxId,
  showCorrections,
  onFocusPane,
  onSwitchPaneTab,
  onCloseSplit,
  onDropTabOnPane,
  onSelectBox,
  onUpdateTab,
  onCreateBox,
  onCheckBox,
  registerCanvas,
}) => {
  const scrollRef = useRef<HTMLDivElement>(null);
  const [pdfDoc, setPdfDoc] = useState<pdfjsLib.PDFDocumentProxy | null>(null);
  const [fileBuffer, setFileBuffer] = useState<ArrayBuffer | null>(null);
  const [loading, setLoading] = useState(false);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [pageSizes, setPageSizes] = useState<Record<number, PageSize>>({});
  const [dragTabHover, setDragTabHover] = useState(false);

  const pageCanvasRefs = useRef<Record<number, HTMLCanvasElement | null>>({});
  const docxHostRef = useRef<HTMLDivElement>(null);
  const [docxSize, setDocxSize] = useState<PageSize>({ width: BASE_PAGE_WIDTH, height: 1030 });
  const [viewportWidth, setViewportWidth] = useState<number>(
    typeof window !== 'undefined' ? window.innerWidth : BASE_PAGE_WIDTH
  );

  // Measure scroll pane width so pages automatically fit phones & tablets without clipping!
  useEffect(() => {
    const el = scrollRef.current;
    if (!el) return;
    const updateWidth = () => {
      if (el.clientWidth > 0) setViewportWidth(el.clientWidth);
    };
    updateWidth();
    const ro = new ResizeObserver(updateWidth);
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  const horizontalPadding = viewportWidth < 640 ? 20 : 48;
  const fitBaseWidth = Math.min(
    BASE_PAGE_WIDTH,
    Math.max(260, viewportWidth - horizontalPadding)
  );
  const renderWidth = Math.round(fitBaseWidth * tab.zoom);

  // Load binary file data from IndexedDB for uploaded documents
  useEffect(() => {
    let cancelled = false;
    setLoadError(null);
    setPdfDoc(null);
    setFileBuffer(null);

    if (tab.kind === 'sample') {
      setLoading(false);
      return;
    }

    setLoading(true);
    loadTabFile(tab.id)
      .then(async (buf) => {
        if (cancelled) return;
        if (!buf) {
          setLoadError('Document file data could not be loaded. Please re-upload this file.');
          setLoading(false);
          return;
        }
        setFileBuffer(buf);

        if (tab.kind === 'pdf') {
          const copy = buf.slice(0);
          const doc = await pdfjsLib.getDocument({ data: copy }).promise;
          if (cancelled) {
            doc.destroy().catch(() => {});
            return;
          }
          setPdfDoc(doc);
          if (tab.pageCount !== doc.numPages) {
            onUpdateTab(tab.id, (t) => ({ ...t, pageCount: doc.numPages }), false);
          }
        }
        setLoading(false);
      })
      .catch((err) => {
        if (cancelled) return;
        console.error(err);
        setLoadError(err instanceof Error ? err.message : 'Failed to open document.');
        setLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, [tab.id, tab.kind]);

  // Render PDF pages onto canvases whenever pdfDoc or zoom changes
  useEffect(() => {
    if (!pdfDoc || tab.kind !== 'pdf') return;
    let cancelled = false;

    const renderAll = async () => {
      const nextSizes: Record<number, PageSize> = {};
      for (let pageNum = 1; pageNum <= pdfDoc.numPages; pageNum++) {
        if (cancelled) return;
        const page = await pdfDoc.getPage(pageNum);
        const unscaled = page.getViewport({ scale: 1 });
        const scale = renderWidth / unscaled.width;
        const viewport = page.getViewport({ scale });
        const dpr = Math.min(window.devicePixelRatio || 1, 2);

        const canvas = pageCanvasRefs.current[pageNum - 1];
        if (canvas) {
          canvas.width = Math.floor(viewport.width * dpr);
          canvas.height = Math.floor(viewport.height * dpr);
          canvas.style.width = `${Math.round(viewport.width)}px`;
          canvas.style.height = `${Math.round(viewport.height)}px`;

          const ctx = canvas.getContext('2d');
          if (ctx) {
            ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
            ctx.fillStyle = '#ffffff';
            ctx.fillRect(0, 0, viewport.width, viewport.height);
            await page.render({ canvasContext: ctx, viewport }).promise;
          }
          registerCanvas(tab.id, pageNum - 1, canvas);
        }

        nextSizes[pageNum - 1] = {
          width: Math.round(viewport.width),
          height: Math.round(viewport.height),
        };
      }
      if (!cancelled) setPageSizes(nextSizes);
    };

    renderAll().catch((err) => console.error('PDF render error:', err));
    return () => {
      cancelled = true;
    };
  }, [pdfDoc, renderWidth, tab.id, tab.kind]);

  // Render Sample Worksheet onto canvas
  useEffect(() => {
    if (tab.kind !== 'sample' || !tab.sampleId) return;
    const canvas = pageCanvasRefs.current[0];
    if (!canvas) return;
    const size = renderSampleWorksheetToCanvas(canvas, tab.sampleId, renderWidth);
    setPageSizes({ 0: size });
    registerCanvas(tab.id, 0, canvas);
  }, [tab.kind, tab.sampleId, tab.id, renderWidth]);

  // Render Image file onto canvas
  useEffect(() => {
    if (tab.kind !== 'image' || !fileBuffer) return;
    const canvas = pageCanvasRefs.current[0];
    if (!canvas) return;

    const blob = new Blob([fileBuffer]);
    const url = URL.createObjectURL(blob);
    const img = new Image();
    img.onload = () => {
      const ratio = img.naturalHeight / Math.max(1, img.naturalWidth);
      const cssW = renderWidth;
      const cssH = Math.round(cssW * ratio);
      const dpr = Math.min(window.devicePixelRatio || 1, 2);

      canvas.width = Math.round(cssW * dpr);
      canvas.height = Math.round(cssH * dpr);
      canvas.style.width = `${cssW}px`;
      canvas.style.height = `${cssH}px`;
      const ctx = canvas.getContext('2d');
      if (ctx) {
        ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
        ctx.fillStyle = '#ffffff';
        ctx.fillRect(0, 0, cssW, cssH);
        ctx.drawImage(img, 0, 0, cssW, cssH);
      }
      setPageSizes({ 0: { width: cssW, height: cssH } });
      registerCanvas(tab.id, 0, canvas);
      URL.revokeObjectURL(url);
    };
    img.onerror = () => {
      setLoadError('Could not display this image.');
      URL.revokeObjectURL(url);
    };
    img.src = url;
  }, [tab.kind, fileBuffer, renderWidth, tab.id]);

  // Render DOCX with docx-preview
  useEffect(() => {
    if (tab.kind !== 'docx' || !fileBuffer || !docxHostRef.current) return;
    const host = docxHostRef.current;
    host.innerHTML = '';

    renderDocxAsync(fileBuffer.slice(0), host, undefined, {
      className: 'docx',
      inWrapper: true,
      ignoreWidth: false,
      ignoreHeight: false,
      breakPages: true,
    })
      .then(() => {
        const rect = host.getBoundingClientRect();
        setDocxSize({
          width: Math.max(200, Math.round(rect.width)),
          height: Math.max(400, Math.round(rect.height)),
        });
      })
      .catch((err) => {
        console.error('DOCX preview failed:', err);
        setLoadError('Could not preview this DOCX file. Try saving it as a PDF.');
      });
  }, [tab.kind, fileBuffer]);

  // Observe DOCX wrapper size so overlays track cleanly
  useEffect(() => {
    if (tab.kind !== 'docx' || !docxHostRef.current) return;
    const el = docxHostRef.current;
    const ro = new ResizeObserver(() => {
      const w = el.scrollWidth;
      const h = el.scrollHeight;
      if (w > 50 && h > 50) {
        setDocxSize({ width: w, height: h });
      }
    });
    ro.observe(el);
    return () => ro.disconnect();
  }, [tab.kind, fileBuffer]);

  // Scroll to requested page when page nav buttons are clicked
  useEffect(() => {
    const scroller = scrollRef.current;
    if (!scroller || tab.kind !== 'pdf') return;
    const target = scroller.querySelector(`[data-page-index="${tab.currentPage - 1}"]`);
    if (target) {
      target.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }
  }, [tab.currentPage, tab.kind]);

  const addStroke = (stroke: InkStroke) => {
    onUpdateTab(tab.id, (t) => ({ ...t, strokes: [...t.strokes, stroke] }), true);
  };

  const eraseStrokes = (ids: string[]) => {
    const set = new Set(ids);
    onUpdateTab(
      tab.id,
      (t) => ({ ...t, strokes: t.strokes.filter((s) => !set.has(s.id)) }),
      false
    );
  };

  const updateBox = (boxId: string, patch: Partial<WordBox>, pushHistory = false) => {
    onUpdateTab(
      tab.id,
      (t) => ({
        ...t,
        boxes: t.boxes.map((b) => (b.id === boxId ? { ...b, ...patch } : b)),
      }),
      pushHistory
    );
  };

  const deleteBox = (boxId: string) => {
    onUpdateTab(
      tab.id,
      (t) => ({
        ...t,
        boxes: t.boxes.filter((b) => b.id !== boxId),
      }),
      true
    );
    if (selectedBoxId === boxId) onSelectBox(null);
  };

  const boxInteractive = tool === 'select' || tool === 'textbox';

  const renderOverlayForPage = (pageIndex: number, size: PageSize, isCssScaled = false) => {
    const pageStrokes = tab.strokes.filter((s) => s.pageIndex === pageIndex);
    const pageBoxes = tab.boxes.filter((b) => b.pageIndex === pageIndex);
    const pointerW = isCssScaled ? size.width * tab.zoom : size.width;
    const pointerH = isCssScaled ? size.height * tab.zoom : size.height;

    return (
      <>
        <InkOverlay
          pageIndex={pageIndex}
          width={size.width}
          height={size.height}
          tool={tool}
          strokes={pageStrokes}
          drawingStyle={drawingStyle}
          onAddStroke={addStroke}
          onEraseStrokes={eraseStrokes}
          onCreateBoxFromRect={(rect, isHandwriting) =>
            onCreateBox(tab.id, pageIndex, rect, isHandwriting)
          }
          onBackgroundClick={() => onSelectBox(null)}
        />
        {pageBoxes.map((box) => (
          <WordBoxItem
            key={box.id}
            box={box}
            containerWidth={pointerW}
            containerHeight={pointerH}
            zoom={isCssScaled ? 1 : tab.zoom}
            isSelected={selectedBoxId === box.id && isFocusedPane}
            interactive={boxInteractive}
            showCorrections={showCorrections}
            onSelect={() => {
              onFocusPane();
              onSelectBox(box.id);
            }}
            onUpdate={(patch, push) => updateBox(box.id, patch, push)}
            onDelete={() => deleteBox(box.id)}
            onCheck={() => onCheckBox(tab.id, box.id)}
          />
        ))}
      </>
    );
  };

  return (
    <div
      onMouseDown={onFocusPane}
      onDragOver={(e) => {
        if (e.dataTransfer.types.includes('text/marktab-id')) {
          e.preventDefault();
          setDragTabHover(true);
        }
      }}
      onDragLeave={() => setDragTabHover(false)}
      onDrop={(e) => {
        const droppedId = e.dataTransfer.getData('text/marktab-id');
        if (droppedId && onDropTabOnPane) {
          e.preventDefault();
          onDropTabOnPane(droppedId);
        }
        setDragTabHover(false);
      }}
      className={[
        'relative flex h-full min-w-0 flex-1 flex-col bg-[#eef1f6] dark:bg-[#11161d]',
        paneRole !== 'single' && isFocusedPane
          ? 'ring-2 ring-inset ring-indigo-500/45'
          : '',
        dragTabHover ? 'ring-2 ring-inset ring-indigo-500' : '',
      ].join(' ')}
    >
      {/* Split Pane Sub-header (only shown in Side by Side mode) */}
      {paneRole !== 'single' && (
        <div className="no-print flex h-9 shrink-0 items-center justify-between gap-2 border-b border-slate-200/90 bg-slate-50/90 px-3 dark:border-slate-800 dark:bg-[#19202a]">
          <div className="flex min-w-0 items-center gap-2">
            <span
              className={`h-2 w-2 shrink-0 rounded-full ${
                paneRole === 'left' ? 'bg-indigo-500' : 'bg-violet-500'
              }`}
            />
            <span className="shrink-0 text-[10.5px] font-bold uppercase tracking-wider text-slate-400">
              {paneRole === 'left' ? 'Left' : 'Right'}
            </span>
            <select
              value={tab.id}
              onChange={(e) => onSwitchPaneTab?.(e.target.value)}
              className="max-w-[220px] truncate rounded-md border border-slate-200 bg-white px-2 py-0.5 text-[12px] font-medium text-slate-800 outline-none focus:border-indigo-500 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
            >
              {allTabs.map((t) => (
                <option key={t.id} value={t.id}>
                  {t.name}
                </option>
              ))}
            </select>
          </div>
          {paneRole === 'right' && onCloseSplit && (
            <button
              type="button"
              onClick={onCloseSplit}
              title="Close side-by-side pane"
              className="flex h-6 w-6 items-center justify-center rounded-md text-slate-400 hover:bg-slate-200/70 hover:text-slate-700 dark:hover:bg-slate-700 dark:hover:text-slate-200"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          )}
        </div>
      )}

      {/* Warning banner for legacy .doc */}
      {tab.warning && (
        <div className="no-print mx-auto mt-3 flex max-w-2xl items-center gap-2 rounded-xl border border-amber-300/70 bg-amber-50 px-3.5 py-2 text-[12px] text-amber-800 dark:border-amber-500/30 dark:bg-amber-500/10 dark:text-amber-200">
          <AlertTriangle className="h-4 w-4 shrink-0" />
          <span>{tab.warning}</span>
        </div>
      )}

      {/* Document Scroll Stage */}
      <div
        ref={scrollRef}
        className="flex-1 overflow-auto px-2.5 py-3 sm:px-6 sm:py-6"
      >
        {loading && (
          <div className="flex h-64 flex-col items-center justify-center gap-2 text-slate-500">
            <Loader2 className="h-6 w-6 animate-spin text-indigo-500" />
            <span className="text-[13px] font-medium">Opening {tab.name}...</span>
          </div>
        )}

        {loadError && !loading && (
          <div className="mx-auto mt-12 flex max-w-md flex-col items-center gap-2 rounded-2xl border border-rose-200 bg-white p-6 text-center shadow-sm dark:border-rose-500/30 dark:bg-[#1e2530]">
            <AlertTriangle className="h-8 w-8 text-rose-500" />
            <h3 className="text-[15px] font-bold text-slate-900 dark:text-white">
              Unable to render document
            </h3>
            <p className="text-[13px] text-slate-600 dark:text-slate-300">{loadError}</p>
          </div>
        )}

        {/* PDF Multi-Page Stack */}
        {!loading && !loadError && tab.kind === 'pdf' && (
          <div className="flex flex-col items-center gap-6 pb-16">
            {Array.from({ length: Math.max(1, tab.pageCount) }, (_, pageIndex) => {
              const size = pageSizes[pageIndex] || {
                width: renderWidth,
                height: Math.round(renderWidth * 1.294),
              };
              return (
                <div
                  key={pageIndex}
                  data-page-index={pageIndex}
                  style={{ width: `${size.width}px`, height: `${size.height}px` }}
                  className="relative shrink-0 rounded-[4px] bg-white shadow-[0_6px_26px_rgba(15,23,42,0.12)] dark:shadow-[0_10px_34px_rgba(0,0,0,0.48)]"
                >
                  <canvas
                    ref={(el) => {
                      pageCanvasRefs.current[pageIndex] = el;
                    }}
                    className="block rounded-[4px]"
                  />
                  {renderOverlayForPage(pageIndex, size)}
                  <span className="no-print pointer-events-none absolute -bottom-5 right-1 text-[10.5px] font-medium text-slate-400">
                    Page {pageIndex + 1} / {tab.pageCount}
                  </span>
                </div>
              );
            })}
          </div>
        )}

        {/* Sample Worksheet Canvas */}
        {!loading && !loadError && tab.kind === 'sample' && (
          <div className="flex flex-col items-center pb-16">
            <div
              style={{
                width: `${(pageSizes[0]?.width || renderWidth)}px`,
                height: `${(pageSizes[0]?.height || Math.round(renderWidth * 1.294))}px`,
              }}
              className="relative shrink-0 rounded-[4px] bg-white shadow-[0_6px_26px_rgba(15,23,42,0.12)] dark:shadow-[0_10px_34px_rgba(0,0,0,0.48)]"
            >
              <canvas
                ref={(el) => {
                  pageCanvasRefs.current[0] = el;
                }}
                className="block rounded-[4px]"
              />
              {renderOverlayForPage(0, pageSizes[0] || {
                width: renderWidth,
                height: Math.round(renderWidth * 1.294),
              })}
            </div>
          </div>
        )}

        {/* Image Worksheet Canvas */}
        {!loading && !loadError && tab.kind === 'image' && (
          <div className="flex flex-col items-center pb-16">
            <div
              style={{
                width: `${(pageSizes[0]?.width || renderWidth)}px`,
                height: `${(pageSizes[0]?.height || Math.round(renderWidth * 0.75))}px`,
              }}
              className="relative shrink-0 rounded-[4px] bg-white shadow-[0_6px_26px_rgba(15,23,42,0.12)] dark:shadow-[0_10px_34px_rgba(0,0,0,0.48)]"
            >
              <canvas
                ref={(el) => {
                  pageCanvasRefs.current[0] = el;
                }}
                className="block rounded-[4px]"
              />
              {renderOverlayForPage(0, pageSizes[0] || {
                width: renderWidth,
                height: Math.round(renderWidth * 0.75),
              })}
            </div>
          </div>
        )}

        {/* DOCX Rendered Preview with Normalized Annotation Overlay */}
        {!loading && !loadError && tab.kind === 'docx' && (
          <div className="flex flex-col items-center pb-16">
            <div
              className="docx-wrapper-custom relative origin-top"
              style={{
                transform: `scale(${tab.zoom})`,
                transformOrigin: 'top center',
              }}
            >
              <div ref={docxHostRef} className="min-h-[800px] min-w-[600px]" />
              {renderOverlayForPage(0, docxSize, true)}
            </div>
          </div>
        )}

        {/* Legacy DOC / TXT Formatted Document Sheet */}
        {!loading && !loadError && (tab.kind === 'doc' || tab.kind === 'txt') && (
          <div className="flex flex-col items-center pb-16">
            <div
              style={{
                width: `${renderWidth}px`,
                minHeight: `${Math.round(renderWidth * 1.294)}px`,
              }}
              className="relative shrink-0 rounded-[4px] bg-white p-12 text-slate-900 shadow-[0_6px_26px_rgba(15,23,42,0.12)] dark:shadow-[0_10px_34px_rgba(0,0,0,0.48)]"
            >
              <div className="mb-6 flex items-center gap-2 border-b border-slate-200 pb-4">
                <FileText className="h-5 w-5 text-blue-600" />
                <h1 className="text-[20px] font-bold tracking-tight">{tab.name}</h1>
              </div>
              <div className="whitespace-pre-wrap font-sans text-[14.5px] leading-relaxed text-slate-800">
                {tab.pageTexts[0] ||
                  'No readable text could be extracted from this file. Try converting it to .docx or .pdf.'}
              </div>
              {renderOverlayForPage(0, {
                width: renderWidth,
                height: Math.max(Math.round(renderWidth * 1.294), 900),
              })}
            </div>
          </div>
        )}
      </div>

      {/* Drop-tab visual indicator when dragging tab onto split pane */}
      {dragTabHover && (
        <div className="pointer-events-none absolute inset-3 z-50 flex items-center justify-center rounded-2xl border-2 border-dashed border-indigo-500 bg-indigo-500/10 backdrop-blur-[1px]">
          <span className="rounded-xl bg-indigo-600 px-4 py-2 text-[13px] font-semibold text-white shadow-lg">
            Drop tab to open here
          </span>
        </div>
      )}
    </div>
  );
};
