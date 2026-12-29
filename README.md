# MarkTab — AI PDF & DOC Checker

Upload multiple PDFs, Word documents (`.docx` / `.doc`), text files, or worksheet images into neat Chrome-style tabs (and side-by-side Split View). Add editable word boxes, write freely with your mouse, and let AI mark your answers with crisp **✓** checkmarks and **✗** crosses.

## Features

- **Chrome-style Tabs & Side-by-Side Split View**: Upload multiple files at once (`+` button or drag-and-drop anywhere). Reorder tabs by dragging, and toggle **Side by Side** to compare two tabs simultaneously with a resizable divider.
- **Word Boxes**: Click or drag anywhere with the **Word Box (`T`)** tool to place editable text boxes, drag to move, resize corners, attach an optional offline Answer Key, and press `Enter` to check.
- **AI Checking (✓ / ✗)**:
  - Connects to **Google Gemini** (`gemini-2.5-flash` / `gemini-2.5-pro`) or any **OpenAI-compatible** endpoint.
  - Sends both extracted page text and a cropped visual snapshot around your box so AI understands diagrams, equations, and blanks.
  - Places animated green **✓** (correct), red **✗** (incorrect), or amber **~** (partial) badges with clickable explanation popovers and optional answer reveals.
- **Mouse Writing & Drawing**: Smooth **Write / Pen (`P`)**, **Highlighter (`H`)**, and **Eraser (`E`)** tools with color swatches, brush sizes, and Undo/Redo (`Ctrl+Z` / `Ctrl+Y`).
- **Check Handwritten Ink (`C`)**: Drag a box around handwritten mouse work so Gemini Vision grades it right on the page!
- **AI Quiz Mode**: Separate dedicated mode where AI analyzes the active PDF/DOC (including scanned PDFs/images via vision!) and generates customizable practice quizzes (Multiple Choice, True/False, Fill in the Blank, Short Answer) with difficulty, hints, explanations, page citations, instant ✓ / ✗ grading, score summary, weak-topic breakdown, and Retry Missed.
- **Study Guide Mode**: Separate dedicated mode where AI converts any exam PDF/DOC into structured learning material — Full Exam Study Guide, Cram Sheet, Beginner Deep-Dive, or Formulas & Definitions — complete with overview, key takeaways, worked examples, exam tips, common mistakes, searchable glossary, interactive 3D flip flashcards, exam readiness checklist, Markdown copy/download, and clean Print / Save PDF.
- **Show Source PDF Side-by-Side**: Toggle **Show PDF** in Quiz or Study Guide mode to view the original document next to your quiz or study guide.
- **Google Account Sign-In & Cloud Sync**: Click **Sign in** in the top-right tab bar to connect your Google account (via Google Identity Services OAuth 2.0) and privately sync all tabs, word boxes, ✓/✗ grades, ink drawings, generated quizzes, study guides, flashcard progress, checklists, and uploaded PDF/DOC files (up to 4 MB each) to your own Google Drive App Data folder. Also includes instant offline **Export / Import Backup (`.json`)**.
- **Auto-Saved Locally**: All uploaded documents, tabs, boxes, grades, drawings, generated quizzes, and study guides persist in IndexedDB/localStorage across page refreshes.

## Running Locally

```bash
npm install
npm run dev
```

Open the local URL printed by Vite (usually `http://localhost:5173`).

## Setting Up AI Checking

Click **Connect AI** in the top-right tab bar and paste your Google Gemini API key (free at https://aistudio.google.com/apikey). Your key stays strictly inside your browser's `localStorage`.

You can also test immediately using the two preloaded sample tabs (`Algebra_Practice.pdf` and `Science_Notes.docx`) or by attaching an **Answer Key** (`Key` icon) to any word box.
