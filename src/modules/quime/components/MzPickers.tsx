import { useEffect, useRef, useState } from 'react';
import { Dices, Layers, Users } from 'lucide-react';
import {
  COLOR_SWATCH_HUES,
  composeCharacterFaceCanvas,
  composeCharacterWalkSheet,
  createRandomCharacterRecipe,
  DEFAULT_CHARACTER_RECIPE,
  SKIN_TONE_PRESETS,
} from '../characterComposer';
import { getTintedAsset } from '../hueCache';
import { getFacesetRect, MZ_FACE_SIZE } from '../mzAssets';
import { AVAILABLE_CHARACTER_SHEETS, AVAILABLE_FACESET_SHEETS } from '../storage';
import type { CharacterLayerRecipe, MzCharacterRef, MzFacesetRef } from '../types';
import { HueShiftControl } from './HueShiftControl';
import { PixelIconButton } from './PixelUi';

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
      className="w-full aspect-square block"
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
              className={`flex-1 h-6 text-[10px] font-bold uppercase cursor-pointer ${
                active ? 'quime-pixel-btn quime-pixel-btn-active' : 'quime-pixel-btn'
              }`}
            >
              {sheet.label}
            </button>
          );
        })}
      </div>

      <div className="grid grid-cols-4 gap-1">
        {Array.from({ length: 8 }, (_, idx) => {
          const selected = !value.recipe?.enabled && value.path === sheetPath && value.index === idx;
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
                  recipe: undefined,
                })
              }
              className={`p-1 flex items-center justify-center cursor-pointer ${
                selected ? 'quime-pixel-slot-active' : 'quime-pixel-slot'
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
              className={`flex-1 h-6 text-[10px] font-bold uppercase cursor-pointer ${
                active ? 'quime-pixel-btn quime-pixel-btn-active' : 'quime-pixel-btn'
              }`}
            >
              {sheet.label}
            </button>
          );
        })}
      </div>

      <div className="grid grid-cols-4 gap-1">
        {Array.from({ length: 8 }, (_, idx) => {
          const selected = !value?.recipe?.enabled && value?.path === sheetPath && value?.index === idx;
          return (
            <button
              key={idx}
              type="button"
              aria-label={`Selecionar rosto ${idx + 1}`}
              onClick={() =>
                onChange({ path: sheetPath, index: idx, isExpressionSheet: false, recipe: undefined })
              }
              className={`p-0.5 cursor-pointer ${
                selected ? 'quime-pixel-slot-active' : 'quime-pixel-slot'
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

function LayeredLivePreview({ recipe }: { recipe: CharacterLayerRecipe }) {
  const walkRef = useRef<HTMLCanvasElement | null>(null);
  const faceRef = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    let cancelled = false;
    let timer: number | null = null;

    void composeCharacterWalkSheet(recipe).then((sheet) => {
      if (cancelled || !walkRef.current) return;
      const ctx = walkRef.current.getContext('2d');
      if (!ctx) return;
      const steps = [1, 0, 1, 2];
      let cursor = 0;
      const drawStep = () => {
        const step = steps[cursor];
        ctx.clearRect(0, 0, 48, 48);
        ctx.imageSmoothingEnabled = false;
        ctx.drawImage(sheet, step * 48, 0, 48, 48, 0, 0, 48, 48);
      };
      drawStep();
      timer = window.setInterval(() => {
        cursor = (cursor + 1) % steps.length;
        drawStep();
      }, 240);
    });

    void composeCharacterFaceCanvas(recipe).then((face) => {
      if (cancelled || !faceRef.current) return;
      const ctx = faceRef.current.getContext('2d');
      if (!ctx) return;
      ctx.clearRect(0, 0, 144, 144);
      ctx.imageSmoothingEnabled = false;
      ctx.drawImage(face, 0, 0, 144, 144);
    });

    return () => {
      cancelled = true;
      if (timer !== null) window.clearInterval(timer);
    };
  }, [recipe]);

  return (
    <div className="flex items-center justify-center gap-3 p-2 quime-pixel-panel-dark">
      <div className="w-16 h-16 p-1 quime-pixel-slot flex items-center justify-center">
        <canvas
          ref={walkRef}
          width={48}
          height={48}
          className="w-14 h-14 block"
          style={{ imageRendering: 'pixelated' }}
          aria-label="Preview de caminhada em camadas"
        />
      </div>
      <div className="w-16 h-16 p-1 quime-pixel-slot">
        <canvas
          ref={faceRef}
          width={144}
          height={144}
          className="w-full h-full block"
          style={{ imageRendering: 'pixelated' }}
          aria-label="Preview de retrato em camadas"
        />
      </div>
    </div>
  );
}

