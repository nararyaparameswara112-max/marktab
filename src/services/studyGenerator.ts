import type {
  AISettings,
  DocumentTab,
  GeneratedQuiz,
  GradeResult,
  QuizConfig,
  QuizQuestion,
  QuizQuestionType,
  StudyChecklistItem,
  StudyConfig,
  StudyFlashcard,
  StudyFormula,
  StudyGuide,
  StudySection,
  StudyTerm,
} from '../types';
import { hasConfiguredAIKey } from './aiChecker';
import { uid } from '../utils/fileHelpers';

const MAX_DOC_CHARS = 55_000;

function splitDataUrl(dataUrl: string): { mimeType: string; base64: string } | null {
  const m = dataUrl.match(/^data:([^;]+);base64,(.+)$/);
  if (!m) return null;
  return { mimeType: m[1], base64: m[2] };
}

export function buildDocumentTextPayload(tab: DocumentTab): { text: string; charCount: number } {
  const pageKeys = Object.keys(tab.pageTexts)
    .map(Number)
    .sort((a, b) => a - b);

  const parts: string[] = [];
  let total = 0;

  for (const idx of pageKeys) {
    const raw = (tab.pageTexts[idx] || '').trim();
    if (!raw) continue;
    const chunk = `--- Page ${idx + 1} ---\n${raw}`;
    if (total + chunk.length > MAX_DOC_CHARS) {
      const remain = MAX_DOC_CHARS - total;
      if (remain > 200) {
        parts.push(chunk.slice(0, remain) + '\n[...document truncated for length...]');
      }
      total = MAX_DOC_CHARS;
      break;
    }
    parts.push(chunk);
    total += chunk.length;
  }

  return { text: parts.join('\n\n'), charCount: total };
}

async function callAIJson(
  prompt: string,
  images: string[],
  settings: AISettings,
  temperature = 0.35
): Promise<{ json: Record<string, unknown>; provider: 'gemini' | 'openai' }> {
  if (!hasConfiguredAIKey(settings)) {
    throw new Error('NO_API_KEY');
  }

  if (settings.provider === 'gemini') {
    const model = settings.geminiModel.trim() || 'gemini-3.5-flash-lite';
    const url = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent?key=${encodeURIComponent(settings.geminiApiKey.trim())}`;

    const parts: Array<Record<string, unknown>> = [{ text: prompt }];
    for (const imgUrl of images.slice(0, 8)) {
      const parsed = splitDataUrl(imgUrl);
      if (parsed) {
        parts.push({
          inline_data: {
            mime_type: parsed.mimeType,
            data: parsed.base64,
          },
        });
      }
    }

    const res = await fetch(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        contents: [{ role: 'user', parts }],
        generationConfig: {
          temperature,
          responseMimeType: 'application/json',
        },
      }),
    });

    if (!res.ok) {
      let msg = `Gemini API error (${res.status})`;
      try {
        const err = (await res.json()) as { error?: { message?: string } };
        if (err.error?.message) msg = err.error.message;
      } catch {
        // ignore
      }
      throw new Error(msg);
    }

    const data = (await res.json()) as {
      candidates?: Array<{ content?: { parts?: Array<{ text?: string }> } }>;
    };
    const raw = data.candidates?.[0]?.content?.parts?.[0]?.text || '';
    return { json: extractJsonObject(raw), provider: 'gemini' };
  }

  // OpenAI-compatible
  const baseUrl = settings.openaiBaseUrl.replace(/\/+$/, '');
  const model = settings.openaiModel.trim() || 'gpt-4o-mini';
  const content: Array<Record<string, unknown>> = [{ type: 'text', text: prompt }];
  for (const imgUrl of images.slice(0, 6)) {
    content.push({ type: 'image_url', image_url: { url: imgUrl } });
  }

  const headers: Record<string, string> = { 'Content-Type': 'application/json' };
  if (settings.openaiApiKey.trim()) {
    headers.Authorization = `Bearer ${settings.openaiApiKey.trim()}`;
  }

  const res = await fetch(`${baseUrl}/chat/completions`, {
    method: 'POST',
    headers,
    body: JSON.stringify({
      model,
      temperature,
      response_format: { type: 'json_object' },
      messages: [
        {
          role: 'system',
          content:
            'You are an expert educator and exam prep tutor. Respond strictly with valid JSON matching the requested schema.',
        },
        { role: 'user', content },
      ],
    }),
  });

  if (!res.ok) {
    let msg = `AI API error (${res.status})`;
    try {
      const err = (await res.json()) as { error?: { message?: string } };
      if (err.error?.message) msg = err.error.message;
    } catch {
      // ignore
    }
    throw new Error(msg);
  }

  const data = (await res.json()) as {
    choices?: Array<{ message?: { content?: string } }>;
  };
  const raw = data.choices?.[0]?.message?.content || '';
  return { json: extractJsonObject(raw), provider: 'openai' };
}

function extractJsonObject(raw: string): Record<string, unknown> {
  const cleaned = raw
    .trim()
    .replace(/^```json\s*/i, '')
    .replace(/^```\s*/i, '')
    .replace(/```\s*$/i, '')
    .trim();
  const match = cleaned.match(/\{[\s\S]*\}/);
  if (!match) {
    throw new Error('AI returned an unexpected response format. Please try regenerating.');
  }
  return JSON.parse(match[0]) as Record<string, unknown>;
}

