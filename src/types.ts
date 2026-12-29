export type FileKind = 'pdf' | 'docx' | 'doc' | 'image' | 'txt' | 'sample';

export type ToolMode = 'select' | 'textbox' | 'pen' | 'highlighter' | 'eraser' | 'checkArea';

export type Verdict = 'correct' | 'incorrect' | 'partial';

export interface GradeResult {
  verdict: Verdict;
  question?: string;
  feedback: string;
  correction?: string | null;
  checkedBy: 'gemini' | 'openai' | 'answerKey';
  checkedAt: number;
  confidence?: number;
}

export interface WordBox {
  id: string;
  pageIndex: number; // 0-indexed page
  // Normalized coordinates (0..1 relative to rendered page dimensions)
  x: number;
  y: number;
  w: number;
  h: number;
  text: string;
  expectedAnswer?: string; // Optional answer key (great for sample quiz or offline check)
  fontSize?: number; // px at scale=1
  isHandwritingCheck?: boolean; // created via "Check Area" tool over mouse drawing
  grading?: boolean;
  grade?: GradeResult;
  error?: string;
}

export interface StrokePoint {
  x: number; // normalized 0..1
  y: number; // normalized 0..1
  p?: number; // stylus pressure 0..1 (Apple Pencil, Xiaomi Smart Pen, S Pen)
}

export interface InkStroke {
  id: string;
  pageIndex: number;
  tool: 'pen' | 'highlighter';
  color: string;
  width: number; // px at base width 800
  opacity: number;
  points: StrokePoint[];
}

export interface DocumentTab {
  id: string;
  name: string;
  kind: FileKind;
  size: number;
  createdAt: number;
  pageCount: number;
  currentPage: number; // 1-indexed
  zoom: number; // 0.5 .. 2.5
  boxes: WordBox[];
  strokes: InkStroke[];
  pageTexts: Record<number, string>; // extracted text per 0-indexed page for AI context
  // Transient / stored in IndexedDB separately as ArrayBuffer or data URL
  hasFileData?: boolean;
  sampleId?: 'math' | 'science';
  warning?: string;
}

export type AIProvider = 'gemini' | 'openai';

export interface AISettings {
  provider: AIProvider;
  geminiApiKey: string;
  geminiModel: string;
  openaiApiKey: string;
  openaiBaseUrl: string;
  openaiModel: string;
  strictness: 'lenient' | 'standard' | 'strict';
  showCorrections: boolean;
}

export type SplitLayout = 'single' | 'split';

export interface DrawingStyle {
  penColor: string;
  penWidth: number;
  highlighterColor: string;
  highlighterWidth: number;
  eraserWidth: number;
  stylusOnly?: boolean; // Palm rejection: ignore finger touches on drawing canvas so resting hand or scrolling won't draw
  pressureSensitive?: boolean; // Vary stroke thickness by stylus pressure
}

export type AppMode = 'annotate' | 'quiz' | 'study';

export type QuizQuestionType = 'mcq' | 'short' | 'fill_blank' | 'true_false';
export type QuizDifficulty = 'easy' | 'medium' | 'hard' | 'mixed';

export interface QuizConfig {
  count: number;
  difficulty: QuizDifficulty;
  types: QuizQuestionType[];
  focusPrompt: string;
  language: string;
}

export interface QuizQuestion {
  id: string;
  type: QuizQuestionType;
  difficulty: 'easy' | 'medium' | 'hard';
  topic: string;
  question: string;
  options?: string[]; // for mcq & true_false
  correctAnswer: string;
  hint?: string;
  explanation: string;
  sourceRef?: string; // e.g., "Page 2" or section title
  // User attempt state (saved per tab)
  userAnswer?: string;
  grading?: boolean;
  grade?: GradeResult;
}

export interface GeneratedQuiz {
  tabId: string;
  documentName: string;
  title: string;
  summary: string;
  createdAt: number;
  config: QuizConfig;
  questions: QuizQuestion[];
  isSamplePreview?: boolean;
  generatedBy: 'gemini' | 'openai' | 'sample';
}

export type StudyStyle = 'full_guide' | 'cram_sheet' | 'beginner_deep_dive' | 'formulas_defs';

export interface StudyConfig {
  style: StudyStyle;
  focusPrompt: string;
  language: string;
}

export interface StudySection {
  id: string;
  title: string;
  sourceRef?: string;
  summary: string;
  keyPoints: string[];
  explanation: string;
  example?: string;
  examTip?: string;
  commonMistake?: string;
  comparisonRows?: Array<{ aspect: string; detail: string }>;
}

export interface StudyTerm {
  term: string;
  definition: string;
  example?: string;
}

export interface StudyFormula {
  name: string;
  expression: string;
  whenToUse: string;
}

export interface StudyFlashcard {
  id: string;
  front: string;
  back: string;
  hint?: string;
  status?: 'new' | 'mastered' | 'review';
}

export interface StudyChecklistItem {
  id: string;
  text: string;
  checked?: boolean;
}

export interface StudyGuide {
  tabId: string;
  documentName: string;
  title: string;
  subtitle: string;
  estimatedMinutes: number;
  overview: string;
  keyTakeaways: string[];
  sections: StudySection[];
  keyTerms: StudyTerm[];
  formulas: StudyFormula[];
  flashcards: StudyFlashcard[];
  checklist: StudyChecklistItem[];
  createdAt: number;
  config: StudyConfig;
  isSamplePreview?: boolean;
  generatedBy: 'gemini' | 'openai' | 'sample';
}

export interface GoogleUserProfile {
  sub: string;
  name: string;
  email: string;
  picture?: string;
}

export type SyncState = 'idle' | 'syncing' | 'synced' | 'error';

export interface CloudBackupPayload {
  version: 1;
  savedAt: number;
  userEmail?: string;
  tabs: DocumentTab[];
  quizzesByTab: Record<string, GeneratedQuiz>;
  guidesByTab: Record<string, StudyGuide>;
  workspace: {
    activeTabId: string | null;
    secondaryTabId: string | null;
    splitLayout: SplitLayout;
    splitRatio: number;
    darkMode: boolean;
    appMode: AppMode;
    showSourceInStudy: boolean;
  };
  // Base64-encoded uploaded PDF/DOC buffers (for files <= 4 MB)
  filesBase64?: Record<string, string>;
}

