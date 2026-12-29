import React, { useCallback, useEffect, useRef, useState } from 'react';
import * as pdfjsLib from 'pdfjs-dist';
import pdfWorkerUrl from 'pdfjs-dist/build/pdf.worker.min.mjs?url';
import mammoth from 'mammoth';
import { UploadCloud, FilePlus2, Sparkles, CheckCircle2, AlertCircle, Info, X } from 'lucide-react';
import type {
  AISettings,
  AppMode,
  CloudBackupPayload,
  DocumentTab,
  DrawingStyle,
  GeneratedQuiz,
  GoogleUserProfile,
  InkStroke,
  QuizConfig,
  SplitLayout,
  StudyConfig,
  StudyGuide,
  SyncState,
  ToolMode,
  WordBox,
} from './types';
import {
  DEFAULT_AI_SETTINGS,
  deleteTabFile,
  loadAISettings,
  loadGuidesMap,
  loadQuizzesMap,
  loadTabFile,
  loadTabsMeta,
  loadWorkspaceState,
  saveAISettings,
  saveGuidesMap,
  saveQuizzesMap,
  saveTabFile,
  saveTabsMeta,
  saveWorkspaceState,
} from './services/storage';
import { createInitialSampleTabs } from './services/sampleDocs';
import { checkWithAI, hasConfiguredAIKey } from './services/aiChecker';
import {
  buildDocumentTextPayload,
  generateQuizFromDocument,
  generateStudyGuideFromDocument,
  gradeQuizQuestionAnswer,
} from './services/studyGenerator';
import {
  arrayBufferToBase64,
  base64ToArrayBuffer,
  downloadBackupFromDrive,
  loadGoogleClientId,
  loadStoredUser,
  loadSyncMeta,
  loadValidAccessToken,
  saveGoogleClientId,
  saveSyncMeta,
  signInWithGoogle,
  signOutGoogle,
  uploadBackupToDrive,
  type SyncMeta,
} from './services/googleAuthSync';
import {
  captureRegionSnapshot,
  detectFileKind,
  extractLegacyDocText,
  uid,
} from './utils/fileHelpers';
import { TabBar } from './components/TabBar';
import { ModeBar } from './components/ModeBar';
import { Toolbar } from './components/Toolbar';
import { DocumentPane } from './components/DocumentPane';
import { QuizModeView } from './components/QuizModeView';
import { StudyGuideView } from './components/StudyGuideView';
import { AISettingsModal } from './components/AISettingsModal';
import { AccountModal } from './components/AccountModal';

pdfjsLib.GlobalWorkerOptions.workerSrc = pdfWorkerUrl;

interface HistorySnapshot {
  boxes: WordBox[];
  strokes: InkStroke[];
}

interface ToastMessage {
  id: string;
  kind: 'info' | 'success' | 'error';
  text: string;
}

const DEFAULT_DRAWING_STYLE: DrawingStyle = {
  penColor: '#2563eb',
  penWidth: 2.5,
  highlighterColor: '#fde047',
  highlighterWidth: 18,
  eraserWidth: 20,
  stylusOnly: false,
  pressureSensitive: true,
};