function str(val: unknown, fallback = ''): string {
  return typeof val === 'string' && val.trim() ? val.trim() : fallback;
}

function strArr(val: unknown): string[] {
  if (!Array.isArray(val)) return [];
  return val.map((x) => (typeof x === 'string' ? x.trim() : String(x ?? '').trim())).filter(Boolean);
}

// ==========================================
// QUIZ GENERATOR
// ==========================================

export async function generateQuizFromDocument(
  tab: DocumentTab,
  config: QuizConfig,
  settings: AISettings,
  pageImages: string[] = []
): Promise<GeneratedQuiz> {
  if (!hasConfiguredAIKey(settings)) {
    if (tab.kind === 'sample' && tab.sampleId) {
      return buildSampleQuiz(tab, config);
    }
    throw new Error('NO_API_KEY');
  }

  const { text, charCount } = buildDocumentTextPayload(tab);
  if (charCount < 20 && pageImages.length === 0) {
    throw new Error(
      'This document has no readable text or images yet. Try opening the PDF pages first or uploading a readable PDF/DOCX.'
    );
  }

  const typeLabels: Record<QuizQuestionType, string> = {
    mcq: 'mcq (4-option multiple choice)',
    short: 'short (open short-answer question)',
    fill_blank: 'fill_blank (fill in the blank sentence with "____")',
    true_false: 'true_false (True or False statement)',
  };

  const allowedTypes = config.types.length > 0 ? config.types : (['mcq', 'short'] as QuizQuestionType[]);
  const typeInstruction = allowedTypes.map((t) => typeLabels[t]).join(', ');

  const difficultyGuide =
    config.difficulty === 'mixed'
      ? 'Use a realistic mix of easy, medium, and hard questions progressing in difficulty.'
      : `Make every question "${config.difficulty}" difficulty.`;

  const langRule =
    config.language && config.language !== 'auto'
      ? `Write all questions, options, hints, and explanations in ${config.language}.`
      : 'Match the primary language of the document.';

  const focusRule = config.focusPrompt.trim()
    ? `Special user focus instruction: "${config.focusPrompt.trim()}"`
    : 'Cover the most important concepts, facts, definitions, and problem-solving skills evenly across the document.';

  const prompt = `You are an expert teacher creating a practice exam quiz from the uploaded document "${tab.name}".

Requirements:
- Generate EXACTLY ${config.count} high-quality, non-repetitive questions strictly grounded in the document content.
- Allowed question types: ${typeInstruction}. Distribute them nicely across the set.
- ${difficultyGuide}
- ${focusRule}
- ${langRule}
- For "mcq": provide exactly 4 plausible, distinct options in "options", and set "correctAnswer" to the EXACT text of the correct option.
- For "true_false": set "options" to ["True", "False"], and set "correctAnswer" to "True" or "False".
- For "fill_blank": include "____" inside "question" where the missing word/phrase goes, and put the expected word/phrase in "correctAnswer".
- For "short": provide a concise ideal answer in "correctAnswer".
- Include a helpful "hint" (without giving away the exact answer) and a clear "explanation" referencing why it is right.
- Include "sourceRef" (e.g., "Page 2" or the section heading) when identifiable.

${text ? `Document text:\n"""\n${text}\n"""` : 'Analyze the attached document page images directly.'}
${pageImages.length > 0 && text ? `\n(${pageImages.length} document page image(s) are also attached to capture diagrams, equations, or scanned content.)` : ''}

Return ONLY valid JSON with this exact schema:
{
  "title": "Short engaging quiz title",
  "summary": "1 sentence describing what this quiz tests",
  "questions": [
    {
      "type": "mcq" | "short" | "fill_blank" | "true_false",
      "difficulty": "easy" | "medium" | "hard",
      "topic": "Short topic tag",
      "question": "Question text",
      "options": ["Option A", "Option B", "Option C", "Option D"],
      "correctAnswer": "Exact correct answer",
      "hint": "Helpful clue",
      "explanation": "Why this is the right answer",
      "sourceRef": "Page 1"
    }
  ]
}`;

  const { json, provider } = await callAIJson(prompt, pageImages, settings, 0.45);
  const rawQuestions = Array.isArray(json.questions) ? json.questions : [];

  if (rawQuestions.length === 0) {
    throw new Error('AI did not return any questions. Please try again.');
  }

  const questions: QuizQuestion[] = rawQuestions.map((item, idx) => {
    const obj = (item || {}) as Record<string, unknown>;
    const rawType = String(obj.type || 'mcq').toLowerCase();
    const type: QuizQuestionType =
      rawType === 'short' || rawType === 'fill_blank' || rawType === 'true_false' || rawType === 'mcq'
        ? rawType
        : 'mcq';

    const rawDiff = String(obj.difficulty || 'medium').toLowerCase();
    const difficulty: 'easy' | 'medium' | 'hard' =
      rawDiff === 'easy' || rawDiff === 'hard' ? rawDiff : 'medium';

    let options = strArr(obj.options);
    if (type === 'true_false') {
      options = options.length === 2 ? options : ['True', 'False'];
    } else if (type === 'mcq' && options.length < 2) {
      options = ['True', 'False'];
    }

    return {
      id: uid(`q${idx}`),
      type,
      difficulty,
      topic: str(obj.topic, 'Core Concept'),
      question: str(obj.question, `Question ${idx + 1}`),
      options: type === 'mcq' || type === 'true_false' ? options : undefined,
      correctAnswer: str(obj.correctAnswer, options[0] || ''),
      hint: str(obj.hint) || undefined,
      explanation: str(obj.explanation, 'Review the referenced section in your document.'),
      sourceRef: str(obj.sourceRef) || undefined,
    };
  });

  return {
    tabId: tab.id,
    documentName: tab.name,
    title: str(json.title, `Practice Quiz: ${tab.name}`),
    summary: str(json.summary, `${questions.length} AI-generated questions from your document.`),
    createdAt: Date.now(),
    config,
    questions,
    generatedBy: provider,
  };
}

