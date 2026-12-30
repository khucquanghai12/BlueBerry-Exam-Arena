import React, { useEffect, useRef, useState } from 'react';
import { Crosshair, RotateCcw } from 'lucide-react';
import type { Point2D } from '../services/omrEngine';

interface CornerAdjusterProps {
  imageSrc: string;
  corners: [Point2D, Point2D, Point2D, Point2D]; // pixel coords relative to original image
  foundCount?: number;
  onChange: (next: [Point2D, Point2D, Point2D, Point2D]) => void;
  onAutoRedetect?: () => void;
  label?: string;
}

const CORNER_LABELS = ['TL', 'TR', 'BR', 'BL'] as const;

export const CornerAdjuster: React.FC<CornerAdjusterProps> = ({
  imageSrc,
  corners,
  foundCount,
  onChange,
  onAutoRedetect,
  label,
}) => {
  const containerRef = useRef<HTMLDivElement>(null);
  const [naturalSize, setNaturalSize] = useState<{ w: number; h: number }>({ w: 1000, h: 1414 });
  const [draggingIdx, setDraggingIdx] = useState<number | null>(null);

  const handleImgLoad = (e: React.SyntheticEvent<HTMLImageElement>) => {
    const img = e.currentTarget;
    if (img.naturalWidth > 0 && img.naturalHeight > 0) {
      setNaturalSize({ w: img.naturalWidth, h: img.naturalHeight });
    }
  };

  useEffect(() => {
    if (draggingIdx === null) return;

    const updateFromClient = (clientX: number, clientY: number) => {
      const box = containerRef.current?.getBoundingClientRect();
      if (!box || box.width === 0 || box.height === 0) return;
      const rx = Math.max(0, Math.min(1, (clientX - box.left) / box.width));
      const ry = Math.max(0, Math.min(1, (clientY - box.top) / box.height));
      const next = [...corners] as [Point2D, Point2D, Point2D, Point2D];
      next[draggingIdx] = {
        x: Math.round(rx * naturalSize.w),
        y: Math.round(ry * naturalSize.h),
      };
      onChange(next);
    };

    const onMove = (e: PointerEvent) => {
      e.preventDefault();
      updateFromClient(e.clientX, e.clientY);
    };
    const onUp = () => setDraggingIdx(null);

    window.addEventListener('pointermove', onMove, { passive: false });
    window.addEventListener('pointerup', onUp);
    window.addEventListener('pointercancel', onUp);
    return () => {
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onUp);
      window.removeEventListener('pointercancel', onUp);
    };
  }, [draggingIdx, corners, naturalSize, onChange]);

  const toPct = (p: Point2D) => ({
    x: (p.x / naturalSize.w) * 100,
    y: (p.y / naturalSize.h) * 100,
  });

  const pts = corners.map(toPct);
  const polygonPoints = pts.map((p) => `${p.x},${p.y}`).join(' ');

  return (
    <div className="space-y-2">
      <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
        <div className="flex items-center gap-2 font-bold text-[#22324A] dark:text-[#F1F5FB]">
          <Crosshair className="w-3.5 h-3.5 text-[#4A6FA5]" />
          <span>{label || 'Kéo 4 chấm vào đúng tâm 4 ô vuông đen ở 4 góc'}</span>
        </div>
        <div className="flex items-center gap-2">
          {typeof foundCount === 'number' && (
            <span
              className={`font-mono font-bold px-2 py-0.5 rounded-md text-[11px] ${
                foundCount === 4
                  ? 'bg-[#E8F7EC] text-[#1E4D2D]'
                  : 'bg-[#FFF7D6] text-[#6B4E00]'
              }`}
            >
              Tự bắt {foundCount}/4 góc
            </span>
          )}
          {onAutoRedetect && (
            <button
              type="button"
              onClick={onAutoRedetect}
              className="text-[11px] font-bold text-[#4A6FA5] hover:underline inline-flex items-center gap-1 cursor-pointer"
            >
              <RotateCcw className="w-3 h-3" />
              <span>Quét lại góc</span>
            </button>
          )}
        </div>
      </div>

      <div
        ref={containerRef}
        className="relative w-full max-w-md mx-auto rounded-xl overflow-hidden border-2 border-[#C9D7EA] dark:border-[#2F4162] bg-[#0F172A] select-none touch-none"
      >
        <img
          src={imageSrc}
          alt="Ảnh phiếu để căn 4 góc"
          onLoad={handleImgLoad}
          draggable={false}
          className="w-full h-auto block pointer-events-none"
        />

        {/* Quad Overlay */}
        <svg
          viewBox="0 0 100 100"
          preserveAspectRatio="none"
          className="absolute inset-0 w-full h-full pointer-events-none"
        >
          <polygon
            points={polygonPoints}
            fill="rgba(74, 111, 165, 0.14)"
            stroke="#38BDF8"
            strokeWidth="0.65"
            strokeDasharray="1.6 1"
          />
        </svg>

        {/* Draggable Corner Handles */}
        {pts.map((p, idx) => (
          <button
            key={CORNER_LABELS[idx]}
            type="button"
            onPointerDown={(e) => {
              e.preventDefault();
              setDraggingIdx(idx);
            }}
            style={{
              left: `${p.x}%`,
              top: `${p.y}%`,
            }}
            title={`Kéo góc ${CORNER_LABELS[idx]}`}
            className={`absolute -translate-x-1/2 -translate-y-1/2 w-8 h-8 rounded-full border-2 border-white shadow-lg flex items-center justify-center text-[10px] font-mono font-extrabold cursor-grab active:cursor-grabbing transition-transform ${
              draggingIdx === idx
                ? 'bg-[#FFE066] text-[#1E293B] scale-125'
                : 'bg-[#2563EB]/90 text-white hover:scale-110'
            }`}
          >
            {CORNER_LABELS[idx]}
          </button>
        ))}
      </div>
    </div>
  );
};