export function App() {
  const [tabs, setTabs] = useState<DocumentTab[]>([]);
  const [hydrated, setHydrated] = useState(false);

  const [activeTabId, setActiveTabId] = useState<string | null>(null);
  const [secondaryTabId, setSecondaryTabId] = useState<string | null>(null);
  const [splitLayout, setSplitLayout] = useState<SplitLayout>('single');
  const [splitRatio, setSplitRatio] = useState(0.5);
  const [focusedPane, setFocusedPane] = useState<'left' | 'right'>('left');

  const [tool, setTool] = useState<ToolMode>('select');
  const [drawingStyle, setDrawingStyle] = useState<DrawingStyle>(DEFAULT_DRAWING_STYLE);
  const [selectedBoxId, setSelectedBoxId] = useState<string | null>(null);

  // Separate dedicated modes: Annotate | AI Quiz Mode | Study Guide Mode
  const [appMode, setAppMode] = useState<AppMode>('annotate');
  const [showSourceInStudy, setShowSourceInStudy] = useState(false);
  const [quizzesByTab, setQuizzesByTab] = useState<Record<string, GeneratedQuiz>>({});
  const [guidesByTab, setGuidesByTab] = useState<Record<string, StudyGuide>>({});
  const [generatingQuizTabId, setGeneratingQuizTabId] = useState<string | null>(null);
  const [generatingGuideTabId, setGeneratingGuideTabId] = useState<string | null>(null);

  const [aiSettings, setAISettings] = useState<AISettings>(() => loadAISettings());
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [darkMode, setDarkMode] = useState(false);

  // Google Sign-In & Drive Cloud Sync
  const [accountOpen, setAccountOpen] = useState(false);
  const [googleClientId, setGoogleClientId] = useState<string>(() => loadGoogleClientId());
  const [googleUser, setGoogleUser] = useState<GoogleUserProfile | null>(() => loadStoredUser());
  const [googleToken, setGoogleToken] = useState<string | null>(() => loadValidAccessToken());
  const [signingIn, setSigningIn] = useState(false);
  const [syncMeta, setSyncMeta] = useState<SyncMeta>(() => loadSyncMeta());
  const [syncState, setSyncState] = useState<SyncState>('idle');
  const [syncError, setSyncError] = useState<string | null>(null);
  const suppressAutoSyncRef = useRef(false);

  const [checkingAll, setCheckingAll] = useState(false);
  const [windowDragActive, setWindowDragActive] = useState(false);
  const [toasts, setToasts] = useState<ToastMessage[]>([]);

  const fileInputRef = useRef<HTMLInputElement>(null);
  const dragCounterRef = useRef(0);
  const canvasRegistryRef = useRef<Record<string, Record<number, HTMLCanvasElement | null>>>({});
  const splitContainerRef = useRef<HTMLDivElement>(null);
  const resizingSplitRef = useRef(false);

  // Per-tab Undo/Redo history stacks
  const historyRef = useRef<Record<string, { past: HistorySnapshot[]; future: HistorySnapshot[] }>>({});
  const [, bumpHistoryVersion] = useState(0);

  const pushToast = useCallback((text: string, kind: ToastMessage['kind'] = 'info') => {
    const id = uid('toast');
    setToasts((prev) => [...prev.slice(-3), { id, kind, text }]);
    setTimeout(() => {
      setToasts((prev) => prev.filter((t) => t.id !== id));
    }, 3600);
  }, []);

  // Hydrate tabs & workspace state from IndexedDB/localStorage
  useEffect(() => {
    const ws = loadWorkspaceState();
    if (typeof ws.darkMode === 'boolean') setDarkMode(ws.darkMode);
    if (typeof ws.splitRatio === 'number') setSplitRatio(ws.splitRatio);
    if (ws.appMode === 'annotate' || ws.appMode === 'quiz' || ws.appMode === 'study') {
      setAppMode(ws.appMode);
    }
    if (typeof ws.showSourceInStudy === 'boolean') {
      setShowSourceInStudy(ws.showSourceInStudy);
    }

    Promise.all([loadTabsMeta(), loadQuizzesMap(), loadGuidesMap()]).then(
      ([savedTabs, savedQuizzes, savedGuides]) => {
        const initial = savedTabs && savedTabs.length > 0 ? savedTabs : createInitialSampleTabs();
        setTabs(initial);
        setQuizzesByTab(savedQuizzes);
        setGuidesByTab(savedGuides);

        const primary =
          ws.activeTabId && initial.some((t) => t.id === ws.activeTabId)
            ? ws.activeTabId
            : initial[0]?.id || null;
        const secondary =
          ws.secondaryTabId && initial.some((t) => t.id === ws.secondaryTabId)
            ? ws.secondaryTabId
            : initial[1]?.id || initial[0]?.id || null;

        setActiveTabId(primary);
        setSecondaryTabId(secondary);
        if (ws.splitLayout === 'split' && initial.length >= 2) {
          setSplitLayout('split');
        }
        setHydrated(true);
      }
    );
  }, []);

  // Sync dark mode class on <html>
  useEffect(() => {
    document.documentElement.classList.toggle('dark', darkMode);
  }, [darkMode]);

  // Persist workspace metadata
  useEffect(() => {
    if (!hydrated) return;
    saveWorkspaceState({
      activeTabId,
      secondaryTabId,
      splitLayout,
      splitRatio,
      darkMode,
      appMode,
      showSourceInStudy,
    });
  }, [hydrated, activeTabId, secondaryTabId, splitLayout, splitRatio, darkMode, appMode, showSourceInStudy]);

  // Debounced persist of tabs metadata
  useEffect(() => {
    if (!hydrated) return;
    const timer = window.setTimeout(() => {
      saveTabsMeta(tabs);
    }, 280);
    return () => window.clearTimeout(timer);
  }, [hydrated, tabs]);

  // Debounced persist of quizzes & study guides
  useEffect(() => {
    if (!hydrated) return;
    const timer = window.setTimeout(() => {
      saveQuizzesMap(quizzesByTab);
    }, 300);
    return () => window.clearTimeout(timer);
  }, [hydrated, quizzesByTab]);

  useEffect(() => {
    if (!hydrated) return;
    const timer = window.setTimeout(() => {
      saveGuidesMap(guidesByTab);
    }, 300);
    return () => window.clearTimeout(timer);
  }, [hydrated, guidesByTab]);

  const registerCanvas = useCallback(
    (tabId: string, pageIndex: number, canvas: HTMLCanvasElement | null) => {
      if (!canvasRegistryRef.current[tabId]) {
        canvasRegistryRef.current[tabId] = {};
      }
      canvasRegistryRef.current[tabId][pageIndex] = canvas;
    },
    []
  );

  const focusedTabId =
    splitLayout === 'split'
      ? focusedPane === 'right'
        ? secondaryTabId || activeTabId
        : activeTabId
      : activeTabId;

  const focusedTab = tabs.find((t) => t.id === focusedTabId) || null;
  const leftTab = tabs.find((t) => t.id === activeTabId) || tabs[0] || null;
  const rightTab =
    tabs.find((t) => t.id === secondaryTabId) ||
    tabs.find((t) => t.id !== leftTab?.id) ||
    leftTab;

  const updateTab = useCallback(
    (tabId: string, updater: (t: DocumentTab) => DocumentTab, pushHistory = false) => {
      setTabs((prev) =>
        prev.map((tab) => {
          if (tab.id !== tabId) return tab;
          if (pushHistory) {
            if (!historyRef.current[tabId]) {
              historyRef.current[tabId] = { past: [], future: [] };
            }
            const h = historyRef.current[tabId];
            h.past.push({
              boxes: tab.boxes.map((b) => ({ ...b })),
              strokes: tab.strokes.map((s) => ({ ...s, points: [...s.points] })),
            });
            if (h.past.length > 40) h.past.shift();
            h.future = [];
            bumpHistoryVersion((v) => v + 1);
          }
          return updater(tab);
        })
      );
    },
    []
  );

  const canUndo = !!(
    focusedTabId &&
    historyRef.current[focusedTabId] &&
    historyRef.current[focusedTabId].past.length > 0
  );
  const canRedo = !!(
    focusedTabId &&
    historyRef.current[focusedTabId] &&
    historyRef.current[focusedTabId].future.length > 0
  );

  const handleUndo = useCallback(() => {
    if (!focusedTabId) return;
    const h = historyRef.current[focusedTabId];
    if (!h || h.past.length === 0) return;

    const current = tabs.find((t) => t.id === focusedTabId);
    if (!current) return;

    const prevSnap = h.past.pop()!;
    h.future.push({
      boxes: current.boxes.map((b) => ({ ...b })),
      strokes: current.strokes.map((s) => ({ ...s, points: [...s.points] })),
    });
    bumpHistoryVersion((v) => v + 1);

    setTabs((prev) =>
      prev.map((t) =>
        t.id === focusedTabId ? { ...t, boxes: prevSnap.boxes, strokes: prevSnap.strokes } : t
      )
    );
  }, [focusedTabId, tabs]);

  const handleRedo = useCallback(() => {
    if (!focusedTabId) return;
    const h = historyRef.current[focusedTabId];
    if (!h || h.future.length === 0) return;

    const current = tabs.find((t) => t.id === focusedTabId);
    if (!current) return;

    const nextSnap = h.future.pop()!;
    h.past.push({
      boxes: current.boxes.map((b) => ({ ...b })),
      strokes: current.strokes.map((s) => ({ ...s, points: [...s.points] })),
    });
    bumpHistoryVersion((v) => v + 1);

    setTabs((prev) =>
      prev.map((t) =>
        t.id === focusedTabId ? { ...t, boxes: nextSnap.boxes, strokes: nextSnap.strokes } : t
      )
    );
  }, [focusedTabId, tabs]);

  // Check a single box with AI (or Answer Key fallback)
  const checkBox = useCallback(
    async (tabId: string, boxId: string, silentNoKey = false): Promise<'correct' | 'incorrect' | 'partial' | 'error' | 'nokey'> => {
      const targetTab = tabs.find((t) => t.id === tabId);
      const targetBox = targetTab?.boxes.find((b) => b.id === boxId);
      if (!targetTab || !targetBox) return 'error';

      updateTab(
        tabId,
        (t) => ({
          ...t,
          boxes: t.boxes.map((b) =>
            b.id === boxId ? { ...b, grading: true, error: undefined } : b
          ),
        }),
        false
      );

      try {
        const pageCanvas = canvasRegistryRef.current[tabId]?.[targetBox.pageIndex] || null;
        const pageStrokes = targetTab.strokes.filter((s) => s.pageIndex === targetBox.pageIndex);
        const cropImageDataUrl = pageCanvas
          ? captureRegionSnapshot(pageCanvas, pageStrokes, targetBox)
          : undefined;

        const grade = await checkWithAI({
          box: targetBox,
          documentName: targetTab.name,
          pageText: targetTab.pageTexts[targetBox.pageIndex] || targetTab.pageTexts[0] || '',
          cropImageDataUrl,
          settings: aiSettings,
        });

        updateTab(
          tabId,
          (t) => ({
            ...t,
            boxes: t.boxes.map((b) =>
              b.id === boxId ? { ...b, grading: false, grade, error: undefined } : b
            ),
          }),
          false
        );
        return grade.verdict;
      } catch (err) {
        const msg = err instanceof Error ? err.message : 'Failed to check answer';
        if (msg === 'NO_API_KEY') {
          updateTab(
            tabId,
            (t) => ({
              ...t,
              boxes: t.boxes.map((b) => (b.id === boxId ? { ...b, grading: false } : b)),
            }),
            false
          );
          if (!silentNoKey) {
            pushToast('Add a Gemini API key to check any uploaded PDF or DOC.', 'info');
            setSettingsOpen(true);
          }
          return 'nokey';
        }
        updateTab(
          tabId,
          (t) => ({
            ...t,
            boxes: t.boxes.map((b) =>
              b.id === boxId ? { ...b, grading: false, error: msg } : b
            ),
          }),
          false
        );
        pushToast(msg, 'error');
        return 'error';
      }
    },
    [tabs, aiSettings, updateTab, pushToast]
  );

  // Create a new word box or handwriting check region
  const handleCreateBox = useCallback(
    (
      tabId: string,
      pageIndex: number,
      rect: { x: number; y: number; w: number; h: number },
      isHandwriting: boolean
    ) => {
      const id = uid('box');
      const newBox: WordBox = {
        id,
        pageIndex,
        x: rect.x,
        y: rect.y,
        w: rect.w,
        h: rect.h,
        text: '',
        fontSize: 14,
        isHandwritingCheck: isHandwriting,
      };

      updateTab(tabId, (t) => ({ ...t, boxes: [...t.boxes, newBox] }), true);
      setSelectedBoxId(id);

      // Return to select tool smoothly after creating a box so typing/dragging feels effortless
      if (!isHandwriting) {
        setTool('select');
      } else {
        // Trigger AI handwriting check immediately after drawing a Check Ink rectangle!
        if (!hasConfiguredAIKey(aiSettings)) {
          pushToast('Connect your Gemini API key to check handwritten answers!', 'info');
          setSettingsOpen(true);
        } else {
          // Slight tick so React commits the new box before checkBox reads it
          window.setTimeout(() => {
            setTabs((latestTabs) => {
              const t = latestTabs.find((x) => x.id === tabId);
              const b = t?.boxes.find((x) => x.id === id);
              if (t && b) {
                const pageCanvas = canvasRegistryRef.current[tabId]?.[pageIndex] || null;
                const pageStrokes = t.strokes.filter((s) => s.pageIndex === pageIndex);
                const cropImageDataUrl = pageCanvas
                  ? captureRegionSnapshot(pageCanvas, pageStrokes, b)
                  : undefined;

                checkWithAI({
                  box: b,
                  documentName: t.name,
                  pageText: t.pageTexts[pageIndex] || t.pageTexts[0] || '',
                  cropImageDataUrl,
                  settings: aiSettings,
                })
                  .then((grade) => {
                    updateTab(
                      tabId,
                      (cur) => ({
                        ...cur,
                        boxes: cur.boxes.map((x) =>
                          x.id === id ? { ...x, grading: false, grade, error: undefined } : x
                        ),
                      }),
                      false
                    );
                    pushToast(
                      grade.verdict === 'correct'
                        ? 'Handwriting marked correct! ✓'
                        : 'Handwriting checked — see feedback badge.',
                      grade.verdict === 'correct' ? 'success' : 'info'
                    );
                  })
                  .catch((err) => {
                    updateTab(
                      tabId,
                      (cur) => ({
                        ...cur,
                        boxes: cur.boxes.map((x) =>
                          x.id === id
                            ? {
                                ...x,
                                grading: false,
                                error: err instanceof Error ? err.message : 'Check failed',
                              }
                            : x
                        ),
                      }),
                      false
                    );
                  });
              }
              return latestTabs.map((cur) =>
                cur.id === tabId
                  ? {
                      ...cur,
                      boxes: cur.boxes.map((x) => (x.id === id ? { ...x, grading: true } : x)),
                    }
                  : cur
              );
            });
          }, 20);
        }
      }
    },
    [aiSettings, pushToast, updateTab]
  );

  // Check all word boxes on the focused tab
  const handleCheckAll = async () => {
    if (!focusedTab || focusedTab.boxes.length === 0) return;

    const needsKey =
      !hasConfiguredAIKey(aiSettings) &&
      focusedTab.boxes.some((b) => !b.expectedAnswer || b.isHandwritingCheck);

    if (needsKey && focusedTab.boxes.every((b) => !b.expectedAnswer || b.isHandwritingCheck)) {
      pushToast('Add a Gemini API key to check answers automatically.', 'info');
      setSettingsOpen(true);
      return;
    }

    setCheckingAll(true);
    let ok = 0;
    let wrong = 0;
    let partial = 0;

    // Check boxes sequentially (or small concurrency) to be friendly to rate limits
    for (const box of focusedTab.boxes) {
      if (!box.isHandwritingCheck && !box.text.trim() && !box.expectedAnswer) continue;
      const result = await checkBox(focusedTab.id, box.id, true);
      if (result === 'correct') ok++;
      else if (result === 'incorrect') wrong++;
      else if (result === 'partial') partial++;
      else if (result === 'nokey') {
        setSettingsOpen(true);
        break;
      }
    }

    setCheckingAll(false);
    if (ok + wrong + partial > 0) {
      pushToast(
        `Checked ${ok + wrong + partial} box${ok + wrong + partial === 1 ? '' : 'es'}: ${ok} ✓  ${wrong} ✗${partial ? `  ${partial} ~` : ''}`,
        wrong === 0 && partial === 0 ? 'success' : 'info'
      );
    }
  };

  // Multi-file upload handler (PDF, DOCX, DOC, TXT, Images)
  const ingestFiles = useCallback(
    async (fileList: FileList | File[]) => {
      const files = Array.from(fileList);
      if (files.length === 0) return;

      const addedTabs: DocumentTab[] = [];

      for (const file of files) {
        const kind = detectFileKind(file.name);
        if (!kind) {
          pushToast(`Unsupported file: ${file.name}`, 'error');
          continue;
        }

        try {
          const buffer = await file.arrayBuffer();
          const tabId = uid('tab');
          await saveTabFile(tabId, buffer);

          let pageCount = 1;
          const pageTexts: Record<number, string> = {};
          let warning: string | undefined;

          if (kind === 'pdf') {
            const doc = await pdfjsLib.getDocument({ data: buffer.slice(0) }).promise;
            pageCount = doc.numPages;
            // Extract text per page (cap at 60 pages for full exam packets / lecture decks)
            const extractLimit = Math.min(pageCount, 60);
            for (let p = 1; p <= extractLimit; p++) {
              const page = await doc.getPage(p);
              const tc = await page.getTextContent();
              pageTexts[p - 1] = tc.items
                .map((it) => ('str' in it ? it.str : ''))
                .join(' ')
                .replace(/\s+/g, ' ')
                .trim();
            }
            doc.destroy().catch(() => {});
          } else if (kind === 'docx') {
            try {
              const result = await mammoth.extractRawText({ arrayBuffer: buffer.slice(0) });
              pageTexts[0] = result.value || '';
            } catch {
              pageTexts[0] = '';
            }
          } else if (kind === 'doc') {
            pageTexts[0] = extractLegacyDocText(buffer);
            warning =
              'Legacy binary .doc detected — text extracted best-effort. For full formatting & tables, save as .docx or .pdf.';
          } else if (kind === 'txt') {
            pageTexts[0] = new TextDecoder().decode(buffer);
          }

          addedTabs.push({
            id: tabId,
            name: file.name,
            kind,
            size: file.size,
            createdAt: Date.now(),
            pageCount,
            currentPage: 1,
            zoom: 1,
            boxes: [],
            strokes: [],
            pageTexts,
            hasFileData: true,
            warning,
          });
        } catch (err) {
          console.error(err);
          pushToast(`Failed to open ${file.name}`, 'error');
        }
      }

      if (addedTabs.length > 0) {
        setTabs((prev) => {
          const next = [...prev, ...addedTabs];
          return next;
        });

        // Focus newest tab in currently focused pane
        if (splitLayout === 'split' && focusedPane === 'right') {
          setSecondaryTabId(addedTabs[addedTabs.length - 1].id);
        } else {
          setActiveTabId(addedTabs[addedTabs.length - 1].id);
          if (addedTabs.length >= 2 && !secondaryTabId) {
            setSecondaryTabId(addedTabs[addedTabs.length - 2].id);
          }
        }

        pushToast(
          addedTabs.length === 1
            ? `Opened "${addedTabs[0].name}" in a new tab`
            : `Opened ${addedTabs.length} files neatly as tabs`,
          'success'
        );
      }
    },
    [focusedPane, pushToast, secondaryTabId, splitLayout]
  );

  // Tab selection & reordering
  const handleSelectTab = (tabId: string) => {
    setSelectedBoxId(null);
    if (splitLayout === 'split') {
      if (tabId === activeTabId) {
        setFocusedPane('left');
      } else if (tabId === secondaryTabId) {
        setFocusedPane('right');
      } else if (focusedPane === 'right') {
        setSecondaryTabId(tabId);
      } else {
        setActiveTabId(tabId);
      }
    } else {
      setActiveTabId(tabId);
    }
  };

  // Collect compact page JPEG images for scanned PDFs / image worksheets when analyzing with AI
  const collectPageImagesForAI = useCallback(async (tab: DocumentTab): Promise<string[]> => {
    const { charCount } = buildDocumentTextPayload(tab);
    const needsVision = tab.kind === 'image' || charCount < 160;
    if (!needsVision) return [];

    const images: string[] = [];
    const registry = canvasRegistryRef.current[tab.id] || {};
    const maxPages = Math.min(tab.pageCount, 5);

    const canvasToJpeg = (src: HTMLCanvasElement): string => {
      const maxDim = 1024;
      const ratio = Math.min(1, maxDim / Math.max(src.width, src.height));
      const tmp = document.createElement('canvas');
      tmp.width = Math.max(1, Math.round(src.width * ratio));
      tmp.height = Math.max(1, Math.round(src.height * ratio));
      const ctx = tmp.getContext('2d');
      if (!ctx) return '';
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(0, 0, tmp.width, tmp.height);
      ctx.drawImage(src, 0, 0, tmp.width, tmp.height);
      return tmp.toDataURL('image/jpeg', 0.8);
    };

    for (let i = 0; i < maxPages; i++) {
      if (registry[i]) {
        const dataUrl = canvasToJpeg(registry[i]!);
        if (dataUrl) images.push(dataUrl);
      }
    }

    // If canvases aren't mounted (e.g., Show PDF is off) render directly from IndexedDB buffer
    if (images.length === 0 && (tab.kind === 'pdf' || tab.kind === 'image')) {
      const buf = await loadTabFile(tab.id);
      if (buf && tab.kind === 'pdf') {
        const doc = await pdfjsLib.getDocument({ data: buf.slice(0) }).promise;
        const limit = Math.min(doc.numPages, 5);
        for (let p = 1; p <= limit; p++) {
          const page = await doc.getPage(p);
          const vp = page.getViewport({ scale: 1.25 });
          const c = document.createElement('canvas');
          c.width = Math.round(vp.width);
          c.height = Math.round(vp.height);
          const ctx = c.getContext('2d');
          if (ctx) {
            ctx.fillStyle = '#ffffff';
            ctx.fillRect(0, 0, c.width, c.height);
            await page.render({ canvasContext: ctx, viewport: vp }).promise;
            images.push(canvasToJpeg(c));
          }
        }
        doc.destroy().catch(() => {});
      } else if (buf && tab.kind === 'image') {
        const blobUrl = URL.createObjectURL(new Blob([buf]));
        const dataUrl = await new Promise<string>((resolve) => {
          const img = new Image();
          img.onload = () => {
            const maxDim = 1024;
            const ratio = Math.min(1, maxDim / Math.max(img.naturalWidth, img.naturalHeight));
            const c = document.createElement('canvas');
            c.width = Math.max(1, Math.round(img.naturalWidth * ratio));
            c.height = Math.max(1, Math.round(img.naturalHeight * ratio));
            const ctx = c.getContext('2d');
            if (ctx) {
              ctx.fillStyle = '#ffffff';
              ctx.fillRect(0, 0, c.width, c.height);
              ctx.drawImage(img, 0, 0, c.width, c.height);
            }
            URL.revokeObjectURL(blobUrl);
            resolve(c.toDataURL('image/jpeg', 0.85));
          };
          img.onerror = () => {
            URL.revokeObjectURL(blobUrl);
            resolve('');
          };
          img.src = blobUrl;
        });
        if (dataUrl) images.push(dataUrl);
      }
    }

    return images;
  }, []);

  const handleGenerateQuiz = useCallback(
    async (tab: DocumentTab, config: QuizConfig) => {
      setGeneratingQuizTabId(tab.id);
      try {
        const pageImages = await collectPageImagesForAI(tab);
        const quiz = await generateQuizFromDocument(tab, config, aiSettings, pageImages);
        setQuizzesByTab((prev) => ({ ...prev, [tab.id]: quiz }));
        pushToast(
          quiz.isSamplePreview
            ? 'Loaded sample preview quiz — add a Gemini key for custom PDFs!'
            : `Generated ${quiz.questions.length} questions from ${tab.name}!`,
          'success'
        );
      } catch (err) {
        const msg = err instanceof Error ? err.message : 'Quiz generation failed.';
        if (msg === 'NO_API_KEY') {
          pushToast('Add a Gemini API key to generate questions from this document.', 'info');
          setSettingsOpen(true);
        } else {
          pushToast(msg, 'error');
        }
      } finally {
        setGeneratingQuizTabId(null);
      }
    },
    [aiSettings, collectPageImagesForAI, pushToast]
  );

  const handleQuizAnswerChange = useCallback((tabId: string, questionId: string, value: string) => {
    setQuizzesByTab((prev) => {
      const qz = prev[tabId];
      if (!qz) return prev;
      return {
        ...prev,
        [tabId]: {
          ...qz,
          questions: qz.questions.map((item) =>
            item.id === questionId
              ? { ...item, userAnswer: value, grade: undefined }
              : item
          ),
        },
      };
    });
  }, []);

  const handleCheckQuizQuestion = useCallback(
    async (tabId: string, questionId: string) => {
      const qz = quizzesByTab[tabId];
      const question = qz?.questions.find((x) => x.id === questionId);
      if (!question) return;

      setQuizzesByTab((prev) => {
        const cur = prev[tabId];
        if (!cur) return prev;
        return {
          ...prev,
          [tabId]: {
            ...cur,
            questions: cur.questions.map((x) =>
              x.id === questionId ? { ...x, grading: true } : x
            ),
          },
        };
      });

      const grade = await gradeQuizQuestionAnswer(question, question.userAnswer || '', aiSettings);
      setQuizzesByTab((prev) => {
        const cur = prev[tabId];
        if (!cur) return prev;
        return {
          ...prev,
          [tabId]: {
            ...cur,
            questions: cur.questions.map((x) =>
              x.id === questionId ? { ...x, grading: false, grade } : x
            ),
          },
        };
      });
    },
    [aiSettings, quizzesByTab]
  );

  const handleCheckAllQuiz = useCallback(
    async (tabId: string) => {
      const qz = quizzesByTab[tabId];
      if (!qz) return;
      let ok = 0;
      let wrong = 0;
      let partial = 0;

      for (const item of qz.questions) {
        if (!(item.userAnswer || '').trim()) continue;
        setQuizzesByTab((prev) => {
          const cur = prev[tabId];
          if (!cur) return prev;
          return {
            ...prev,
            [tabId]: {
              ...cur,
              questions: cur.questions.map((x) =>
                x.id === item.id ? { ...x, grading: true } : x
              ),
            },
          };
        });
        const grade = await gradeQuizQuestionAnswer(item, item.userAnswer || '', aiSettings);
        if (grade.verdict === 'correct') ok++;
        else if (grade.verdict === 'partial') partial++;
        else wrong++;

        setQuizzesByTab((prev) => {
          const cur = prev[tabId];
          if (!cur) return prev;
          return {
            ...prev,
            [tabId]: {
              ...cur,
              questions: cur.questions.map((x) =>
                x.id === item.id ? { ...x, grading: false, grade } : x
              ),
            },
          };
        });
      }

      if (ok + wrong + partial > 0) {
        pushToast(
          `Quiz checked: ${ok} ✓  ${wrong} ✗${partial ? `  ${partial} ~` : ''}`,
          wrong === 0 && partial === 0 ? 'success' : 'info'
        );
      }
    },
    [aiSettings, pushToast, quizzesByTab]
  );

  const handleGenerateStudyGuide = useCallback(
    async (tab: DocumentTab, config: StudyConfig) => {
      setGeneratingGuideTabId(tab.id);
      try {
        const pageImages = await collectPageImagesForAI(tab);
        const guide = await generateStudyGuideFromDocument(tab, config, aiSettings, pageImages);
        setGuidesByTab((prev) => ({ ...prev, [tab.id]: guide }));
        pushToast(
          guide.isSamplePreview
            ? 'Loaded sample study guide — add a Gemini key for custom PDFs!'
            : `Study guide ready for ${tab.name}!`,
          'success'
        );
      } catch (err) {
        const msg = err instanceof Error ? err.message : 'Study guide generation failed.';
        if (msg === 'NO_API_KEY') {
          pushToast('Add a Gemini API key to turn this document into a study guide.', 'info');
          setSettingsOpen(true);
        } else {
          pushToast(msg, 'error');
        }
      } finally {
        setGeneratingGuideTabId(null);
      }
    },
    [aiSettings, collectPageImagesForAI, pushToast]
  );

  const handleCloseTab = (tabId: string) => {
    setTabs((prev) => {
      const idx = prev.findIndex((t) => t.id === tabId);
      const next = prev.filter((t) => t.id !== tabId);

      if (tabId === activeTabId) {
        const fallback = next[Math.min(idx, next.length - 1)]?.id || null;
        setActiveTabId(fallback);
      }
      if (tabId === secondaryTabId) {
        const fallback = next.find((t) => t.id !== activeTabId)?.id || next[0]?.id || null;
        setSecondaryTabId(fallback);
      }
      if (next.length < 2) {
        setSplitLayout('single');
      }
      return next;
    });

    setQuizzesByTab((prev) => {
      if (!(tabId in prev)) return prev;
      const next = { ...prev };
      delete next[tabId];
      return next;
    });
    setGuidesByTab((prev) => {
      if (!(tabId in prev)) return prev;
      const next = { ...prev };
      delete next[tabId];
      return next;
    });

    deleteTabFile(tabId).catch(() => {});
    delete historyRef.current[tabId];
    delete canvasRegistryRef.current[tabId];
  };

  const handleReorderTabs = (fromId: string, toId: string) => {
    setTabs((prev) => {
      const fromIdx = prev.findIndex((t) => t.id === fromId);
      const toIdx = prev.findIndex((t) => t.id === toId);
      if (fromIdx === -1 || toIdx === -1) return prev;
      const copy = [...prev];
      const [moved] = copy.splice(fromIdx, 1);
      copy.splice(toIdx, 0, moved);
      return copy;
    });
  };

  const handleToggleSplit = () => {
    if (splitLayout === 'single') {
      if (tabs.length < 2) {
        pushToast('Upload another PDF or DOC to compare two tabs side by side!', 'info');
      }
      const other = tabs.find((t) => t.id !== activeTabId)?.id || activeTabId;
      setSecondaryTabId(other);
      setSplitLayout('split');
    } else {
      setSplitLayout('single');
      setFocusedPane('left');
    }
  };

  // Global keyboard shortcuts
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const tag = (e.target as HTMLElement | null)?.tagName;
      const isTyping = tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT';

      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'z') {
        if (isTyping) return;
        e.preventDefault();
        if (e.shiftKey) handleRedo();
        else handleUndo();
        return;
      }
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'y') {
        if (isTyping) return;
        e.preventDefault();
        handleRedo();
        return;
      }

      if (isTyping || settingsOpen || accountOpen || appMode !== 'annotate') return;

      switch (e.key.toLowerCase()) {
        case 'v':
          setTool('select');
          break;
        case 't':
          setTool('textbox');
          break;
        case 'p':
          setTool('pen');
          break;
        case 'h':
          setTool('highlighter');
          break;
        case 'e':
          setTool('eraser');
          break;
        case 'c':
          setTool('checkArea');
          break;
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [accountOpen, appMode, handleRedo, handleUndo, settingsOpen]);

  // Resizable split divider
  const startSplitResize = (e: React.PointerEvent) => {
    e.preventDefault();
    resizingSplitRef.current = true;
    const onMove = (ev: PointerEvent) => {
      if (!resizingSplitRef.current || !splitContainerRef.current) return;
      const rect = splitContainerRef.current.getBoundingClientRect();
      const ratio = (ev.clientX - rect.left) / Math.max(1, rect.width);
      setSplitRatio(Math.min(0.75, Math.max(0.25, ratio)));
    };
    const onUp = () => {
      resizingSplitRef.current = false;
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onUp);
    };
    window.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', onUp);
  };

  // Whole-window drag-and-drop file upload
  const onDragEnter = (e: React.DragEvent) => {
    if (!e.dataTransfer.types.includes('Files')) return;
    e.preventDefault();
    dragCounterRef.current++;
    setWindowDragActive(true);
  };
  const onDragLeave = (e: React.DragEvent) => {
    if (!e.dataTransfer.types.includes('Files')) return;
    e.preventDefault();
    dragCounterRef.current--;
    if (dragCounterRef.current <= 0) {
      dragCounterRef.current = 0;
      setWindowDragActive(false);
    }
  };
  const onDrop = (e: React.DragEvent) => {
    if (!e.dataTransfer.types.includes('Files')) return;
    e.preventDefault();
    dragCounterRef.current = 0;
    setWindowDragActive(false);
    if (e.dataTransfer.files?.length) {
      ingestFiles(e.dataTransfer.files);
    }
  };

  const restoreSampleTabs = () => {
    const samples = createInitialSampleTabs();
    setTabs(samples);
    setActiveTabId(samples[0].id);
    setSecondaryTabId(samples[1].id);
    pushToast('Loaded sample worksheets!', 'success');
  };

  // ==========================================
  // GOOGLE SIGN-IN, CLOUD SYNC & BACKUP
  // ==========================================

  const buildBackupPayload = useCallback(
    async (includeFiles: boolean): Promise<CloudBackupPayload> => {
      const filesBase64: Record<string, string> = {};
      if (includeFiles) {
        const MAX_SYNC_FILE_BYTES = 4 * 1024 * 1024; // 4 MB per file
        for (const t of tabs) {
          if (t.kind === 'sample') continue;
          try {
            const buf = await loadTabFile(t.id);
            if (buf && buf.byteLength <= MAX_SYNC_FILE_BYTES) {
              filesBase64[t.id] = arrayBufferToBase64(buf);
            }
          } catch {
            // skip unreadable files
          }
        }
      }

      return {
        version: 1,
        savedAt: Date.now(),
        userEmail: googleUser?.email,
        tabs: tabs.map((t) => ({
          ...t,
          boxes: t.boxes.map((b) => ({ ...b, grading: false })),
        })),
        quizzesByTab,
        guidesByTab,
        workspace: {
          activeTabId,
          secondaryTabId,
          splitLayout,
          splitRatio,
          darkMode,
          appMode,
          showSourceInStudy,
        },
        filesBase64: Object.keys(filesBase64).length > 0 ? filesBase64 : undefined,
      };
    },
    [
      tabs,
      quizzesByTab,
      guidesByTab,
      activeTabId,
      secondaryTabId,
      splitLayout,
      splitRatio,
      darkMode,
      appMode,
      showSourceInStudy,
      googleUser?.email,
    ]
  );

  const applyBackupPayload = useCallback(async (payload: CloudBackupPayload) => {
    suppressAutoSyncRef.current = true;

    if (payload.filesBase64) {
      for (const [tabId, b64] of Object.entries(payload.filesBase64)) {
        try {
          await saveTabFile(tabId, base64ToArrayBuffer(b64));
        } catch {
          // ignore
        }
      }
    }

    setTabs(payload.tabs);
    setQuizzesByTab(payload.quizzesByTab || {});
    setGuidesByTab(payload.guidesByTab || {});

    const ws = payload.workspace;
    if (ws) {
      setActiveTabId(ws.activeTabId || payload.tabs[0]?.id || null);
      setSecondaryTabId(ws.secondaryTabId || payload.tabs[1]?.id || null);
      setSplitLayout(ws.splitLayout === 'split' && payload.tabs.length >= 2 ? 'split' : 'single');
      if (typeof ws.splitRatio === 'number') setSplitRatio(ws.splitRatio);
      if (typeof ws.darkMode === 'boolean') setDarkMode(ws.darkMode);
      if (ws.appMode === 'annotate' || ws.appMode === 'quiz' || ws.appMode === 'study') {
        setAppMode(ws.appMode);
      }
      if (typeof ws.showSourceInStudy === 'boolean') setShowSourceInStudy(ws.showSourceInStudy);
    }

    window.setTimeout(() => {
      suppressAutoSyncRef.current = false;
    }, 1500);
  }, []);

  const handleSyncNow = useCallback(
    async (tokenOverride?: string, silent = false) => {
      const token = tokenOverride || googleToken;
      if (!token) {
        setAccountOpen(true);
        return;
      }
      setSyncState('syncing');
      setSyncError(null);
      try {
        const payload = await buildBackupPayload(syncMeta.includeFiles);
        const result = await uploadBackupToDrive(token, payload);
        const nextMeta = { ...syncMeta, lastSyncedAt: result.savedAt };
        setSyncMeta(nextMeta);
        saveSyncMeta(nextMeta);
        setSyncState('synced');
        if (!silent) {
          pushToast('Progress saved to your Google Drive!', 'success');
        }
      } catch (err) {
        const msg = err instanceof Error ? err.message : 'Cloud sync failed.';
        if (msg === 'TOKEN_EXPIRED') {
          setGoogleToken(null);
          setSyncState('error');
          setSyncError('Session expired — reconnect your Google account to sync.');
          if (!silent) pushToast('Google session expired. Click Reconnect in Account.', 'info');
        } else {
          setSyncState('error');
          setSyncError(msg);
          if (!silent) pushToast(msg, 'error');
        }
      }
    },
    [buildBackupPayload, googleToken, pushToast, syncMeta]
  );

  const handleRestoreFromCloud = useCallback(
    async (tokenOverride?: string, silentIfMissing = false) => {
      const token = tokenOverride || googleToken;
      if (!token) return;
      setSyncState('syncing');
      setSyncError(null);
      try {
        const backup = await downloadBackupFromDrive(token);
        if (!backup) {
          setSyncState('idle');
          if (!silentIfMissing) {
            pushToast('No saved cloud backup found yet — click Save to Cloud Now first!', 'info');
          }
          return false;
        }
        await applyBackupPayload(backup);
        const nextMeta = { ...syncMeta, lastSyncedAt: backup.savedAt };
        setSyncMeta(nextMeta);
        saveSyncMeta(nextMeta);
        setSyncState('synced');
        pushToast('Restored your saved progress from Google Drive!', 'success');
        return true;
      } catch (err) {
        const msg = err instanceof Error ? err.message : 'Restore failed.';
        if (msg === 'TOKEN_EXPIRED') {
          setGoogleToken(null);
          setSyncState('error');
          setSyncError('Session expired — reconnect your Google account.');
        } else {
          setSyncState('error');
          setSyncError(msg);
          pushToast(msg, 'error');
        }
        return false;
      }
    },
    [applyBackupPayload, googleToken, pushToast, syncMeta]
  );

  const handleGoogleSignIn = useCallback(async () => {
    if (!googleClientId.trim()) {
      pushToast('Paste your Google OAuth Client ID first.', 'info');
      return;
    }
    setSigningIn(true);
    setSyncError(null);
    try {
      const { user, accessToken } = await signInWithGoogle(googleClientId, 'select_account');
      setGoogleUser(user);
      setGoogleToken(accessToken);
      pushToast(`Signed in as ${user.name}!`, 'success');

      // Check if user already has a saved backup in Drive
      const existing = await downloadBackupFromDrive(accessToken).catch(() => null);
      if (existing) {
        const hasOnlySamples = tabs.every((t) => t.kind === 'sample');
        if (hasOnlySamples) {
          await applyBackupPayload(existing);
          const nextMeta = { ...syncMeta, lastSyncedAt: existing.savedAt };
          setSyncMeta(nextMeta);
          saveSyncMeta(nextMeta);
          setSyncState('synced');
          pushToast('Loaded your saved MarkTab progress from Google Drive!', 'success');
        } else {
          setSyncState('idle');
          pushToast('Signed in! Click "Restore from Cloud" or "Save to Cloud Now".', 'info');
        }
      } else {
        await handleSyncNow(accessToken, true);
      }
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Google sign-in failed.';
      if (msg === 'NO_CLIENT_ID') {
        pushToast('Add your Google OAuth Client ID to sign in.', 'info');
      } else {
        pushToast(msg, 'error');
      }
    } finally {
      setSigningIn(false);
    }
  }, [applyBackupPayload, googleClientId, handleSyncNow, pushToast, syncMeta, tabs]);

  const handleGoogleSignOut = useCallback(() => {
    signOutGoogle(googleToken);
    setGoogleUser(null);
    setGoogleToken(null);
    setSyncState('idle');
    setSyncError(null);
    pushToast('Signed out of Google. Your local progress stays saved.', 'info');
  }, [googleToken, pushToast]);

  const handleExportBackup = useCallback(async () => {
    const payload = await buildBackupPayload(true);
    const blob = new Blob([JSON.stringify(payload)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `MarkTab_Backup_${new Date().toISOString().slice(0, 10)}.json`;
    a.click();
    URL.revokeObjectURL(url);
    pushToast('Exported full backup file!', 'success');
  }, [buildBackupPayload, pushToast]);

  const handleImportBackup = useCallback(
    async (file: File) => {
      try {
        const text = await file.text();
        const data = JSON.parse(text) as CloudBackupPayload;
        if (!data || !Array.isArray(data.tabs)) {
          throw new Error('Invalid backup file format.');
        }
        await applyBackupPayload(data);
        pushToast(`Restored ${data.tabs.length} tab(s) from backup!`, 'success');
        setAccountOpen(false);
      } catch (err) {
        pushToast(err instanceof Error ? err.message : 'Could not import backup.', 'error');
      }
    },
    [applyBackupPayload, pushToast]
  );

  // Debounced auto-sync to Google Drive when signed in with active token
  useEffect(() => {
    if (!hydrated || !googleToken || !syncMeta.autoSync || suppressAutoSyncRef.current) return;
    const timer = window.setTimeout(() => {
      handleSyncNow(googleToken, true);
    }, 4500);
    return () => window.clearTimeout(timer);
  }, [hydrated, googleToken, syncMeta.autoSync, tabs, quizzesByTab, guidesByTab]);

  const aiConnected = hasConfiguredAIKey(aiSettings);

  return (
    <div
      className="flex h-[100dvh] w-screen flex-col overflow-hidden pb-[env(safe-area-inset-bottom,0px)]"
      onDragEnter={onDragEnter}
      onDragOver={(e) => {
        if (e.dataTransfer.types.includes('Files')) e.preventDefault();
      }}
      onDragLeave={onDragLeave}
      onDrop={onDrop}
    >
      {/* Hidden Multi-File Upload Input */}
      <input
        ref={fileInputRef}
        type="file"
        multiple
        accept=".pdf,.doc,.docx,.txt,.md,.png,.jpg,.jpeg,.webp"
        className="hidden"
        onChange={(e) => {
          if (e.target.files?.length) {
            ingestFiles(e.target.files);
            e.target.value = '';
          }
        }}
      />

      {/* Chrome-Style Top Tab Bar */}
      <TabBar
        tabs={tabs}
        activeTabId={activeTabId}
        secondaryTabId={secondaryTabId}
        splitLayout={splitLayout}
        focusedPane={focusedPane}
        appMode={appMode}
        aiConnected={aiConnected}
        darkMode={darkMode}
        googleUser={googleUser}
        syncState={syncState}
        onSelectTab={handleSelectTab}
        onCloseTab={handleCloseTab}
        onReorderTabs={handleReorderTabs}
        onUploadClick={() => fileInputRef.current?.click()}
        onToggleSplit={handleToggleSplit}
        onOpenSettings={() => setSettingsOpen(true)}
        onOpenAccount={() => setAccountOpen(true)}
        onToggleDarkMode={() => setDarkMode((d) => !d)}
      />

      {/* Dedicated 3-Mode Switcher (Annotate & Check | AI Quiz Mode | Study Guide Mode) */}
      <ModeBar
        mode={appMode}
        activeTab={focusedTab}
        hasQuiz={!!(focusedTab && quizzesByTab[focusedTab.id])}
        hasGuide={!!(focusedTab && guidesByTab[focusedTab.id])}
        showSourcePdf={showSourceInStudy}
        onModeChange={setAppMode}
        onToggleSourcePdf={() => setShowSourceInStudy((s) => !s)}
        onUploadClick={() => fileInputRef.current?.click()}
      />

      {/* Annotation Toolbar (only shown in Annotate & Check mode) */}
      {appMode === 'annotate' && (
        <Toolbar
          activeTab={focusedTab}
          tool={tool}
          drawingStyle={drawingStyle}
          canUndo={canUndo}
          canRedo={canRedo}
          checkingAll={checkingAll}
          onToolChange={setTool}
          onDrawingStyleChange={(patch) =>
            setDrawingStyle((prev) => ({ ...prev, ...patch }))
          }
          onUndo={handleUndo}
          onRedo={handleRedo}
          onClearInk={() => {
            if (!focusedTab) return;
            updateTab(focusedTab.id, (t) => ({ ...t, strokes: [] }), true);
            pushToast('Cleared drawings on this tab.', 'info');
          }}
          onZoomChange={(zoom) => {
            if (!focusedTab) return;
            updateTab(focusedTab.id, (t) => ({ ...t, zoom }), false);
          }}
          onPageChange={(page) => {
            if (!focusedTab) return;
            updateTab(
              focusedTab.id,
              (t) => ({ ...t, currentPage: Math.min(t.pageCount, Math.max(1, page)) }),
              false
            );
          }}
          onCheckAll={handleCheckAll}
          onClearGrades={() => {
            if (!focusedTab) return;
            updateTab(
              focusedTab.id,
              (t) => ({
                ...t,
                boxes: t.boxes.map((b) => ({ ...b, grade: undefined, error: undefined })),
              }),
              true
            );
          }}
          onUploadClick={() => fileInputRef.current?.click()}
          onPrint={() => window.print()}
        />
      )}

      {/* Main Workspace Stage (Annotate | AI Quiz Mode | Study Guide Mode) */}
      <main ref={splitContainerRef} className="print-flow relative flex min-h-0 flex-1 overflow-hidden">
        {tabs.length === 0 || !leftTab ? (
          <div className="flex flex-1 flex-col items-center justify-center bg-[#eef1f6] p-8 text-center dark:bg-[#11161d]">
            <div className="max-w-md rounded-3xl border border-dashed border-slate-300 bg-white/80 p-10 shadow-sm dark:border-slate-700 dark:bg-[#1e2530]">
              <div className="mx-auto mb-4 flex h-14 w-14 items-center justify-center rounded-2xl bg-gradient-to-br from-indigo-500 to-violet-600 text-white shadow-lg shadow-indigo-500/25">
                <FilePlus2 className="h-7 w-7" />
              </div>
              <h1 className="text-xl font-bold text-slate-900 dark:text-white">
                Upload PDFs or Word Docs
              </h1>
              <p className="mt-2 text-[13.5px] leading-relaxed text-slate-600 dark:text-slate-300">
                Drop multiple files at once to open them neatly side by side like Chrome tabs.
                Add word boxes, generate AI quizzes, or build complete exam study guides.
              </p>
              <div className="mt-6 flex flex-col gap-2.5 sm:flex-row sm:justify-center">
                <button
                  type="button"
                  onClick={() => fileInputRef.current?.click()}
                  className="inline-flex items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-indigo-600 to-violet-600 px-5 py-2.5 text-[13.5px] font-semibold text-white shadow-sm hover:from-indigo-500 hover:to-violet-500"
                >
                  <UploadCloud className="h-4 w-4" />
                  Choose Files
                </button>
                <button
                  type="button"
                  onClick={restoreSampleTabs}
                  className="inline-flex items-center justify-center gap-2 rounded-xl border border-slate-200 bg-white px-4 py-2.5 text-[13.5px] font-medium text-slate-700 hover:bg-slate-50 dark:border-slate-600 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700"
                >
                  <Sparkles className="h-4 w-4 text-indigo-500" />
                  Load Samples
                </button>
              </div>
            </div>
          </div>
        ) : appMode === 'quiz' && focusedTab ? (
          <>
            {showSourceInStudy && (
              <div className="no-print hidden w-[42%] shrink-0 border-r border-slate-200 dark:border-slate-700 lg:flex">
                <DocumentPane
                  tab={{ ...focusedTab, zoom: Math.min(focusedTab.zoom, 0.72) }}
                  allTabs={tabs}
                  paneRole="single"
                  isFocusedPane={false}
                  tool="select"
                  drawingStyle={drawingStyle}
                  selectedBoxId={null}
                  showCorrections={aiSettings.showCorrections}
                  onFocusPane={() => {}}
                  onSelectBox={() => {}}
                  onUpdateTab={updateTab}
                  onCreateBox={handleCreateBox}
                  onCheckBox={checkBox}
                  registerCanvas={registerCanvas}
                />
              </div>
            )}
            <QuizModeView
              key={focusedTab.id}
              tab={focusedTab}
              quiz={quizzesByTab[focusedTab.id] || null}
              generating={generatingQuizTabId === focusedTab.id}
              aiConnected={aiConnected}
              showSourcePdf={showSourceInStudy}
              onGenerateQuiz={(cfg) => handleGenerateQuiz(focusedTab, cfg)}
              onAnswerChange={(qId, val) => handleQuizAnswerChange(focusedTab.id, qId, val)}
              onCheckQuestion={(qId) => handleCheckQuizQuestion(focusedTab.id, qId)}
              onCheckAll={() => handleCheckAllQuiz(focusedTab.id)}
              onRetryMissed={() => {
                setQuizzesByTab((prev) => {
                  const cur = prev[focusedTab.id];
                  if (!cur) return prev;
                  return {
                    ...prev,
                    [focusedTab.id]: {
                      ...cur,
                      questions: cur.questions.map((x) =>
                        x.grade && x.grade.verdict !== 'correct'
                          ? { ...x, userAnswer: '', grade: undefined }
                          : x
                      ),
                    },
                  };
                });
              }}
              onResetQuiz={() => {
                setQuizzesByTab((prev) => {
                  const cur = prev[focusedTab.id];
                  if (!cur) return prev;
                  return {
                    ...prev,
                    [focusedTab.id]: {
                      ...cur,
                      questions: cur.questions.map((x) => ({
                        ...x,
                        userAnswer: '',
                        grade: undefined,
                      })),
                    },
                  };
                });
              }}
              onSwitchToStudy={() => setAppMode('study')}
              onOpenSettings={() => setSettingsOpen(true)}
            />
          </>
        ) : appMode === 'study' && focusedTab ? (
          <>
            {showSourceInStudy && (
              <div className="no-print hidden w-[42%] shrink-0 border-r border-slate-200 dark:border-slate-700 lg:flex">
                <DocumentPane
                  tab={{ ...focusedTab, zoom: Math.min(focusedTab.zoom, 0.72) }}
                  allTabs={tabs}
                  paneRole="single"
                  isFocusedPane={false}
                  tool="select"
                  drawingStyle={drawingStyle}
                  selectedBoxId={null}
                  showCorrections={aiSettings.showCorrections}
                  onFocusPane={() => {}}
                  onSelectBox={() => {}}
                  onUpdateTab={updateTab}
                  onCreateBox={handleCreateBox}
                  onCheckBox={checkBox}
                  registerCanvas={registerCanvas}
                />
              </div>
            )}
            <StudyGuideView
              key={focusedTab.id}
              tab={focusedTab}
              guide={guidesByTab[focusedTab.id] || null}
              generating={generatingGuideTabId === focusedTab.id}
              aiConnected={aiConnected}
              showSourcePdf={showSourceInStudy}
              onGenerateGuide={(cfg) => handleGenerateStudyGuide(focusedTab, cfg)}
              onUpdateGuide={(updater) =>
                setGuidesByTab((prev) => {
                  const cur = prev[focusedTab.id];
                  if (!cur) return prev;
                  return { ...prev, [focusedTab.id]: updater(cur) };
                })
              }
              onSwitchToQuiz={() => setAppMode('quiz')}
              onOpenSettings={() => setSettingsOpen(true)}
              onToast={pushToast}
            />
          </>
        ) : splitLayout === 'split' && rightTab ? (
          <>
            <div style={{ width: `${splitRatio * 100}%` }} className="flex min-w-0 flex-col">
              <DocumentPane
                tab={leftTab}
                allTabs={tabs}
                paneRole="left"
                isFocusedPane={focusedPane === 'left'}
                tool={tool}
                drawingStyle={drawingStyle}
                selectedBoxId={selectedBoxId}
                showCorrections={aiSettings.showCorrections}
                onFocusPane={() => setFocusedPane('left')}
                onSwitchPaneTab={(id) => setActiveTabId(id)}
                onDropTabOnPane={(id) => {
                  setActiveTabId(id);
                  setFocusedPane('left');
                }}
                onSelectBox={setSelectedBoxId}
                onUpdateTab={updateTab}
                onCreateBox={handleCreateBox}
                onCheckBox={checkBox}
                registerCanvas={registerCanvas}
              />
            </div>

            {/* Draggable vertical divider */}
            <div
              onPointerDown={startSplitResize}
              title="Drag to resize panes"
              className="no-print group relative z-20 flex w-2 shrink-0 cursor-col-resize items-center justify-center bg-slate-200/90 transition hover:bg-indigo-400/60 dark:bg-slate-800 dark:hover:bg-indigo-500/50"
            >
              <div className="h-10 w-0.5 rounded-full bg-slate-400/60 group-hover:bg-white dark:bg-slate-600" />
            </div>

            <div style={{ width: `${(1 - splitRatio) * 100}%` }} className="flex min-w-0 flex-col">
              <DocumentPane
                tab={rightTab}
                allTabs={tabs}
                paneRole="right"
                isFocusedPane={focusedPane === 'right'}
                tool={tool}
                drawingStyle={drawingStyle}
                selectedBoxId={selectedBoxId}
                showCorrections={aiSettings.showCorrections}
                onFocusPane={() => setFocusedPane('right')}
                onSwitchPaneTab={(id) => setSecondaryTabId(id)}
                onCloseSplit={() => {
                  setSplitLayout('single');
                  setFocusedPane('left');
                }}
                onDropTabOnPane={(id) => {
                  setSecondaryTabId(id);
                  setFocusedPane('right');
                }}
                onSelectBox={setSelectedBoxId}
                onUpdateTab={updateTab}
                onCreateBox={handleCreateBox}
                onCheckBox={checkBox}
                registerCanvas={registerCanvas}
              />
            </div>
          </>
        ) : (
          <DocumentPane
            tab={leftTab}
            allTabs={tabs}
            paneRole="single"
            isFocusedPane={true}
            tool={tool}
            drawingStyle={drawingStyle}
            selectedBoxId={selectedBoxId}
            showCorrections={aiSettings.showCorrections}
            onFocusPane={() => setFocusedPane('left')}
            onSelectBox={setSelectedBoxId}
            onUpdateTab={updateTab}
            onCreateBox={handleCreateBox}
            onCheckBox={checkBox}
            registerCanvas={registerCanvas}
          />
        )}

        {/* Helpful tiny status pill bottom-left (Annotate mode only) */}
        {focusedTab && appMode === 'annotate' && (
          <div className="no-print pointer-events-none fixed bottom-3 left-4 z-30 hidden items-center gap-2 rounded-full border border-slate-200/80 bg-white/90 px-3 py-1 text-[11px] font-medium text-slate-600 shadow-sm backdrop-blur-sm dark:border-slate-700/80 dark:bg-[#1e2530]/90 dark:text-slate-300 md:flex">
            {tool === 'select' && 'Click any box to type • Enter checks answer • Drag files anywhere to add tabs'}
            {tool === 'textbox' && 'Click or drag anywhere on the page to place a Word Box'}
            {tool === 'pen' && 'Write freely with your mouse • Ctrl+Z to undo'}
            {tool === 'highlighter' && 'Drag to highlight text cleanly'}
            {tool === 'eraser' && 'Drag over ink strokes to erase them'}
            {tool === 'checkArea' && 'Drag a rectangle around handwritten work to check with AI'}
          </div>
        )}
      </main>

      {/* Drag-and-Drop Multi-File Overlay */}
      {windowDragActive && (
        <div className="pointer-events-none fixed inset-0 z-50 flex items-center justify-center bg-indigo-600/15 p-8 backdrop-blur-[2px]">
          <div className="flex flex-col items-center gap-3 rounded-3xl border-2 border-dashed border-indigo-500 bg-white/95 px-12 py-10 shadow-2xl dark:bg-[#1e2530]/95">
            <UploadCloud className="h-12 w-12 text-indigo-600 dark:text-indigo-400" />
            <p className="text-lg font-bold text-slate-900 dark:text-white">
              Drop files to open as new tabs
            </p>
            <p className="text-[13px] text-slate-500 dark:text-slate-400">
              Supports PDF, DOCX, DOC, TXT &amp; images (multiple at once)
            </p>
          </div>
        </div>
      )}

      {/* AI Settings Modal */}
      <AISettingsModal
        open={settingsOpen}
        settings={aiSettings}
        onClose={() => setSettingsOpen(false)}
        onSave={(next) => {
          setAISettings(next);
          saveAISettings(next);
          pushToast(
            hasConfiguredAIKey(next)
              ? `Connected ${next.provider === 'gemini' ? 'Gemini AI' : 'AI provider'}!`
              : 'Settings saved.',
            'success'
          );
        }}
      />

      {/* Google Account & Cloud Sync Modal */}
      <AccountModal
        open={accountOpen}
        user={googleUser}
        clientId={googleClientId}
        syncState={syncState}
        syncError={syncError}
        syncMeta={syncMeta}
        signingIn={signingIn}
        hasActiveToken={!!googleToken}
        onClose={() => setAccountOpen(false)}
        onClientIdChange={(id) => {
          setGoogleClientId(id);
          saveGoogleClientId(id);
        }}
        onSignIn={handleGoogleSignIn}
        onSignOut={handleGoogleSignOut}
        onSyncNow={() => handleSyncNow(undefined, false)}
        onRestoreFromCloud={() => handleRestoreFromCloud(undefined, false)}
        onUpdateSyncMeta={(patch) => {
          const next = { ...syncMeta, ...patch };
          setSyncMeta(next);
          saveSyncMeta(next);
        }}
        onExportBackup={handleExportBackup}
        onImportBackup={handleImportBackup}
        onToast={pushToast}
      />

      {/* Toast Stack */}
      <div className="no-print fixed bottom-4 right-4 z-50 flex flex-col gap-2">
        {toasts.map((t) => (
          <div
            key={t.id}
            className={`animate-fade-slide-up flex items-center gap-2 rounded-xl border px-3.5 py-2.5 text-[12.5px] font-medium shadow-lg backdrop-blur-sm ${
              t.kind === 'success'
                ? 'border-emerald-200 bg-emerald-50/95 text-emerald-800 dark:border-emerald-500/30 dark:bg-emerald-950/90 dark:text-emerald-200'
                : t.kind === 'error'
                  ? 'border-rose-200 bg-rose-50/95 text-rose-800 dark:border-rose-500/30 dark:bg-rose-950/90 dark:text-rose-200'
                  : 'border-slate-200 bg-white/95 text-slate-800 dark:border-slate-700 dark:bg-[#1e2530]/95 dark:text-slate-100'
            }`}
          >
            {t.kind === 'success' && <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-500" />}
            {t.kind === 'error' && <AlertCircle className="h-4 w-4 shrink-0 text-rose-500" />}
            {t.kind === 'info' && <Info className="h-4 w-4 shrink-0 text-indigo-500" />}
            <span>{t.text}</span>
            <button
              type="button"
              onClick={() => setToasts((prev) => prev.filter((x) => x.id !== t.id))}
              className="ml-1 opacity-60 hover:opacity-100"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          </div>
        ))}
      </div>
    </div>
  );
}

export default App;
