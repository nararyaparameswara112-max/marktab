import { MATH_SAMPLE_QUESTIONS, SCIENCE_SAMPLE_QUESTIONS } from '../services/sampleDocs';

export function renderSampleWorksheetToCanvas(
  canvas: HTMLCanvasElement,
  sampleId: 'math' | 'science',
  cssWidth: number
): { width: number; height: number } {
  const aspect = 11 / 8.5; // US Letter
  const cssHeight = Math.round(cssWidth * aspect);
  const dpr = Math.min(window.devicePixelRatio || 1, 2);

  canvas.width = Math.round(cssWidth * dpr);
  canvas.height = Math.round(cssHeight * dpr);
  canvas.style.width = `${cssWidth}px`;
  canvas.style.height = `${cssHeight}px`;

  const ctx = canvas.getContext('2d');
  if (!ctx) return { width: cssWidth, height: cssHeight };

  // Scale coordinates cleanly against an 800 x 1035 logical sheet
  const scale = cssWidth / 800;
  ctx.setTransform(dpr * scale, 0, 0, dpr * scale, 0, 0);

  // Clean white page background
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(0, 0, 800, 1035);

  const isMath = sampleId === 'math';
  const accent = isMath ? '#4f46e5' : '#0284c7';
  const accentLight = isMath ? '#eef2ff' : '#e0f2fe';
  const title = isMath ? 'Algebra Practice Worksheet' : 'Science Quick Check';
  const subtitle = isMath
    ? 'Linear Equations, Fractions & Expressions — Sample PDF'
    : 'Cells, Elements & Matter — Sample Word Document';
  const questions = isMath ? MATH_SAMPLE_QUESTIONS : SCIENCE_SAMPLE_QUESTIONS;

  // Top accent bar
  ctx.fillStyle = accent;
  ctx.fillRect(0, 0, 800, 8);

  // Header badge
  ctx.fillStyle = accentLight;
  roundRect(ctx, 56, 46, 132, 26, 13);
  ctx.fill();
  ctx.fillStyle = accent;
  ctx.font = '600 11px Inter, system-ui, sans-serif';
  ctx.fillText(isMath ? 'SAMPLE PDF TAB' : 'SAMPLE DOCX TAB', 74, 63);

  // Date / Score header area
  ctx.fillStyle = '#64748b';
  ctx.font = '500 12px Inter, system-ui, sans-serif';
  ctx.fillText('Name: ________________________', 515, 62);

  // Title & subtitle
  ctx.fillStyle = '#0f172a';
  ctx.font = '700 30px Inter, system-ui, sans-serif';
  ctx.fillText(title, 56, 120);

  ctx.fillStyle = '#475569';
  ctx.font = '400 14px Inter, system-ui, sans-serif';
  ctx.fillText(subtitle, 56, 146);

  // Instructions banner
  ctx.fillStyle = '#f8fafc';
  ctx.strokeStyle = '#e2e8f0';
  ctx.lineWidth = 1;
  roundRect(ctx, 56, 170, 688, 44, 8);
  ctx.fill();
  ctx.stroke();

  ctx.fillStyle = '#334155';
  ctx.font = '500 12.5px Inter, system-ui, sans-serif';
  ctx.fillText(
    'Type answers in the word boxes on the right (press Enter to check), or use the Pen tool to write with your mouse!',
    74,
    196
  );

  // Questions list
  questions.forEach((q, idx) => {
    const yBase = q.yPercent * 1035;

    // Subtle card row
    ctx.fillStyle = idx % 2 === 0 ? '#ffffff' : '#fafbfc';
    ctx.strokeStyle = '#e2e8f0';
    ctx.lineWidth = 1;
    roundRect(ctx, 56, yBase - 32, 688, 108, 10);
    ctx.fill();
    ctx.stroke();

    // Question number circle
    ctx.fillStyle = accentLight;
    ctx.beginPath();
    ctx.arc(88, yBase + 10, 16, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = accent;
    ctx.font = '700 14px Inter, system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(String(idx + 1), 88, yBase + 15);
    ctx.textAlign = 'left';

    // Wrapped question text (stays left of the answer box column)
    ctx.fillStyle = '#0f172a';
    ctx.font = '500 15px Inter, system-ui, sans-serif';
    drawWrappedText(ctx, q.prompt, 120, yBase + 4, 320, 22);

    // Subtle label above box slot
    ctx.fillStyle = '#94a3b8';
    ctx.font = '600 10px Inter, system-ui, sans-serif';
    ctx.fillText('ANSWER', 466, yBase - 12);
  });

  // Scratchpad / Handwriting zone at the bottom
  ctx.strokeStyle = '#cbd5e1';
  ctx.lineWidth = 1.5;
  ctx.setLineDash([6, 5]);
  roundRect(ctx, 56, 838, 688, 134, 12);
  ctx.stroke();
  ctx.setLineDash([]);

  ctx.fillStyle = '#64748b';
  ctx.font = '600 12px Inter, system-ui, sans-serif';
  ctx.fillText('SCRATCHPAD — TRY WRITING WITH YOUR MOUSE PEN', 76, 864);
  ctx.fillStyle = '#94a3b8';
  ctx.font = '400 11.5px Inter, system-ui, sans-serif';
  ctx.fillText(
    'Pick "Write" to sketch work here, or connect your Gemini API key and drag "Check Ink" around handwriting!',
    76,
    884
  );

  // Faint ruled guide lines inside scratchpad
  ctx.strokeStyle = '#f1f5f9';
  ctx.lineWidth = 1;
  for (let ly = 910; ly <= 955; ly += 22) {
    ctx.beginPath();
    ctx.moveTo(76, ly);
    ctx.lineTo(724, ly);
    ctx.stroke();
  }

  // Footer
  ctx.fillStyle = '#94a3b8';
  ctx.font = '500 11px Inter, system-ui, sans-serif';
  ctx.fillText('MarkTab • Upload any PDF or DOCX with the + button above', 56, 1004);
  ctx.textAlign = 'right';
  ctx.fillText('Page 1 of 1', 744, 1004);
  ctx.textAlign = 'left';

  return { width: cssWidth, height: cssHeight };
}

function roundRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number
) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

function drawWrappedText(
  ctx: CanvasRenderingContext2D,
  text: string,
  x: number,
  y: number,
  maxWidth: number,
  lineHeight: number
) {
  const words = text.split(' ');
  let line = '';
  let curY = y;
  for (let n = 0; n < words.length; n++) {
    const testLine = line + words[n] + ' ';
    const metrics = ctx.measureText(testLine);
    if (metrics.width > maxWidth && n > 0) {
      ctx.fillText(line.trim(), x, curY);
      line = words[n] + ' ';
      curY += lineHeight;
    } else {
      line = testLine;
    }
  }
  if (line.trim()) {
    ctx.fillText(line.trim(), x, curY);
  }
}
