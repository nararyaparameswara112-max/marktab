import type { AISettings, GradeResult, Verdict, WordBox } from '../types';

export interface CheckRequest {
  box: WordBox;
  documentName: string;
  pageText: string;
  cropImageDataUrl?: string; // PNG data URL of document region (+ ink strokes)
  settings: AISettings;
}

export function hasConfiguredAIKey(settings: AISettings): boolean {
  if (settings.provider === 'gemini') {
    return settings.geminiApiKey.trim().length > 8;
  }
  return settings.openaiApiKey.trim().length > 8 || settings.openaiBaseUrl.includes('localhost') || settings.openaiBaseUrl.includes('127.0.0.1');
}

function normalizeMathOrText(value: string): string {
  return value
    .trim()
    .toLowerCase()
    .replace(/\u2212/g, '-')
    .replace(/×/g, '*')
    .replace(/÷/g, '/')
    .replace(/[.,;!?]+$/g, '')
    .replace(/\s+/g, ' ');
}

function tryParseNumber(expr: string): number | null {
  const cleaned = expr.replace(/\s+/g, '').replace(/^[a-z]=\s*/i, '');
  if (/^-?\d+(\.\d+)?$/.test(cleaned)) {
    return Number(cleaned);
  }
  const frac = cleaned.match(/^(-?\d+)\/(-?\d+)$/);
  if (frac) {
    const denom = Number(frac[2]);
    if (denom !== 0) return Number(frac[1]) / denom;
  }
  return null;
}

export function checkAgainstAnswerKey(box: WordBox, strictness: AISettings['strictness']): GradeResult | null {
  if (!box.expectedAnswer || box.isHandwritingCheck) return null;
  const userRaw = box.text.trim();
  if (!userRaw) {
    return {
      verdict: 'incorrect',
      feedback: 'No answer entered yet. Type your answer and check again.',
      correction: box.expectedAnswer,
      checkedBy: 'answerKey',
      checkedAt: Date.now(),
      confidence: 1,
    };
  }

  const userNorm = normalizeMathOrText(userRaw);
  const candidates = box.expectedAnswer
    .split('|')
    .map((s) => s.trim())
    .filter(Boolean);

  for (const cand of candidates) {
    const candNorm = normalizeMathOrText(cand);
    if (userNorm === candNorm) {
      return {
        verdict: 'correct',
        feedback: 'Exact match! Great job.',
        correction: null,
        checkedBy: 'answerKey',
        checkedAt: Date.now(),
        confidence: 1,
      };
    }

    // Check numeric equivalence (e.g., "0.5" vs "1/2" or "x = 7" vs "7")
    const uNum = tryParseNumber(userNorm);
    const cNum = tryParseNumber(candNorm);
    if (uNum !== null && cNum !== null && Math.abs(uNum - cNum) < 1e-4) {
      return {
        verdict: 'correct',
        feedback: `Correct! (${userRaw} matches ${cand})`,
        correction: null,
        checkedBy: 'answerKey',
        checkedAt: Date.now(),
        confidence: 1,
      };
    }

    // Allow stripped variable assignment like "x = 5" vs "5"
    const uStripped = userNorm.replace(/^[a-z]\s*=\s*/, '');
    const cStripped = candNorm.replace(/^[a-z]\s*=\s*/, '');
    if (uStripped === cStripped && uStripped.length > 0) {
      return {
        verdict: 'correct',
        feedback: 'Correct value!',
        correction: null,
        checkedBy: 'answerKey',
        checkedAt: Date.now(),
        confidence: 0.98,
      };
    }

    // Lenient substring / typo check for short word answers
    if (strictness !== 'strict' && candNorm.length >= 4) {
      const dist = levenshtein(uStripped, cStripped);
      if (dist === 1) {
        return {
          verdict: strictness === 'lenient' ? 'correct' : 'partial',
          feedback:
            strictness === 'lenient'
              ? `Accepted (minor spelling difference from "${cand}").`
              : `Very close! Check your spelling.`,
          correction: cand,
          checkedBy: 'answerKey',
          checkedAt: Date.now(),
          confidence: 0.85,
        };
      }
    }
  }

  return {
    verdict: 'incorrect',
    feedback: `Not quite right. Review the question and try again.`,
    correction: candidates[0] || box.expectedAnswer,
    checkedBy: 'answerKey',
    checkedAt: Date.now(),
    confidence: 1,
  };
}