export async function gradeQuizQuestionAnswer(
  question: QuizQuestion,
  userAnswer: string,
  settings: AISettings
): Promise<GradeResult> {
  const cleanedUser = userAnswer.trim();
  const cleanedTarget = question.correctAnswer.trim();

  if (!cleanedUser) {
    return {
      verdict: 'incorrect',
      feedback: 'No answer entered yet.',
      correction: cleanedTarget,
      checkedBy: 'answerKey',
      checkedAt: Date.now(),
    };
  }

  // Exact/instant grading for MCQ and True/False
  if (question.type === 'mcq' || question.type === 'true_false') {
    const isRight = cleanedUser.toLowerCase() === cleanedTarget.toLowerCase();
    return {
      verdict: isRight ? 'correct' : 'incorrect',
      feedback: isRight ? question.explanation || 'Correct!' : question.explanation || 'Not quite right.',
      correction: isRight ? null : cleanedTarget,
      checkedBy: 'answerKey',
      checkedAt: Date.now(),
      confidence: 1,
    };
  }

  // Quick normalized match check first (instant!)
  const norm = (s: string) =>
    s
      .toLowerCase()
      .replace(/[.,;!?]+$/g, '')
      .replace(/\s+/g, ' ')
      .trim();

  if (norm(cleanedUser) === norm(cleanedTarget)) {
    return {
      verdict: 'correct',
      feedback: question.explanation || 'Spot on!',
      correction: null,
      checkedBy: 'answerKey',
      checkedAt: Date.now(),
      confidence: 1,
    };
  }

  // Use AI semantic grading for short answers / fill-in-blanks when API key is configured
  if (hasConfiguredAIKey(settings)) {
    const prompt = `Grade this student's quiz answer fairly.
Question: "${question.question}"
Expected answer: "${cleanedTarget}"
Student's answer: "${cleanedUser}"
Strictness: ${settings.strictness}

Return ONLY valid JSON:
{
  "verdict": "correct" | "partial" | "incorrect",
  "feedback": "1-2 concise helpful sentences explaining why",
  "correction": "expected concise answer if incorrect or partial, otherwise null"
}`;
    try {
      const { json, provider } = await callAIJson(prompt, [], settings, 0.1);
      const rawV = String(json.verdict || '').toLowerCase();
      const verdict = rawV === 'correct' ? 'correct' : rawV === 'partial' ? 'partial' : 'incorrect';
      return {
        verdict,
        feedback: str(json.feedback, question.explanation || 'Checked by AI.'),
        correction: verdict === 'correct' ? null : str(json.correction, cleanedTarget),
        checkedBy: provider,
        checkedAt: Date.now(),
      };
    } catch {
      // fall through to local comparison below
    }
  }

  // Local fallback comparison (word overlap check)
  const targetWords = norm(cleanedTarget).split(' ').filter((w) => w.length > 2);
  const userNorm = norm(cleanedUser);
  const matched = targetWords.filter((w) => userNorm.includes(w));
  const overlap = targetWords.length > 0 ? matched.length / targetWords.length : 0;

  return {
    verdict: overlap >= 0.75 ? 'partial' : 'incorrect',
    feedback:
      overlap >= 0.75
        ? `Close! ${question.explanation}`
        : question.explanation || 'Compare your answer with the expected response.',
    correction: cleanedTarget,
    checkedBy: 'answerKey',
    checkedAt: Date.now(),
  };
}

// ==========================================
// STUDY GUIDE GENERATOR
// ==========================================