function ColorSwatchRow({
  value,
  onSelect,
  labelPrefix,
}: {
  value: number;
  onSelect: (hue: number) => void;
  labelPrefix: string;
}) {
  return (
    <div className="flex items-center gap-1 flex-wrap">
      {COLOR_SWATCH_HUES.map((sw) => {
        const active = value === sw.hue;
        return (
          <button
            key={sw.hue}
            type="button"
            aria-label={`${labelPrefix} matiz ${sw.hue}`}
            onClick={() => onSelect(sw.hue)}
            className={`w-5 h-5 cursor-pointer border-2 ${
              active ? 'border-emerald-400 scale-110' : 'border-[#090705]'
            }`}
            style={{ backgroundColor: sw.color }}
          />
        );
      })}
    </div>
  );
}

const ACCESSORY_LIST: ReadonlyArray<{
  id: CharacterLayerRecipe['accessory'];
  code: string;
  label: string;
}> = [
  { id: 'none', code: '–', label: 'Sem acessório' },
  { id: 'glasses1', code: 'G1', label: 'Óculos redondos' },
  { id: 'glasses2', code: 'G2', label: 'Óculos quadrados' },
  { id: 'ribbon', code: 'LÇ', label: 'Laço' },
  { id: 'flower', code: 'FL', label: 'Flor' },
  { id: 'ears', code: 'OR', label: 'Orelhas felinas' },
];