function levenshtein(a: string, b: string): number {
  const dp: number[][] = Array.from({ length: a.length + 1 }, (_, i) => [i]);
  for (let j = 1; j <= b.length; j++) dp[0][j] = j;
  for (let i = 1; i <= a.length; i++) {
    for (let j = 1; j <= b.length; j++) {
      const cost = a[i - 1] === b[j - 1] ? 0 : 1;
      dp[i][j] = Math.min(dp[i - 1][j] + 1, dp[i][j - 1] + 1, dp[i - 1][j - 1] + cost);
    }
  }
  return dp[a.length][b.length];
}

function buildGradingPrompt(req: CheckRequest): string {
  const { box, documentName, pageText, settings } = req;
  const strictGuide =
    settings.strictness === 'lenient'
      ? 'Be lenient: accept equivalent phrasing, minor typos, and equivalent numeric forms.'
      : settings.strictness === 'strict'
        ? 'Be strict: require accurate spelling, units/signs, and exact reasoning.'
        : 'Be balanced and fair like a helpful teacher: accept equivalent answers (e.g., 1/2 = 0.5, x=4 = 4) and minor capitalization differences, but flag real errors or missing units.';

  const modeDesc = box.isHandwritingCheck
    ? 'The student wrote their answer by hand (drawn with a mouse/pen) inside the highlighted image region. Carefully read both the printed question AND the handwritten answer strokes.'
    : `The student typed this answer in a text box positioned on the document page at relative coordinates (x=${Math.round(box.x * 100)}%, y=${Math.round(box.y * 100)}%, width=${Math.round(box.w * 100)}%, height=${Math.round(box.h * 100)}%).\nStudent's typed answer: "${box.text}"`;

  const expectedHint = box.expectedAnswer
    ? `\nReference answer key provided by user: "${box.expectedAnswer}"`
    : '';

  const textSnippet = pageText ? `\nExtracted text from this page:\n"""\n${pageText.slice(0, 3500)}\n"""` : '';

  return `You are a fast, accurate, encouraging grading assistant checking a student's answer on "${documentName}" (page ${box.pageIndex + 1}).
${strictGuide}

${modeDesc}${expectedHint}
${textSnippet}

${req.cropImageDataUrl ? 'An image crop around the answer box on the page is attached. Use it to read the exact question, diagram, equation, blank, or handwriting.' : ''}

Return ONLY valid JSON with this exact shape:
{
  "verdict": "correct" | "incorrect" | "partial",
  "confidence": number between 0 and 1,
  "question": "brief quote or summary of the question being answered",
  "feedback": "1-2 concise, helpful sentences explaining why it is right, partial, or wrong",
  "correction": "the correct answer if verdict is incorrect or partial, otherwise null"
}`;
}