export async function generateStudyGuideFromDocument(
  tab: DocumentTab,
  config: StudyConfig,
  settings: AISettings,
  pageImages: string[] = []
): Promise<StudyGuide> {
  if (!hasConfiguredAIKey(settings)) {
    if (tab.kind === 'sample' && tab.sampleId) {
      return buildSampleStudyGuide(tab, config);
    }
    throw new Error('NO_API_KEY');
  }

  const { text, charCount } = buildDocumentTextPayload(tab);
  if (charCount < 20 && pageImages.length === 0) {
    throw new Error(
      'This document has no readable text or images yet. Try opening the PDF pages first or uploading a readable PDF/DOCX.'
    );
  }

  const styleDescriptions: Record<StudyConfig['style'], string> = {
    full_guide:
      'Create a comprehensive, exam-ready full study guide covering every major topic deeply with clear explanations, worked examples, memory tips, common pitfalls, glossary terms, formulas/rules (if applicable), flashcards, and a readiness checklist.',
    cram_sheet:
      'Create a punchy, high-yield last-minute cram sheet focusing on the highest-exam-value facts, crisp bullet points, rapid comparisons, must-memorize rules/formulas, and quick-recall flashcards.',
    beginner_deep_dive:
      'Create a crystal-clear beginner-friendly learning guide that explains concepts from first principles using analogies, step-by-step explanations, concrete examples, and zero unexplained jargon.',
    formulas_defs:
      'Focus heavily on structured key terms, precise definitions, formulas/equations/rules, when to apply each one, and common mistakes when using them on exams.',
  };

  const langRule =
    config.language && config.language !== 'auto'
      ? `Write the ENTIRE study guide in ${config.language}.`
      : 'Match the primary language of the document.';

  const focusRule = config.focusPrompt.trim()
    ? `Student's specific exam/study request: "${config.focusPrompt.trim()}"`
    : 'Organize the material logically from foundational ideas to advanced details so a student can master the entire document for an exam.';

  const prompt = `You are a world-class university tutor turning the uploaded document "${tab.name}" into structured learning material / an exam study guide.

Style Goal: ${styleDescriptions[config.style]}
${focusRule}
${langRule}

Be thorough, accurate, well-structured, and strictly faithful to the document (no hallucinated unrelated material). Include page/section references (e.g. "Page 2") whenever helpful.

${text ? `Document text:\n"""\n${text}\n"""` : 'Analyze the attached document page images directly.'}
${pageImages.length > 0 && text ? `\n(${pageImages.length} document page image(s) are also attached to capture diagrams, equations, or scanned content.)` : ''}

Return ONLY valid JSON with this exact schema:
{
  "title": "Clear Study Guide Title",
  "subtitle": "Short scope description",
  "estimatedMinutes": 25,
  "overview": "2-4 sentence big-picture summary explaining what this exam/material covers and why it matters",
  "keyTakeaways": ["High-yield takeaway 1", "Takeaway 2", "... (4 to 7 bullets)"],
  "sections": [
    {
      "title": "Section Title",
      "sourceRef": "Pages 1-2",
      "summary": "1 sentence takeaway for this section",
      "keyPoints": ["Concise bullet 1", "Bullet 2", "Bullet 3"],
      "explanation": "Clear multi-sentence teaching explanation breaking down the concept thoroughly",
      "example": "Optional concrete worked example or application (or empty string)",
      "examTip": "Optional smart exam tip / mnemonic (or empty string)",
      "commonMistake": "Optional trap students often fall into (or empty string)",
      "comparisonRows": [{"aspect": "Concept / Term", "detail": "Key distinction or value"}]
    }
  ],
  "keyTerms": [
    {"term": "Term", "definition": "Clear definition", "example": "Optional quick example"}
  ],
  "formulas": [
    {"name": "Formula or Rule Name", "expression": "e.g., F = m × a", "whenToUse": "When solving force/acceleration problems"}
  ],
  "flashcards": [
    {"front": "Recall prompt / term / question", "back": "Clear concise answer", "hint": "Optional subtle hint"}
  ],
  "checklist": [
    "I can explain ... in my own words",
    "I can solve problems involving ..."
  ]
}

Guidelines for lengths:
- 4 to 8 thorough sections (proportional to document size).
- 6 to 14 keyTerms.
- 0 to 10 formulas/rules (leave empty array [] if the document truly has no formulas/rules/laws).
- 6 to 12 flashcards ideal for active recall.
- 5 to 10 checklist items.`;

  const { json, provider } = await callAIJson(prompt, pageImages, settings, 0.35);

  const rawSections = Array.isArray(json.sections) ? json.sections : [];
  const sections: StudySection[] = rawSections.map((s, idx) => {
    const obj = (s || {}) as Record<string, unknown>;
    const compRaw = Array.isArray(obj.comparisonRows) ? obj.comparisonRows : [];
    const comparisonRows = compRaw
      .map((r) => {
        const ro = (r || {}) as Record<string, unknown>;
        return { aspect: str(ro.aspect), detail: str(ro.detail) };
      })
      .filter((r) => r.aspect && r.detail);

    return {
      id: uid(`sec${idx}`),
      title: str(obj.title, `Topic ${idx + 1}`),
      sourceRef: str(obj.sourceRef) || undefined,
      summary: str(obj.summary),
      keyPoints: strArr(obj.keyPoints),
      explanation: str(obj.explanation),
      example: str(obj.example) || undefined,
      examTip: str(obj.examTip) || undefined,
      commonMistake: str(obj.commonMistake) || undefined,
      comparisonRows: comparisonRows.length > 0 ? comparisonRows : undefined,
    };
  });

  const rawTerms = Array.isArray(json.keyTerms) ? json.keyTerms : [];
  const keyTerms: StudyTerm[] = rawTerms
    .map((t) => {
      const obj = (t || {}) as Record<string, unknown>;
      return {
        term: str(obj.term),
        definition: str(obj.definition),
        example: str(obj.example) || undefined,
      };
    })
    .filter((t) => t.term && t.definition);

  const rawFormulas = Array.isArray(json.formulas) ? json.formulas : [];
  const formulas: StudyFormula[] = rawFormulas
    .map((f) => {
      const obj = (f || {}) as Record<string, unknown>;
      return {
        name: str(obj.name),
        expression: str(obj.expression),
        whenToUse: str(obj.whenToUse),
      };
    })
    .filter((f) => f.name && f.expression);

  const rawCards = Array.isArray(json.flashcards) ? json.flashcards : [];
  const flashcards: StudyFlashcard[] = rawCards
    .map((c, idx) => {
      const obj = (c || {}) as Record<string, unknown>;
      return {
        id: uid(`fc${idx}`),
        front: str(obj.front),
        back: str(obj.back),
        hint: str(obj.hint) || undefined,
        status: 'new' as const,
      };
    })
    .filter((c) => c.front && c.back);

  const checklist: StudyChecklistItem[] = strArr(json.checklist).map((text, idx) => ({
    id: uid(`ck${idx}`),
    text,
    checked: false,
  }));

  return {
    tabId: tab.id,
    documentName: tab.name,
    title: str(json.title, `Study Guide: ${tab.name}`),
    subtitle: str(json.subtitle, 'AI-generated exam preparation notes'),
    estimatedMinutes:
      typeof json.estimatedMinutes === 'number' && json.estimatedMinutes > 0
        ? Math.round(json.estimatedMinutes)
        : Math.max(10, sections.length * 5),
    overview: str(json.overview, 'A structured breakdown of the key ideas in your document.'),
    keyTakeaways: strArr(json.keyTakeaways),
    sections,
    keyTerms,
    formulas,
    flashcards,
    checklist,
    createdAt: Date.now(),
    config,
    generatedBy: provider,
  };
}

