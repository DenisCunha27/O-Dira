import { useEffect, useRef, useState } from 'react';
import { getTintedAsset } from '../hueCache';
import { getFacesetRect, MZ_FACE_SIZE } from '../mzAssets';
import { AVAILABLE_CHARACTER_SHEETS, AVAILABLE_FACESET_SHEETS } from '../storage';
import type { MzCharacterRef, MzFacesetRef } from '../types';

function CharacterCellPreview({
  path,
  index,
  animated,
  hue,
  saturation,
}: {
  path: string;
  index: number;
  animated: boolean;
  hue?: number;
  saturation?: number;
}) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    let frameIdx = 1;
    let timer: number | null = null;
    const img = new Image();
    img.decoding = 'async';

    const draw = () => {
      const fw = img.naturalWidth / 12;
      const fh = img.naturalHeight / 8;
      if (!fw || !fh) return;
      const src = getTintedAsset(`ch:${path}`, img, hue, saturation);
      const bc = index % 4;
      const br = Math.floor(index / 4);
      const sx = (bc * 3 + frameIdx) * fw;
      const sy = br * 4 * fh;
      ctx.clearRect(0, 0, canvas.width, canvas.height);
      ctx.imageSmoothingEnabled = false;
      ctx.drawImage(src, sx, sy, fw, fh, 0, 0, canvas.width, canvas.height);
    };

    img.onload = () => {
      draw();
      if (animated) {
        const steps = [1, 0, 1, 2];
        let cursor = 0;
        timer = window.setInterval(() => {
          cursor = (cursor + 1) % steps.length;
          frameIdx = steps[cursor];
          draw();
        }, 260);
      }
    };
    img.src = path;

    return () => {
      if (timer !== null) window.clearInterval(timer);
    };
  }, [path, index, animated, hue, saturation]);

  return (
    <canvas
      ref={canvasRef}
      width={48}
      height={48}
      className="w-10 h-10 block"
      style={{ imageRendering: 'pixelated' }}
      aria-hidden="true"
    />
  );
}

function FaceCellPreview({ path, index }: { path: string; index: number }) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const img = new Image();
    img.decoding = 'async';
    img.onload = () => {
      const r = getFacesetRect({ path, index });
      ctx.clearRect(0, 0, canvas.width, canvas.height);
      ctx.imageSmoothingEnabled = false;
      ctx.drawImage(img, r.sx, r.sy, r.sw, r.sh, 0, 0, canvas.width, canvas.height);
    };
    img.src = path;
  }, [path, index]);

  return (
    <canvas
      ref={canvasRef}
      width={MZ_FACE_SIZE}
      height={MZ_FACE_SIZE}
      className="w-full aspect-square block rounded-md"
      style={{ imageRendering: 'pixelated' }}
      aria-hidden="true"
    />
  );
}

export function MzCharacterPicker({
  value,
  onChange,
}: {
  value: MzCharacterRef;
  onChange: (next: MzCharacterRef) => void;
}) {
  const [sheetPath, setSheetPath] = useState(value.path);

  useEffect(() => {
    setSheetPath(value.path);
  }, [value.path]);

  return (
    <div className="flex flex-col gap-1.5">
      <div className="flex gap-1">
        {AVAILABLE_CHARACTER_SHEETS.map((sheet) => {
          const active = sheetPath === sheet.path;
          return (
            <button
              key={sheet.path}
              type="button"
              onClick={() => setSheetPath(sheet.path)}
              className={`flex-1 h-6 rounded-md text-[10px] font-semibold border transition-colors cursor-pointer ${
                active
                  ? 'border-emerald-400/60 bg-emerald-500/20 text-emerald-200'
                  : 'border-[var(--border-subtle)] bg-[var(--bg-surface)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
              }`}
            >
              {sheet.label}
            </button>
          );
        })}
      </div>

      <div className="grid grid-cols-4 gap-1">
        {Array.from({ length: 8 }, (_, idx) => {
          const selected = value.path === sheetPath && value.index === idx;
          return (
            <button
              key={idx}
              type="button"
              aria-label={`Selecionar sprite ${idx + 1}`}
              onClick={() =>
                onChange({
                  path: sheetPath,
                  index: idx,
                  hue: value.hue,
                  saturation: value.saturation,
                })
              }
              className={`p-1 rounded-lg border flex items-center justify-center cursor-pointer transition-colors ${
                selected
                  ? 'border-emerald-400 bg-emerald-500/20'
                  : 'border-[var(--border-subtle)] bg-[var(--bg-surface)] hover:border-white/30'
              }`}
            >
              <CharacterCellPreview
                path={sheetPath}
                index={idx}
                animated={selected}
                hue={selected ? value.hue : 0}
                saturation={selected ? value.saturation : 100}
              />
            </button>
          );
        })}
      </div>
    </div>
  );
}

export function MzFacesetPicker({
  value,
  onChange,
}: {
  value?: MzFacesetRef;
  onChange: (next: MzFacesetRef) => void;
}) {
  const [sheetPath, setSheetPath] = useState(
    value?.path || AVAILABLE_FACESET_SHEETS[0].path
  );

  useEffect(() => {
    if (value?.path) setSheetPath(value.path);
  }, [value?.path]);

  return (
    <div className="flex flex-col gap-1.5">
      <div className="flex gap-1">
        {AVAILABLE_FACESET_SHEETS.map((sheet) => {
          const active = sheetPath === sheet.path;
          return (
            <button
              key={sheet.path}
              type="button"
              onClick={() => setSheetPath(sheet.path)}
              className={`flex-1 h-6 rounded-md text-[10px] font-semibold border transition-colors cursor-pointer ${
                active
                  ? 'border-emerald-400/60 bg-emerald-500/20 text-emerald-200'
                  : 'border-[var(--border-subtle)] bg-[var(--bg-surface)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
              }`}
            >
              {sheet.label}
            </button>
          );
        })}
      </div>

      <div className="grid grid-cols-4 gap-1">
        {Array.from({ length: 8 }, (_, idx) => {
          const selected = value?.path === sheetPath && value?.index === idx;
          return (
            <button
              key={idx}
              type="button"
              aria-label={`Selecionar rosto ${idx + 1}`}
              onClick={() =>
                onChange({ path: sheetPath, index: idx, isExpressionSheet: false })
              }
              className={`p-0.5 rounded-lg border cursor-pointer transition-colors ${
                selected
                  ? 'border-emerald-400 bg-emerald-500/25'
                  : 'border-[var(--border-subtle)] bg-[var(--bg-surface)] hover:border-white/30'
              }`}
            >
              <FaceCellPreview path={sheetPath} index={idx} />
            </button>
          );
        })}
      </div>
    </div>
  );
}