function parseAIJson(rawText: string, checkedBy: 'gemini' | 'openai'): GradeResult {
  const cleaned = rawText
    .trim()
    .replace(/^```json\s*/i, '')
    .replace(/^```\s*/i, '')
    .replace(/```\s*$/i, '')
    .trim();

  const jsonMatch = cleaned.match(/\{[\s\S]*\}/);
  if (!jsonMatch) {
    throw new Error('AI returned an unexpected format. Please try checking again.');
  }

  const parsed = JSON.parse(jsonMatch[0]) as Record<string, unknown>;
  const rawVerdict = String(parsed.verdict || '').toLowerCase();
  let verdict: Verdict = 'incorrect';
  if (rawVerdict === 'correct' || rawVerdict === 'right' || rawVerdict === 'true') {
    verdict = 'correct';
  } else if (rawVerdict === 'partial' || rawVerdict === 'partially_correct' || rawVerdict === 'almost') {
    verdict = 'partial';
  }

  return {
    verdict,
    question: typeof parsed.question === 'string' ? parsed.question : undefined,
    feedback:
      typeof parsed.feedback === 'string' && parsed.feedback.trim()
        ? parsed.feedback.trim()
        : verdict === 'correct'
          ? 'Correct answer!'
          : 'This answer needs another look.',
    correction: typeof parsed.correction === 'string' && parsed.correction.trim() ? parsed.correction.trim() : null,
    confidence: typeof parsed.confidence === 'number' ? parsed.confidence : undefined,
    checkedBy,
    checkedAt: Date.now(),
  };
}

function splitDataUrl(dataUrl: string): { mimeType: string; base64: string } | null {
  const m = dataUrl.match(/^data:([^;]+);base64,(.+)$/);
  if (!m) return null;
  return { mimeType: m[1], base64: m[2] };
}

export async function checkWithAI(req: CheckRequest): Promise<GradeResult> {
  const { box, settings } = req;

  if (!box.isHandwritingCheck && !box.text.trim()) {
    return {
      verdict: 'incorrect',
      feedback: 'Type an answer inside the box before checking.',
      correction: box.expectedAnswer || null,
      checkedBy: box.expectedAnswer ? 'answerKey' : settings.provider,
      checkedAt: Date.now(),
    };
  }

  // If no API key is configured, fall back to explicit answer-key grading when available
  if (!hasConfiguredAIKey(settings)) {
    const keyResult = checkAgainstAnswerKey(box, settings.strictness);
    if (keyResult) return keyResult;
    throw new Error('NO_API_KEY');
  }

  const prompt = buildGradingPrompt(req);

  if (settings.provider === 'gemini') {
    const model = settings.geminiModel.trim() || 'gemini-3.5-flash-lite';
    const url = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent?key=${encodeURIComponent(settings.geminiApiKey.trim())}`;

    const parts: Array<Record<string, unknown>> = [{ text: prompt }];
    if (req.cropImageDataUrl) {
      const img = splitDataUrl(req.cropImageDataUrl);
      if (img) {
        parts.push({
          inline_data: {
            mime_type: img.mimeType,
            data: img.base64,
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
          temperature: 0.1,
          responseMimeType: 'application/json',
        },
      }),
    });

    if (!res.ok) {
      let msg = `Gemini API error (${res.status})`;
      try {
        const errJson = (await res.json()) as { error?: { message?: string } };
        if (errJson.error?.message) msg = errJson.error.message;
      } catch {
        // ignore
      }
      throw new Error(msg);
    }

    const data = (await res.json()) as {
      candidates?: Array<{ content?: { parts?: Array<{ text?: string }> } }>;
    };
    const text = data.candidates?.[0]?.content?.parts?.[0]?.text || '';
    if (!text) {
      throw new Error('Gemini returned an empty response.');
    }
    return parseAIJson(text, 'gemini');
  }

  // OpenAI-compatible provider
  const baseUrl = settings.openaiBaseUrl.replace(/\/+$/, '');
  const model = settings.openaiModel.trim() || 'gpt-4o-mini';
  const content: Array<Record<string, unknown>> = [{ type: 'text', text: prompt }];
  if (req.cropImageDataUrl) {
    content.push({
      type: 'image_url',
      image_url: { url: req.cropImageDataUrl },
    });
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
      temperature: 0.1,
      response_format: { type: 'json_object' },
      messages: [
        { role: 'system', content: 'You are a helpful grading assistant. Always respond strictly in JSON.' },
        { role: 'user', content },
      ],
    }),
  });

  if (!res.ok) {
    let msg = `AI API error (${res.status})`;
    try {
      const errJson = (await res.json()) as { error?: { message?: string } };
      if (errJson.error?.message) msg = errJson.error.message;
    } catch {
      // ignore
    }
    throw new Error(msg);
  }

  const data = (await res.json()) as {
    choices?: Array<{ message?: { content?: string } }>;
  };
  const text = data.choices?.[0]?.message?.content || '';
  return parseAIJson(text, 'openai');
}