// ==========================================
// MARKDOWN EXPORT
// ==========================================

export function studyGuideToMarkdown(guide: StudyGuide): string {
  const lines: string[] = [];
  lines.push(`# ${guide.title}`);
  if (guide.subtitle) lines.push(`*${guide.subtitle}*`);
  lines.push(`> Source: ${guide.documentName} • Estimated study time: ~${guide.estimatedMinutes} min`);
  lines.push('');

  lines.push('## Overview');
  lines.push(guide.overview);
  lines.push('');

  if (guide.keyTakeaways.length > 0) {
    lines.push('## Key Takeaways');
    guide.keyTakeaways.forEach((t) => lines.push(`- ${t}`));
    lines.push('');
  }

  guide.sections.forEach((sec, idx) => {
    lines.push(`## ${idx + 1}. ${sec.title}${sec.sourceRef ? ` (${sec.sourceRef})` : ''}`);
    if (sec.summary) lines.push(`**Summary:** ${sec.summary}`);
    lines.push('');
    if (sec.explanation) {
      lines.push(sec.explanation);
      lines.push('');
    }
    if (sec.keyPoints.length > 0) {
      sec.keyPoints.forEach((kp) => lines.push(`- ${kp}`));
      lines.push('');
    }
    if (sec.comparisonRows && sec.comparisonRows.length > 0) {
      lines.push('| Aspect | Detail |');
      lines.push('| --- | --- |');
      sec.comparisonRows.forEach((r) => lines.push(`| ${r.aspect} | ${r.detail} |`));
      lines.push('');
    }
    if (sec.example) lines.push(`> **Worked Example:** ${sec.example}\n`);
    if (sec.examTip) lines.push(`> **Exam Tip:** ${sec.examTip}\n`);
    if (sec.commonMistake) lines.push(`> **Watch Out:** ${sec.commonMistake}\n`);
  });

  if (guide.formulas.length > 0) {
    lines.push('## Formulas & Core Rules');
    guide.formulas.forEach((f) => {
      lines.push(`- **${f.name}**: \`${f.expression}\` — ${f.whenToUse}`);
    });
    lines.push('');
  }

  if (guide.keyTerms.length > 0) {
    lines.push('## Key Terms & Definitions');
    guide.keyTerms.forEach((t) => {
      lines.push(`- **${t.term}**: ${t.definition}${t.example ? ` *(e.g., ${t.example})*` : ''}`);
    });
    lines.push('');
  }

  if (guide.flashcards.length > 0) {
    lines.push('## Flashcards');
    guide.flashcards.forEach((fc, i) => {
      lines.push(`${i + 1}. **Q:** ${fc.front}  \n   **A:** ${fc.back}`);
    });
    lines.push('');
  }

  if (guide.checklist.length > 0) {
    lines.push('## Exam Readiness Checklist');
    guide.checklist.forEach((c) => lines.push(`- [${c.checked ? 'x' : ' '}] ${c.text}`));
    lines.push('');
  }

  return lines.join('\n');
}

