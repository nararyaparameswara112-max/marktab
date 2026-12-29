import React, { useEffect, useRef, useState } from 'react';
import type { DrawingStyle, InkStroke, StrokePoint, ToolMode } from '../types';
import { drawStrokesOnContext, uid } from '../utils/fileHelpers';

interface InkOverlayProps {
  pageIndex: number;
  width: number;
  height: number;
  tool: ToolMode;
  strokes: InkStroke[];
  drawingStyle: DrawingStyle;
  onAddStroke: (stroke: InkStroke) => void;
  onEraseStrokes: (idsToRemove: string[]) => void;
  onCreateBoxFromRect: (rect: { x: number; y: number; w: number; h: number }, isHandwriting: boolean) => void;
  onBackgroundClick: () => void;
}

export const InkOverlay: React.FC<InkOverlayProps> = ({
  pageIndex,
  width,
  height,
  tool,
  strokes,
  drawingStyle,
  onAddStroke,
  onEraseStrokes,
  onCreateBoxFromRect,
  onBackgroundClick,
}) => {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const [liveStroke, setLiveStroke] = useState<InkStroke | null>(null);
  const [dragRect, setDragRect] = useState<{
    x1: number;
    y1: number;
    x2: number;
    y2: number;
  } | null>(null);
  const erasedRef = useRef<Set<string>>(new Set());
  const isDrawingRef = useRef(false);
  const activePointerIdRef = useRef<number | null>(null);
  const activeModeRef = useRef<'draw' | 'erase' | 'rect'>('draw');
  const seenStylusRef = useRef(false);

  // Redraw ink strokes cleanly whenever strokes, size, or live stroke changes
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas || width <= 0 || height <= 0) return;

    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    canvas.width = Math.round(width * dpr);
    canvas.height = Math.round(height * dpr);
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, width, height);

    const all = liveStroke ? [...strokes, liveStroke] : strokes;
    drawStrokesOnContext(ctx, all, width, height);
  }, [strokes, liveStroke, width, height]);

  const toNormPoint = (
    clientX: number,
    clientY: number,
    rect: DOMRect,
    pressure?: number,
    pointerType?: string
  ): StrokePoint => {
    const pt: StrokePoint = {
      x: Math.min(1, Math.max(0, (clientX - rect.left) / Math.max(1, rect.width))),
      y: Math.min(1, Math.max(0, (clientY - rect.top) / Math.max(1, rect.height))),
    };
    if (
      drawingStyle.pressureSensitive !== false &&
      pointerType === 'pen' &&
      typeof pressure === 'number' &&
      pressure > 0
    ) {
      pt.p = Math.min(1, Math.max(0.08, pressure));
    }
    return pt;
  };

  const eraseAt = (pt: StrokePoint) => {
    const threshNorm = drawingStyle.eraserWidth / 800;
    const hitIds: string[] = [];
    for (const s of strokes) {
      if (erasedRef.current.has(s.id)) continue;
      for (const p of s.points) {
        const dx = p.x - pt.x;
        const dy = (p.y - pt.y) * (height / Math.max(1, width));
        if (Math.hypot(dx, dy) <= threshNorm + s.width / 1600) {
          hitIds.push(s.id);
          erasedRef.current.add(s.id);
          break;
        }
      }
    }
    if (hitIds.length > 0) {
      onEraseStrokes(hitIds);
    }
  };

  const handlePointerDown = (e: React.PointerEvent) => {
    if (e.pointerType === 'mouse' && e.button !== 0) return;

    if (e.pointerType === 'pen') {
      seenStylusRef.current = true;
    }

    // Palm rejection: ignore finger/palm touches when "Stylus Only" is enabled or after a stylus is actively used
    const isInkTool = tool === 'pen' || tool === 'highlighter' || tool === 'eraser';
    if (isInkTool && e.pointerType === 'touch' && drawingStyle.stylusOnly) {
      return;
    }

    // Avoid hijacking an existing active stylus stroke with a resting palm
    if (activePointerIdRef.current !== null && activePointerIdRef.current !== e.pointerId) {
      return;
    }

    if (tool === 'select') {
      onBackgroundClick();
      return;
    }

    e.preventDefault();
    e.stopPropagation();
    (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
    const rect = (e.currentTarget as HTMLElement).getBoundingClientRect();
    const pt = toNormPoint(e.clientX, e.clientY, rect, e.pressure, e.pointerType);

    isDrawingRef.current = true;
    activePointerIdRef.current = e.pointerId;

    // Support Xiaomi Smart Pen / S Pen / Surface Pen hardware eraser button (button 5 / buttons 32)
    const hardwareEraser = e.pointerType === 'pen' && (e.button === 5 || (e.buttons & 32) === 32);

    if (tool === 'eraser' || hardwareEraser) {
      activeModeRef.current = 'erase';
      erasedRef.current.clear();
      eraseAt(pt);
    } else if (tool === 'pen' || tool === 'highlighter') {
      activeModeRef.current = 'draw';
      const stroke: InkStroke = {
        id: uid('strk'),
        pageIndex,
        tool,
        color: tool === 'pen' ? drawingStyle.penColor : drawingStyle.highlighterColor,
        width: tool === 'pen' ? drawingStyle.penWidth : drawingStyle.highlighterWidth,
        opacity: tool === 'pen' ? 0.95 : 0.38,
        points: [pt],
      };
      setLiveStroke(stroke);
    } else if (tool === 'textbox' || tool === 'checkArea') {
      activeModeRef.current = 'rect';
      setDragRect({ x1: pt.x, y1: pt.y, x2: pt.x, y2: pt.y });
    }
  };

  const handlePointerMove = (e: React.PointerEvent) => {
    if (!isDrawingRef.current || activePointerIdRef.current !== e.pointerId) return;
    e.preventDefault();
    const rect = (e.currentTarget as HTMLElement).getBoundingClientRect();

    // Use coalesced events for buttery-smooth 120Hz Apple Pencil / Xiaomi Smart Pen strokes
    const nativeEv = e.nativeEvent as PointerEvent;
    const events =
      typeof nativeEv.getCoalescedEvents === 'function' && activeModeRef.current === 'draw'
        ? nativeEv.getCoalescedEvents()
        : [nativeEv];

    const newPoints = events.map((ev) =>
      toNormPoint(ev.clientX, ev.clientY, rect, ev.pressure, ev.pointerType)
    );
    const lastPt = newPoints[newPoints.length - 1];

    if (activeModeRef.current === 'draw') {
      setLiveStroke((prev) => {
        if (!prev) return null;
        const pts = [...prev.points];
        for (const pt of newPoints) {
          const tail = pts[pts.length - 1];
          if (!tail || Math.hypot(tail.x - pt.x, tail.y - pt.y) >= 0.0012) {
            pts.push(pt);
          }
        }
        return { ...prev, points: pts };
      });
    } else if (activeModeRef.current === 'erase' && lastPt) {
      eraseAt(lastPt);
    } else if (activeModeRef.current === 'rect' && lastPt) {
      setDragRect((prev) => (prev ? { ...prev, x2: lastPt.x, y2: lastPt.y } : null));
    }
  };

  const handlePointerUp = (e: React.PointerEvent) => {
    if (!isDrawingRef.current || activePointerIdRef.current !== e.pointerId) return;
    isDrawingRef.current = false;
    activePointerIdRef.current = null;

    if (activeModeRef.current === 'draw' && liveStroke) {
      onAddStroke(liveStroke);
      setLiveStroke(null);
    } else if (activeModeRef.current === 'erase') {
      erasedRef.current.clear();
    } else if (activeModeRef.current === 'rect' && dragRect) {
      const x = Math.min(dragRect.x1, dragRect.x2);
      const y = Math.min(dragRect.y1, dragRect.y2);
      const w = Math.abs(dragRect.x2 - dragRect.x1);
      const h = Math.abs(dragRect.y2 - dragRect.y1);

      setDragRect(null);

      if (tool === 'textbox') {
        // Click creates a comfortable default box; drag uses custom size!
        if (w < 0.03 && h < 0.02) {
          onCreateBoxFromRect(
            {
              x: Math.min(x, 0.74),
              y: Math.min(y, 0.94),
              w: 0.22,
              h: 0.052,
            },
            false
          );
        } else {
          onCreateBoxFromRect(
            {
              x,
              y,
              w: Math.max(0.08, w),
              h: Math.max(0.038, h),
            },
            false
          );
        }
      } else if (tool === 'checkArea') {
        if (w > 0.04 && h > 0.025) {
          onCreateBoxFromRect({ x, y, w, h }, true);
        }
      }
    }
  };

  const cursorClass =
    tool === 'pen' || tool === 'highlighter'
      ? 'cursor-pen'
      : tool === 'eraser'
        ? 'cursor-eraser'
        : tool === 'textbox'
          ? 'cursor-textbox'
          : tool === 'checkArea'
            ? 'cursor-crosshair'
            : 'cursor-default';

  const previewRect = dragRect
    ? {
        left: `${Math.min(dragRect.x1, dragRect.x2) * 100}%`,
        top: `${Math.min(dragRect.y1, dragRect.y2) * 100}%`,
        width: `${Math.abs(dragRect.x2 - dragRect.x1) * 100}%`,
        height: `${Math.abs(dragRect.y2 - dragRect.y1) * 100}%`,
      }
    : null;

  // When Stylus Only is ON, allow finger touch to scroll the PDF cleanly while stylus still draws!
  const isInkMode = tool === 'pen' || tool === 'highlighter' || tool === 'eraser';
  const touchActionClass =
    isInkMode && drawingStyle.stylusOnly ? 'touch-pan-x touch-pan-y' : 'touch-none';

  return (
    <div
      style={{ WebkitTouchCallout: 'none', WebkitUserSelect: 'none' }}
      className={`absolute inset-0 z-10 select-none ${touchActionClass} ${cursorClass}`}
      onContextMenu={(e) => {
        if (isInkMode) e.preventDefault();
      }}
      onPointerDown={handlePointerDown}
      onPointerMove={handlePointerMove}
      onPointerUp={handlePointerUp}
      onPointerCancel={handlePointerUp}
    >
      <canvas
        ref={canvasRef}
        style={{ width: `${width}px`, height: `${height}px` }}
        className="pointer-events-none block h-full w-full"
      />

      {previewRect && (
        <div
          style={previewRect}
          className={`pointer-events-none absolute rounded-lg border-2 border-dashed ${
            tool === 'checkArea'
              ? 'border-violet-600 bg-violet-500/10'
              : 'border-indigo-500 bg-indigo-500/10'
          }`}
        />
      )}
    </div>
  );
};