export function CharacterAppearanceStudio({
  character,
  face,
  onChange,
}: {
  character: MzCharacterRef;
  face?: MzFacesetRef;
  onChange: (next: { character: MzCharacterRef; face: MzFacesetRef }) => void;
}) {
  const isCustom = Boolean(character.recipe?.enabled);
  const recipe: CharacterLayerRecipe = character.recipe ?? {
    ...DEFAULT_CHARACTER_RECIPE,
    enabled: true,
  };

  const applyRecipe = (nextRecipe: CharacterLayerRecipe) => {
    const clean = { ...nextRecipe, enabled: true };
    onChange({
      character: { ...character, recipe: clean },
      face: {
        path: face?.path ?? '/assets/quime/faces/Actor1.png',
        index: face?.index ?? 0,
        isExpressionSheet: false,
        recipe: clean,
      },
    });
  };

  return (
    <div className="flex flex-col gap-2">
      {/* Mode switch: Ready MZ Sheet vs Layered Composer */}
      <div className="flex items-center gap-1">
        <PixelIconButton
          label="Sprites prontos do MZ"
          active={!isCustom}
          size="sm"
          className="flex-1"
          onClick={() =>
            onChange({
              character: { ...character, recipe: undefined },
              face: {
                path: face?.path ?? '/assets/quime/faces/Actor1.png',
                index: face?.index ?? 0,
                isExpressionSheet: false,
                recipe: undefined,
              },
            })
          }
        >
          <Users className="w-[14px] h-[14px]" strokeWidth={2} />
        </PixelIconButton>

        <PixelIconButton
          label="Criador em camadas (Corpo, Cabelo, Roupa, Acessórios)"
          active={isCustom}
          size="sm"
          className="flex-1"
          onClick={() => applyRecipe(recipe)}
        >
          <Layers className="w-[14px] h-[14px]" strokeWidth={2} />
        </PixelIconButton>

        {isCustom && (
          <PixelIconButton
            label="Sortear visual aleatório"
            size="sm"
            onClick={() => applyRecipe(createRandomCharacterRecipe())}
          >
            <Dices className="w-[14px] h-[14px]" strokeWidth={2} />
          </PixelIconButton>
        )}
      </div>

      {!isCustom ? (
        <div className="flex flex-col gap-2">
          <MzCharacterPicker
            value={character}
            onChange={(nextChar) =>
              onChange({
                character: nextChar,
                face: face ?? { path: '/assets/quime/faces/Actor1.png', index: 0 },
              })
            }
          />
          <HueShiftControl
            hue={character.hue}
            saturation={character.saturation}
            showSaturation
            onChange={({ hue, saturation }) =>
              onChange({
                character: {
                  ...character,
                  hue: hue || undefined,
                  saturation: saturation === 100 ? undefined : saturation,
                },
                face: face ?? { path: '/assets/quime/faces/Actor1.png', index: 0 },
              })
            }
          />
          <MzFacesetPicker
            value={face}
            onChange={(nextFace) => onChange({ character, face: nextFace })}
          />
        </div>
      ) : (
        <div className="flex flex-col gap-2">
          <LayeredLivePreview recipe={recipe} />

          {/* Skin tone swatches */}
          <div className="flex items-center justify-between gap-1 p-1.5 quime-pixel-slot">
            <span className="text-[9px] font-bold uppercase text-amber-200/80">PELE</span>
            <div className="flex items-center gap-1">
              {SKIN_TONE_PRESETS.map((sk) => (
                <button
                  key={sk.id}
                  type="button"
                  aria-label={`Tom de pele ${sk.id + 1}`}
                  onClick={() => applyRecipe({ ...recipe, skinTone: sk.id })}
                  className={`w-5 h-5 cursor-pointer border-2 ${
                    recipe.skinTone === sk.id ? 'border-emerald-400 scale-110' : 'border-[#090705]'
                  }`}
                  style={{ backgroundColor: sk.swatch }}
                />
              ))}
            </div>
          </div>

          {/* Hair front + rear independent + color */}
          <div className="p-1.5 quime-pixel-slot flex flex-col gap-1.5">
            <div className="flex items-center justify-between gap-1">
              <span className="text-[9px] font-bold uppercase text-amber-200/80">FRANJA</span>
              <div className="flex gap-1 flex-wrap justify-end">
                {([1, 2, 3, 4, 5, 6, 7, 8] as const).map((h) => (
                  <button
                    key={h}
                    type="button"
                    aria-label={`Franja estilo ${h}`}
                    onClick={() => applyRecipe({ ...recipe, hairStyle: h, frontHairStyle: h })}
                    className={`w-5 h-5 text-[9px] font-bold cursor-pointer ${
                      (recipe.frontHairStyle ?? recipe.hairStyle) === h
                        ? 'quime-pixel-btn quime-pixel-btn-active'
                        : 'quime-pixel-btn'
                    }`}
                  >
                    {h}
                  </button>
                ))}
              </div>
            </div>
            <div className="flex items-center justify-between gap-1">
              <span className="text-[9px] font-bold uppercase text-amber-200/80">TRÁS</span>
              <div className="flex gap-1 flex-wrap justify-end">
                {([0, 1, 2, 3, 4, 5, 6, 7, 8] as const).map((h) => (
                  <button
                    key={h}
                    type="button"
                    aria-label={h === 0 ? 'Sem cabelo atrás' : `Cabelo atrás ${h}`}
                    onClick={() => applyRecipe({ ...recipe, rearHairStyle: h })}
                    className={`w-5 h-5 text-[9px] font-bold cursor-pointer ${
                      (recipe.rearHairStyle ?? recipe.hairStyle) === h
                        ? 'quime-pixel-btn quime-pixel-btn-active'
                        : 'quime-pixel-btn'
                    }`}
                  >
                    {h === 0 ? '–' : h}
                  </button>
                ))}
              </div>
            </div>
            <ColorSwatchRow
              value={recipe.hairHue}
              onSelect={(hairHue) => applyRecipe({ ...recipe, hairHue, rearHairHue: hairHue })}
              labelPrefix="Cor do cabelo"
            />
          </div>

          {/* Eyes + Eyebrows + Mouth */}
          <div className="p-1.5 quime-pixel-slot flex flex-col gap-1.5">
            <div className="flex items-center justify-between gap-1">
              <span className="text-[9px] font-bold uppercase text-amber-200/80">OLHOS</span>
              <div className="flex gap-1">
                {([1, 2, 3, 4, 5, 6] as const).map((ey) => (
                  <button
                    key={ey}
                    type="button"
                    aria-label={`Olhos estilo ${ey}`}
                    onClick={() => applyRecipe({ ...recipe, eyesStyle: ey })}
                    className={`w-5 h-5 text-[9px] font-bold cursor-pointer ${
                      recipe.eyesStyle === ey ? 'quime-pixel-btn quime-pixel-btn-active' : 'quime-pixel-btn'
                    }`}
                  >
                    {ey}
                  </button>
                ))}
              </div>
            </div>
            <div className="flex items-center justify-between gap-1">
              <span className="text-[9px] font-bold uppercase text-amber-200/80">SOBR.</span>
              <div className="flex gap-1">
                {([1, 2, 3, 4] as const).map((eb) => (
                  <button
                    key={eb}
                    type="button"
                    aria-label={`Sobrancelha ${eb}`}
                    onClick={() => applyRecipe({ ...recipe, eyebrowsStyle: eb })}
                    className={`w-5 h-5 text-[9px] font-bold cursor-pointer ${
                      (recipe.eyebrowsStyle ?? 1) === eb ? 'quime-pixel-btn quime-pixel-btn-active' : 'quime-pixel-btn'
                    }`}
                  >
                    {eb}
                  </button>
                ))}
              </div>
              <span className="text-[9px] font-bold uppercase text-amber-200/80 ml-1">BOCA</span>
              <div className="flex gap-1">
                {([1, 2, 3, 4, 5] as const).map((m) => (
                  <button
                    key={m}
                    type="button"
                    aria-label={`Boca ${m}`}
                    onClick={() => applyRecipe({ ...recipe, mouthStyle: m })}
                    className={`w-5 h-5 text-[9px] font-bold cursor-pointer ${
                      recipe.mouthStyle === m ? 'quime-pixel-btn quime-pixel-btn-active' : 'quime-pixel-btn'
                    }`}
                  >
                    {m}
                  </button>
                ))}
              </div>
            </div>
            <ColorSwatchRow
              value={recipe.eyesHue}
              onSelect={(eyesHue) => applyRecipe({ ...recipe, eyesHue })}
              labelPrefix="Cor dos olhos"
            />
          </div>

          {/* Clothing style 1..8 + color */}
          <div className="p-1.5 quime-pixel-slot flex flex-col gap-1.5">
            <div className="flex items-center justify-between gap-1">
              <span className="text-[9px] font-bold uppercase text-amber-200/80">TRAJE</span>
              <div className="flex gap-1 flex-wrap justify-end">
                {([1, 2, 3, 4, 5, 6, 7, 8] as const).map((cl) => (
                  <button
                    key={cl}
                    type="button"
                    aria-label={`Traje estilo ${cl}`}
                    onClick={() => applyRecipe({ ...recipe, clothingStyle: cl })}
                    className={`w-5 h-5 text-[9px] font-bold cursor-pointer ${
                      recipe.clothingStyle === cl ? 'quime-pixel-btn quime-pixel-btn-active' : 'quime-pixel-btn'
                    }`}
                  >
                    {cl}
                  </button>
                ))}
              </div>
            </div>
            <ColorSwatchRow
              value={recipe.clothingHue}
              onSelect={(clothingHue) => applyRecipe({ ...recipe, clothingHue })}
              labelPrefix="Cor do traje"
            />
          </div>

          {/* Modular Accessories (Glasses, Hats, Ears, Neck, Back, Details) */}
          <div className="p-1.5 quime-pixel-slot flex flex-col gap-1.5">
            <div className="flex items-center justify-between gap-1">
              <span className="text-[9px] font-bold uppercase text-amber-200/80">ÓCULOS</span>
              <div className="flex gap-1">
                {([
                  ['none', '–'],
                  ['glasses1', '1'],
                  ['glasses2', '2'],
                  ['glasses3', '3'],
                  ['glasses4', '4'],
                ] as const).map(([id, code]) => (
                  <button
                    key={id}
                    type="button"
                    aria-label={`Óculos ${id}`}
                    onClick={() => applyRecipe({ ...recipe, glassesStyle: id, accessory: 'none' })}
                    className={`w-5 h-5 text-[9px] font-bold cursor-pointer ${
                      (recipe.glassesStyle ?? 'none') === id
                        ? 'quime-pixel-btn quime-pixel-btn-active'
                        : 'quime-pixel-btn'
                    }`}
                  >
                    {code}
                  </button>
                ))}
              </div>
            </div>

            <div className="flex items-center justify-between gap-1">
              <span className="text-[9px] font-bold uppercase text-amber-200/80">CHAPÉU</span>
              <div className="flex gap-1 flex-wrap justify-end">
                {([
                  ['none', '–'],
                  ['ribbon', 'L'],
                  ['flower', 'F'],
                  ['tiara', 'T'],
                  ['beret', 'B'],
                  ['witch', 'M'],
                  ['cap', 'C'],
                  ['crown', 'R'],
                ] as const).map(([id, code]) => (
                  <button
                    key={id}
                    type="button"
                    aria-label={`Chapéu ${id}`}
                    onClick={() => applyRecipe({ ...recipe, hatStyle: id, accessory: 'none' })}
                    className={`w-5 h-5 text-[9px] font-bold cursor-pointer ${
                      (recipe.hatStyle ?? 'none') === id
                        ? 'quime-pixel-btn quime-pixel-btn-active'
                        : 'quime-pixel-btn'
                    }`}
                  >
                    {code}
                  </button>
                ))}
              </div>
            </div>

            <div className="flex items-center justify-between gap-1">
              <span className="text-[9px] font-bold uppercase text-amber-200/80">ORELHA</span>
              <div className="flex gap-1">
                {([
                  ['none', '–'],
                  ['ears1', '1'],
                  ['ears2', '2'],
                  ['ears3', '3'],
                ] as const).map(([id, code]) => (
                  <button
                    key={id}
                    type="button"
                    aria-label={`Orelhas ${id}`}
                    onClick={() => applyRecipe({ ...recipe, earsStyle: id, accessory: 'none' })}
                    className={`w-5 h-5 text-[9px] font-bold cursor-pointer ${
                      (recipe.earsStyle ?? 'none') === id
                        ? 'quime-pixel-btn quime-pixel-btn-active'
                        : 'quime-pixel-btn'
                    }`}
                  >
                    {code}
                  </button>
                ))}
              </div>
              <span className="text-[9px] font-bold uppercase text-amber-200/80 ml-1">COSTAS</span>
              <div className="flex gap-1">
                {([
                  ['none', '–'],
                  ['cloak1', 'C1'],
                  ['cloak2', 'C2'],
                  ['wing1', 'A1'],
                  ['wing2', 'A2'],
                ] as const).map(([id, code]) => (
                  <button
                    key={id}
                    type="button"
                    aria-label={`Costas ${id}`}
                    onClick={() => applyRecipe({ ...recipe, backStyle: id })}
                    className={`px-1 h-5 text-[8px] font-bold cursor-pointer ${
                      (recipe.backStyle ?? 'none') === id
                        ? 'quime-pixel-btn quime-pixel-btn-active'
                        : 'quime-pixel-btn'
                    }`}
                  >
                    {code}
                  </button>
                ))}
              </div>
            </div>

            <div className="flex items-center justify-between gap-1">
              <span className="text-[9px] font-bold uppercase text-amber-200/80">PESCOÇO</span>
              <div className="flex gap-1">
                {([
                  ['none', '–'],
                  ['choker', 'CH'],
                  ['necklace', 'CL'],
                  ['scarf', 'CF'],
                  ['bowtie', 'LV'],
                ] as const).map(([id, code]) => (
                  <button
                    key={id}
                    type="button"
                    aria-label={`Pescoço ${id}`}
                    onClick={() => applyRecipe({ ...recipe, neckStyle: id })}
                    className={`px-1 h-5 text-[8px] font-bold cursor-pointer ${
                      (recipe.neckStyle ?? 'none') === id
                        ? 'quime-pixel-btn quime-pixel-btn-active'
                        : 'quime-pixel-btn'
                    }`}
                  >
                    {code}
                  </button>
                ))}
              </div>
              <span className="text-[9px] font-bold uppercase text-amber-200/80 ml-1">DET.</span>
              <div className="flex gap-1">
                {([
                  ['none', '–'],
                  ['blush', 'B'],
                  ['mark1', '1'],
                  ['mark2', '2'],
                ] as const).map(([id, code]) => (
                  <button
                    key={id}
                    type="button"
                    aria-label={`Detalhe ${id}`}
                    onClick={() => applyRecipe({ ...recipe, detailStyle: id })}
                    className={`w-5 h-5 text-[8px] font-bold cursor-pointer ${
                      (recipe.detailStyle ?? 'none') === id
                        ? 'quime-pixel-btn quime-pixel-btn-active'
                        : 'quime-pixel-btn'
                    }`}
                  >
                    {code}
                  </button>
                ))}
              </div>
            </div>

            <ColorSwatchRow
              value={recipe.accessoryHue ?? recipe.hatHue ?? 0}
              onSelect={(hue) =>
                applyRecipe({
                  ...recipe,
                  accessoryHue: hue,
                  glassesHue: hue,
                  hatHue: hue,
                  earsHue: hue,
                  neckHue: hue,
                  backHue: hue,
                  detailHue: hue,
                })
              }
              labelPrefix="Cor dos acessórios"
            />
          </div>
        </div>
      )}
    </div>
  );
}