// ==========================================
// BUILT-IN SAMPLE PREVIEWS (ONLY for sample tabs when no API key is entered yet)
// ==========================================

function buildSampleQuiz(tab: DocumentTab, config: QuizConfig): GeneratedQuiz {
  const isMath = tab.sampleId === 'math';
  const baseQuestions: QuizQuestion[] = isMath
    ? [
        {
          id: uid('sq'),
          type: 'mcq',
          difficulty: 'easy',
          topic: 'Linear Equations',
          question: 'When solving 3x + 7 = 22, what should you do FIRST?',
          options: [
            'Subtract 7 from both sides',
            'Multiply both sides by 3',
            'Add 7 to both sides',
            'Divide 22 by 7',
          ],
          correctAnswer: 'Subtract 7 from both sides',
          hint: 'Undo addition/subtraction before multiplication/division.',
          explanation: 'Isolate the 3x term first by subtracting 7 from both sides, giving 3x = 15, then x = 5.',
          sourceRef: 'Page 1, #1',
        },
        {
          id: uid('sq'),
          type: 'fill_blank',
          difficulty: 'easy',
          topic: 'Fractions & Decimals',
          question: 'The fraction 3/4 written as a decimal is ____.',
          correctAnswer: '0.75',
          hint: 'Think of 3 quarters out of a dollar.',
          explanation: '3 ÷ 4 = 0.75.',
          sourceRef: 'Page 1, #2',
        },
        {
          id: uid('sq'),
          type: 'mcq',
          difficulty: 'medium',
          topic: 'Geometry',
          question: 'What is the area of a rectangle with width 8 cm and height 6 cm?',
          options: ['14 cm²', '28 cm²', '48 cm²', '54 cm²'],
          correctAnswer: '48 cm²',
          hint: 'Area = width × height (do not add the sides!).',
          explanation: 'Multiply 8 cm × 6 cm = 48 cm². 28 cm is the perimeter, not the area.',
          sourceRef: 'Page 1, #3',
        },
        {
          id: uid('sq'),
          type: 'true_false',
          difficulty: 'medium',
          topic: 'Algebraic Simplification',
          question: 'True or False: 2(x + 5) − x simplifies to x + 10.',
          options: ['True', 'False'],
          correctAnswer: 'True',
          hint: 'Distribute the 2 first: 2x + 10 − x.',
          explanation: 'Distributing gives 2x + 10 − x, and combining 2x − x leaves x + 10.',
          sourceRef: 'Page 1, #4',
        },
        {
          id: uid('sq'),
          type: 'short',
          difficulty: 'hard',
          topic: 'Evaluation',
          question: 'Using your simplified expression for 2(x + 5) − x, what is its value when x = 4?',
          correctAnswer: '14',
          hint: 'Plug x = 4 into x + 10.',
          explanation: '4 + 10 = 14 (or 2(4+5) − 4 = 18 − 4 = 14).',
          sourceRef: 'Page 1, #4',
        },
      ]
    : [
        {
          id: uid('sq'),
          type: 'mcq',
          difficulty: 'easy',
          topic: 'Cell Biology',
          question: 'Which organelle is responsible for producing most ATP in eukaryotic cells?',
          options: ['Ribosome', 'Mitochondria', 'Golgi apparatus', 'Nucleus'],
          correctAnswer: 'Mitochondria',
          hint: 'Often called the powerhouse of the cell.',
          explanation: 'Mitochondria perform cellular respiration to generate the majority of cellular ATP.',
          sourceRef: 'Page 1, #1',
        },
        {
          id: uid('sq'),
          type: 'fill_blank',
          difficulty: 'easy',
          topic: 'Periodic Table',
          question: 'On the periodic table, the chemical symbol for Sodium is ____.',
          correctAnswer: 'Na',
          hint: 'It comes from the Latin word "natrium".',
          explanation: 'Sodium uses the symbol Na (atomic number 11), derived from natrium.',
          sourceRef: 'Page 1, #2',
        },
        {
          id: uid('sq'),
          type: 'mcq',
          difficulty: 'medium',
          topic: 'Photosynthesis',
          question: 'Which gas do plants absorb from the air during photosynthesis?',
          options: ['Oxygen', 'Nitrogen', 'Carbon dioxide', 'Argon'],
          correctAnswer: 'Carbon dioxide',
          hint: 'Plants take this in and release oxygen.',
          explanation: 'Plants absorb CO₂ and water, using sunlight to produce glucose and release O₂.',
          sourceRef: 'Page 1, #3',
        },
        {
          id: uid('sq'),
          type: 'true_false',
          difficulty: 'easy',
          topic: 'States of Matter',
          question: 'True or False: At standard atmospheric pressure, pure water boils at 100°C.',
          options: ['True', 'False'],
          correctAnswer: 'True',
          hint: 'The Celsius scale is anchored to water freezing (0°C) and boiling.',
          explanation: 'Water boils at 100°C (212°F) at 1 atm pressure.',
          sourceRef: 'Page 1, #4',
        },
        {
          id: uid('sq'),
          type: 'short',
          difficulty: 'medium',
          topic: 'Chemistry',
          question: 'Why does Sodium use the symbol "Na" instead of "So"?',
          correctAnswer: 'It comes from its Latin name natrium',
          hint: 'Several older element symbols come from Latin.',
          explanation: 'Many elements discovered or named early derive their chemical symbols from Latin (Natrium → Na).',
          sourceRef: 'Page 1, #2',
        },
      ];

  return {
    tabId: tab.id,
    documentName: tab.name,
    title: isMath ? 'Sample Quiz: Algebra Foundations' : 'Sample Quiz: Core Science Review',
    summary: 'Built-in preview quiz — connect a Gemini API key in Settings to generate live AI quizzes from any PDF or DOC.',
    createdAt: Date.now(),
    config,
    questions: baseQuestions.slice(0, Math.min(config.count, baseQuestions.length)),
    isSamplePreview: true,
    generatedBy: 'sample',
  };
}

