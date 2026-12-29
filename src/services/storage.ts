import { get, set, del } from 'idb-keyval';
import type {
  AISettings,
  AppMode,
  DocumentTab,
  GeneratedQuiz,
  SplitLayout,
  StudyGuide,
} from '../types';

const TABS_KEY = 'marktab_tabs_v1';
const QUIZZES_KEY = 'marktab_quizzes_v1';
const GUIDES_KEY = 'marktab_guides_v1';
const SETTINGS_KEY = 'marktab_ai_settings_v1';
const WORKSPACE_KEY = 'marktab_workspace_v1';
const FILE_PREFIX = 'marktab_file_';

export const DEFAULT_AI_SETTINGS: AISettings = {
  provider: 'gemini',
  geminiApiKey: (import.meta.env.VITE_GEMINI_API_KEY as string | undefined) || '',
  geminiModel: 'gemini-3.5-flash-lite',
  openaiApiKey: '',
  openaiBaseUrl: 'https://api.openai.com/v1',
  openaiModel: 'gpt-4o-mini',
  strictness: 'standard',
  showCorrections: true,
};

export interface WorkspaceState {
  activeTabId: string | null;
  secondaryTabId: string | null;
  splitLayout: SplitLayout;
  splitRatio: number;
  darkMode: boolean;
  appMode?: AppMode;
  showSourceInStudy?: boolean;
}

export async function saveTabFile(tabId: string, data: ArrayBuffer): Promise<void> {
  await set(`${FILE_PREFIX}${tabId}`, data);
}

export async function loadTabFile(tabId: string): Promise<ArrayBuffer | undefined> {
  return get<ArrayBuffer>(`${FILE_PREFIX}${tabId}`);
}

export async function deleteTabFile(tabId: string): Promise<void> {
  await del(`${FILE_PREFIX}${tabId}`);
}

export async function saveTabsMeta(tabs: DocumentTab[]): Promise<void> {
  try {
    // Strip transient grading flags before persisting
    const clean = tabs.map((t) => ({
      ...t,
      boxes: t.boxes.map((b) => ({ ...b, grading: false })),
    }));
    await set(TABS_KEY, clean);
  } catch (err) {
    console.warn('Failed to persist tabs:', err);
  }
}

export async function loadTabsMeta(): Promise<DocumentTab[] | null> {
  try {
    const data = await get<DocumentTab[]>(TABS_KEY);
    return Array.isArray(data) && data.length > 0 ? data : null;
  } catch {
    return null;
  }
}

export function saveAISettings(settings: AISettings): void {
  try {
    localStorage.setItem(SETTINGS_KEY, JSON.stringify(settings));
  } catch (err) {
    console.warn('Failed to save settings:', err);
  }
}

export function loadAISettings(): AISettings {
  try {
    const raw = localStorage.getItem(SETTINGS_KEY);
    if (!raw) return DEFAULT_AI_SETTINGS;
    const parsed = JSON.parse(raw) as Partial<AISettings>;
    const legacyModels = new Set(['gemini-2.5-flash', 'gemini-2.0-flash', 'gemini-1.5-flash']);
    const resolvedModel =
      !parsed.geminiModel || legacyModels.has(parsed.geminiModel)
        ? 'gemini-3.5-flash-lite'
        : parsed.geminiModel;
    return {
      ...DEFAULT_AI_SETTINGS,
      ...parsed,
      geminiModel: resolvedModel,
      geminiApiKey: parsed.geminiApiKey || DEFAULT_AI_SETTINGS.geminiApiKey,
    };
  } catch {
    return DEFAULT_AI_SETTINGS;
  }
}

export function saveWorkspaceState(state: WorkspaceState): void {
  try {
    localStorage.setItem(WORKSPACE_KEY, JSON.stringify(state));
  } catch {
    // ignore
  }
}

export function loadWorkspaceState(): Partial<WorkspaceState> {
  try {
    const raw = localStorage.getItem(WORKSPACE_KEY);
    return raw ? (JSON.parse(raw) as Partial<WorkspaceState>) : {};
  } catch {
    return {};
  }
}

export async function saveQuizzesMap(map: Record<string, GeneratedQuiz>): Promise<void> {
  try {
    const cleaned: Record<string, GeneratedQuiz> = {};
    for (const [k, q] of Object.entries(map)) {
      cleaned[k] = {
        ...q,
        questions: q.questions.map((item) => ({ ...item, grading: false })),
      };
    }
    await set(QUIZZES_KEY, cleaned);
  } catch (err) {
    console.warn('Failed to persist quizzes:', err);
  }
}

export async function loadQuizzesMap(): Promise<Record<string, GeneratedQuiz>> {
  try {
    const data = await get<Record<string, GeneratedQuiz>>(QUIZZES_KEY);
    return data && typeof data === 'object' ? data : {};
  } catch {
    return {};
  }
}

export async function saveGuidesMap(map: Record<string, StudyGuide>): Promise<void> {
  try {
    await set(GUIDES_KEY, map);
  } catch (err) {
    console.warn('Failed to persist study guides:', err);
  }
}

export async function loadGuidesMap(): Promise<Record<string, StudyGuide>> {
  try {
    const data = await get<Record<string, StudyGuide>>(GUIDES_KEY);
    return data && typeof data === 'object' ? data : {};
  } catch {
    return {};
  }
}
