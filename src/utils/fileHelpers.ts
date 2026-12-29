import type { FileKind, InkStroke, WordBox } from '../types';

export function uid(prefix = 'id'): string {
  return `${prefix}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`;
}

export function detectFileKind(fileName: string): FileKind | null {
  const lower = fileName.toLowerCase();
  if (lower.endsWith('.pdf')) return 'pdf';
  if (lower.endsWith('.docx')) return 'docx';
  if (lower.endsWith('.doc')) return 'doc';
  if (lower.endsWith('.txt') || lower.endsWith('.md')) return 'txt';
  if (/\.(png|jpe?g|webp|gif|bmp)$/i.test(lower)) return 'image';
  return null;
}

export function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

/**
 * Best-effort readable text extractor for legacy binary .doc files.
 * Works for plain text runs inside Word 97-2003 documents; recommends .docx/.pdf for full layout.
 */
export function extractLegacyDocText(buffer: ArrayBuffer): string {
  const bytes = new Uint8Array(buffer);
  const chunks: string[] = [];
  let current = '';

  for (let i = 0; i < bytes.length; i++) {
    const b = bytes[i];
    if ((b >= 32 && b <= 126) || b === 10 || b === 13 || b === 9) {
      current += String.fromCharCode(b);
    } else {
      if (current.trim().length >= 8) {
        chunks.push(current.trim());
      }
      current = '';
    }
  }
  if (current.trim().length >= 8) {
    chunks.push(current.trim());
  }

  // Filter out typical OLE metadata noise
  const noise = /(Root Entry|WordDocument|SummaryInformation|Microsoft Office Word|CompObj|Normal\.dot|Times New Roman|Calibri|Tahoma|Arial)/i;
  const filtered = chunks.filter((c) => !noise.test(c) && /[a-zA-Z]{3,}/.test(c));
  return filtered.join('\n\n').slice(0, 30000);
}

/**
 * Draw ink strokes onto a 2D canvas context scaled to width x height.
 */
export function drawStrokesOnContext(
  ctx: CanvasRenderingContext2D,
  strokes: InkStroke[],
  width: number,
  height: number
): void {
  const scaleFactor = width / 800;
  for (const stroke of strokes) {
    if (stroke.points.length === 0) continue;
    ctx.save();
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.strokeStyle = stroke.color;
    ctx.fillStyle = stroke.color;
    ctx.globalAlpha = stroke.opacity;
    const baseWidth = Math.max(1.2, stroke.width * scaleFactor);
    if (stroke.tool === 'highlighter') {
      ctx.globalCompositeOperation = 'multiply';
    }

    const pts = stroke.points;
    const hasPressure =
      stroke.tool === 'pen' &&
      pts.some((pt) => typeof pt.p === 'number' && Math.abs(pt.p - 0.5) > 0.04);

    if (pts.length === 1) {
      const px = pts[0].x * width;
      const py = pts[0].y * height;
      const r = (baseWidth * (hasPressure ? 0.5 + (pts[0].p ?? 0.5) : 1)) / 2;
      ctx.beginPath();
      ctx.arc(px, py, Math.max(0.8, r), 0, Math.PI * 2);
      ctx.fill();
    } else if (hasPressure) {
      // Smooth variable-width rendering for Apple Pencil / Xiaomi Smart Pen / S Pen
      for (let i = 0; i < pts.length - 1; i++) {
        const a = pts[i];
        const b = pts[i + 1];
        const pressure = ((a.p ?? 0.5) + (b.p ?? 0.5)) / 2;
        ctx.lineWidth = Math.max(0.8, baseWidth * (0.45 + pressure * 1.15));
        ctx.beginPath();
        ctx.moveTo(a.x * width, a.y * height);
        ctx.lineTo(b.x * width, b.y * height);
        ctx.stroke();
      }
    } else {
      ctx.lineWidth = baseWidth;
      ctx.beginPath();
      ctx.moveTo(pts[0].x * width, pts[0].y * height);
      for (let i = 1; i < pts.length - 1; i++) {
        const midX = ((pts[i].x + pts[i + 1].x) / 2) * width;
        const midY = ((pts[i].y + pts[i + 1].y) / 2) * height;
        ctx.quadraticCurveTo(pts[i].x * width, pts[i].y * height, midX, midY);
      }
      const last = pts[pts.length - 1];
      ctx.lineTo(last.x * width, last.y * height);
      ctx.stroke();
    }
    ctx.restore();
  }
}

/**
 * Crop a generous visual region around a WordBox from a base page canvas + ink strokes,
 * so Gemini Vision can clearly see the question, diagrams, blanks, and handwriting!
 */
export function captureRegionSnapshot(
  sourceCanvas: HTMLCanvasElement | null,
  strokes: InkStroke[],
  box: WordBox,
  pageWidth?: number,
  pageHeight?: number
): string | undefined {
  if (!sourceCanvas && strokes.length === 0) return undefined;

  const fullW = sourceCanvas ? sourceCanvas.width : pageWidth || 800;
  const fullH = sourceCanvas ? sourceCanvas.height : pageHeight || 1035;

  // Give generous context around the box (especially to the left and above where questions live!)
  const padLeft = box.isHandwritingCheck ? 0.35 : 0.65;
  const padRight = 0.15;
  const padTop = box.isHandwritingCheck ? 0.18 : 0.14;
  const padBottom = box.isHandwritingCheck ? 0.12 : 0.1;

  const rx = Math.max(0, box.x - padLeft);
  const ry = Math.max(0, box.y - padTop);
  const rx2 = Math.min(1, box.x + box.w + padRight);
  const ry2 = Math.min(1, box.y + box.h + padBottom);

  const sx = Math.floor(rx * fullW);
  const sy = Math.floor(ry * fullH);
  const sw = Math.max(80, Math.floor((rx2 - rx) * fullW));
  const sh = Math.max(60, Math.floor((ry2 - ry) * fullH));

  // Cap output resolution for fast, cheap API calls while keeping handwriting crisp
  const maxDim = 1100;
  const ratio = Math.min(1, maxDim / Math.max(sw, sh));
  const outW = Math.round(sw * ratio);
  const outH = Math.round(sh * ratio);

  const out = document.createElement('canvas');
  out.width = outW;
  out.height = outH;
  const ctx = out.getContext('2d');
  if (!ctx) return undefined;

  ctx.fillStyle = '#ffffff';
  ctx.fillRect(0, 0, outW, outH);

  if (sourceCanvas) {
    ctx.drawImage(sourceCanvas, sx, sy, sw, sh, 0, 0, outW, outH);
  }

  // Draw ink strokes transformed into the crop coordinate frame
  ctx.save();
  ctx.scale(ratio, ratio);
  ctx.translate(-sx, -sy);
  drawStrokesOnContext(ctx, strokes, fullW, fullH);
  ctx.restore();

  // Highlight the target box subtly so AI knows exactly WHICH answer to grade
  const bx = (box.x * fullW - sx) * ratio;
  const by = (box.y * fullH - sy) * ratio;
  const bw = box.w * fullW * ratio;
  const bh = box.h * fullH * ratio;
  ctx.save();
  ctx.strokeStyle = '#6366f1';
  ctx.lineWidth = 2.5;
  ctx.setLineDash([6, 4]);
  ctx.strokeRect(bx, by, bw, bh);
  ctx.restore();

  return out.toDataURL('image/jpeg', 0.86);
}