function buildSampleStudyGuide(tab: DocumentTab, config: StudyConfig): StudyGuide {
  const isMath = tab.sampleId === 'math';
  if (isMath) {
    return {
      tabId: tab.id,
      documentName: tab.name,
      title: 'Algebra Practice — Full Study Guide',
      subtitle: 'Sample Preview • Linear equations, fractions, area & expression evaluation',
      estimatedMinutes: 15,
      overview:
        'This sample study guide breaks down the four foundational algebra skills tested on Algebra_Practice.pdf. Connect your Gemini API key to transform any real exam PDF into a complete customized study guide.',
      keyTakeaways: [
        'Solve linear equations by reversing operations in reverse PEMDAS order.',
        'Convert any fraction a/b to a decimal by dividing the numerator by the denominator.',
        'Never confuse rectangle area (length × width) with perimeter (2 × (length + width)).',
        'Simplify algebraic expressions with distribution before substituting values.',
      ],
      sections: [
        {
          id: uid('ssec'),
          title: 'Solving Two-Step Linear Equations',
          sourceRef: 'Page 1, #1',
          summary: 'Isolate the variable x by undoing addition/subtraction first, then multiplication/division.',
          keyPoints: [
            'Keep both sides balanced: do the exact same operation to left and right.',
            'Undo + / − before × / ÷.',
            'Always plug your answer back into the original equation to verify.',
          ],
          explanation:
            'In an equation like 3x + 7 = 22, x is multiplied by 3 and then 7 is added. To peel back those layers, remove the +7 first by subtracting 7 from both sides (3x = 15). Then divide by 3 to isolate x = 5.',
          example: '3x + 7 = 22 → 3x = 15 → x = 5. Check: 3(5) + 7 = 22 ✓',
          examTip: 'Back-substitute your final number into the original problem — it takes 3 seconds and catches sign mistakes!',
          commonMistake: 'Dividing 22 by 3 before subtracting 7.',
        },
        {
          id: uid('ssec'),
          title: 'Fractions, Decimals & Geometry Basics',
          sourceRef: 'Page 1, #2–3',
          summary: 'Divide top by bottom for decimals, and multiply sides with square units for area.',
          keyPoints: [
            'Quarter benchmarks: 1/4 = 0.25, 2/4 = 0.50, 3/4 = 0.75.',
            'Area measures 2D space inside a shape, so units are always squared (cm²).',
          ],
          explanation:
            'Memorizing common fraction-to-decimal benchmarks saves major exam time. For geometry questions, underline whether the prompt asks for Area (covering the inside) or Perimeter (walking around the outside).',
          example: 'Rectangle 8 cm × 6 cm → Area = 48 cm², Perimeter = 2(8 + 6) = 28 cm.',
          commonMistake: 'Forgetting squared units (writing 48 instead of 48 cm²) or adding sides when asked for area.',
          comparisonRows: [
            { aspect: 'Area', detail: 'w × h (space inside, units²)' },
            { aspect: 'Perimeter', detail: '2w + 2h (distance around, plain units)' },
          ],
        },
      ],
      keyTerms: [
        { term: 'Variable', definition: 'A symbol (often x) representing an unknown number.' },
        { term: 'Distributive Property', definition: 'a(b + c) = ab + ac — multiply the outer factor into every term inside parentheses.' },
        { term: 'Like Terms', definition: 'Terms with identical variable parts (e.g., 2x and −x) that can be combined.' },
        { term: 'Area', definition: 'The amount of flat surface inside a 2D boundary, measured in square units.' },
      ],
      formulas: [
        { name: 'Two-Step Equation Pattern', expression: 'ax + b = c  ⇒  x = (c − b) / a', whenToUse: 'Isolating a variable in linear equations.' },
        { name: 'Area of a Rectangle', expression: 'A = w × h', whenToUse: 'Finding surface area of rectangles.' },
        { name: 'Distributive Property', expression: 'a(b + c) = ab + ac', whenToUse: 'Expanding expressions with parentheses.' },
      ],
      flashcards: [
        { id: uid('sfc'), front: 'Solve: 3x + 7 = 22', back: 'x = 5 (subtract 7 → 15, divide by 3 → 5)' },
        { id: uid('sfc'), front: '3/4 as a decimal', back: '0.75' },
        { id: uid('sfc'), front: 'Formula for rectangle area', back: 'A = width × height (units²)' },
        { id: uid('sfc'), front: 'Simplify 2(x + 5) − x', back: 'x + 10' },
      ],
      checklist: [
        { id: uid('sck'), text: 'I can solve two-step linear equations and check my answer by substituting back.' },
        { id: uid('sck'), text: 'I know common fraction-to-decimal equivalents like 1/4, 1/2, and 3/4.' },
        { id: uid('sck'), text: 'I can tell Area apart from Perimeter and include the correct units.' },
        { id: uid('sck'), text: 'I can distribute parentheses and combine like terms accurately.' },
      ],
      createdAt: Date.now(),
      config,
      isSamplePreview: true,
      generatedBy: 'sample',
    };
  }

  return {
    tabId: tab.id,
    documentName: tab.name,
    title: 'Science Quick Check — Full Study Guide',
    subtitle: 'Sample Preview • Cell respiration, periodic symbols, photosynthesis & phase changes',
    estimatedMinutes: 15,
    overview:
      'A concise review guide covering the core biology, chemistry, and physics concepts from Science_Notes.docx. Connect your Gemini API key to generate full exam study guides from any uploaded PDF or DOCX.',
    keyTakeaways: [
      'Mitochondria generate most ATP for eukaryotic cells via cellular respiration.',
      'Sodium’s symbol Na comes from its Latin name natrium.',
      'Photosynthesis consumes carbon dioxide (CO₂) and releases oxygen (O₂).',
      'Pure water boils at 100°C at standard atmospheric pressure (1 atm).',
    ],
    sections: [
      {
        id: uid('ssec'),
        title: 'Energy in Cells & Photosynthesis',
        sourceRef: 'Page 1, #1 & #3',
        summary: 'Understand the complementary roles of mitochondria (ATP energy) and plant gas exchange.',
        keyPoints: [
          'Mitochondria produce ATP — the energy currency of eukaryotic cells.',
          'During photosynthesis, plants absorb CO₂ + H₂O + sunlight to make glucose and release O₂.',
        ],
        explanation:
          'Think of photosynthesis and cellular respiration as mirror images. Plants pull carbon dioxide from the air to build sugar molecules, while mitochondria break sugars down to power cellular work with ATP.',
        examTip: 'Remember: Plants take IN CO₂ (not O₂) when photosynthesizing.',
      },
      {
        id: uid('ssec'),
        title: 'Element Symbols & Water Boiling Point',
        sourceRef: 'Page 1, #2 & #4',
        summary: 'Watch for Latin-derived element symbols and standard-pressure phase change temperatures.',
        keyPoints: [
          'Sodium → Na (Latin: natrium), Potassium → K (kalium), Gold → Au (aurum).',
          'At 1 atm, water freezes at 0°C and boils at 100°C.',
        ],
        explanation:
          'Many frequently tested periodic table symbols do not match their English spelling because they originate from Latin names. Standard pressure matters when stating boiling points because higher elevation lowers air pressure and lowers the boiling point.',
        comparisonRows: [
          { aspect: 'Water Freezing Point', detail: '0°C (32°F) at 1 atm' },
          { aspect: 'Water Boiling Point', detail: '100°C (212°F) at 1 atm' },
        ],
      },
    ],
    keyTerms: [
      { term: 'ATP', definition: 'Adenosine triphosphate — the main usable energy molecule in living cells.' },
      { term: 'Mitochondria', definition: 'Double-membraned organelle responsible for producing most cellular ATP.' },
      { term: 'Photosynthesis', definition: 'Process where plants use light energy to convert CO₂ and water into glucose and O₂.' },
      { term: 'Standard Pressure', definition: '1 atmosphere (atm) of pressure — sea-level reference for boiling/freezing points.' },
    ],
    formulas: [
      { name: 'Photosynthesis Equation', expression: '6CO₂ + 6H₂O + light → C₆H₁₂O₆ + 6O₂', whenToUse: 'Remembering inputs vs outputs of photosynthesis.' },
    ],
    flashcards: [
      { id: uid('sfc'), front: 'Powerhouse organelle that makes ATP', back: 'Mitochondria' },
      { id: uid('sfc'), front: 'Chemical symbol for Sodium', back: 'Na (from Latin natrium)' },
      { id: uid('sfc'), front: 'Gas absorbed during photosynthesis', back: 'Carbon dioxide (CO₂)' },
      { id: uid('sfc'), front: 'Boiling point of pure water at 1 atm', back: '100°C' },
    ],
    checklist: [
      { id: uid('sck'), text: 'I can state the main role of mitochondria and what ATP is.' },
      { id: uid('sck'), text: 'I know tricky Latin periodic symbols like Na for Sodium.' },
      { id: uid('sck'), text: 'I can distinguish the gases taken in and released during photosynthesis.' },
      { id: uid('sck'), text: 'I remember water’s freezing (0°C) and boiling (100°C) points.' },
    ],
    createdAt: Date.now(),
    config,
    isSamplePreview: true,
    generatedBy: 'sample',
  };
}
