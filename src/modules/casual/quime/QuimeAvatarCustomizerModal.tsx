import { useState } from 'react';
import { Check, Coins, Lock, Palette, Sparkles, X } from 'lucide-react';
import type { QuimeAvatarConfig, QuimeEconomyState } from '../../../core/types/vault';
import { QUIME_AVATAR_COSMETICS, type QuimeCosmeticShopItem } from '../../../shared/utils/quimeEconomy';
import { QuimeAvatarSvg } from './QuimeAvatarSvg';
import { PixelBadge, PixelButton, PixelModal, PixelPanel } from './QuimePixelUi';

interface QuimeAvatarCustomizerModalProps {
  initialAvatar: QuimeAvatarConfig;
  economy?: QuimeEconomyState;
  onUpdateEconomy?: (updater: (eco: QuimeEconomyState) => QuimeEconomyState) => void;
  onNotify?: (msg: string) => void;
  onSave: (avatar: QuimeAvatarConfig) => void;
  onClose: () => void;
}

const SKIN_TONES = ['#FCE7D6', '#F4C29F', '#D99B66', '#A66E43', '#6E4228', '#A7F3D0'];
const HAIR_COLORS = ['#1E293B', '#7C2D12', '#D97706', '#FACC15', '#EC4899', '#38BDF8', '#A855F7', '#F8FAFC'];
const SHIRT_COLORS = ['#EC4899', '#EF4444', '#3B82F6', '#10B981', '#F59E0B', '#8B5CF6', '#1E293B', '#F8FAFC'];
const PANTS_COLORS = ['#1E3A8A', '#0F172A', '#334155', '#4C1D95', '#78350F', '#14532D'];
const ACCENT_COLORS = ['#FACC15', '#EC4899', '#38BDF8', '#22C55E', '#EF4444', '#F4ECD8'];

const HAIR_STYLES: Array<{ id: QuimeAvatarConfig['hairStyle']; label: string }> = [
  { id: 'spiky', label: 'Espetado' },
  { id: 'cap', label: 'Boné' },
  { id: 'bob', label: 'Curto' },
  { id: 'long', label: 'Longo' },
  { id: 'ponytail', label: 'Rabo' },
];

const SHOE_COLORS = ['#1E293B', '#7C2D12', '#DC2626', '#2563EB', '#FACC15', '#F8FAFC'];

export function QuimeAvatarCustomizerModal({
  initialAvatar,
  economy,
  onUpdateEconomy,
  onNotify,
  onSave,
  onClose,
}: QuimeAvatarCustomizerModalProps) {
  const [draft, setDraft] = useState<QuimeAvatarConfig>(initialAvatar);
  const [previewFacing, setPreviewFacing] = useState<'down' | 'left' | 'right' | 'up'>('down');

  const isCosmeticUnlocked = (item: QuimeCosmeticShopItem) => {
    if (item.freeByDefault || !economy) return true;
    return economy.unlockedCosmetics.includes(item.id);
  };

  const handleSelectOrBuyCosmetic = (item: QuimeCosmeticShopItem) => {
    if (isCosmeticUnlocked(item)) {
      setDraft((prev) => ({ ...prev, [item.slot]: item.value }));
      return;
    }
    if (!economy || !onUpdateEconomy) return;
    if (economy.coins < item.priceQ) {
      onNotify?.(`Q$ insuficientes! ${item.name} custa ${item.priceQ} Q$.`);
      return;
    }
    onUpdateEconomy((eco) => ({
      ...eco,
      coins: eco.coins - item.priceQ,
      unlockedCosmetics: Array.from(new Set([...eco.unlockedCosmetics, item.id])),
    }));
    setDraft((prev) => ({ ...prev, [item.slot]: item.value }));
    onNotify?.(`Comprou e equipou: ${item.name}!`);
  };

  const renderSwatchRow = (
    label: string,
    colors: string[],
    selected: string,
    onPick: (c: string) => void
  ) => (
    <div className="space-y-1.5">
      <div className="text-[11px] font-semibold uppercase tracking-wider text-[var(--cg-ink-muted)]">
        {label}
      </div>
      <div className="flex flex-wrap gap-1.5">
        {colors.map((c) => (
          <button
            key={c}
            type="button"
            onClick={() => onPick(c)}
            aria-label={`${label}: ${c}`}
            className={`w-6 h-6 rounded-lg border transition cursor-pointer ${
              selected === c
                ? 'border-white ring-2 ring-[#EC4899] scale-110'
                : 'border-[var(--cg-border)] hover:scale-105'
            }`}
            style={{ backgroundColor: c }}
          />
        ))}
      </div>
    </div>
  );

  return (
    <PixelModal
      open
      onClose={onClose}
      title="Estúdio Visual · Avatar de Quimê"
      tone="rose"
      maxWidthClass="max-w-md"
      headerRight={
        economy ? (
          <PixelBadge tone="gold">
            <Coins className="w-3 h-3" />
            <span>{economy.coins} Q$</span>
          </PixelBadge>
        ) : undefined
      }
    >
      <div className="space-y-4 max-h-[75vh] overflow-y-auto quime-pixel-scroll pr-1">
        {/* Preview + Name */}
        <PixelPanel elevated className="flex items-center gap-4 !p-3">
          <div className="flex flex-col items-center gap-1.5">
            <div className="w-20 h-20 bg-[#191528] border-2 border-[#181425] flex items-center justify-center">
              <QuimeAvatarSvg avatar={draft} facing={previewFacing} size={64} />
            </div>
            <div className="flex gap-1">
              {(['down', 'left', 'right', 'up'] as const).map((dir) => (
                <PixelButton
                  key={dir}
                  size="xs"
                  active={previewFacing === dir}
                  tone={previewFacing === dir ? 'rose' : 'default'}
                  onClick={() => setPreviewFacing(dir)}
                >
                  {dir === 'down' ? 'F' : dir === 'up' ? 'C' : dir === 'left' ? 'E' : 'D'}
                </PixelButton>
              ))}
            </div>
          </div>

          <div className="flex-1 space-y-2">
            <label className="block text-[11px] font-bold uppercase tracking-wider text-[#A8AFC9]">
              Nome em Quimê
            </label>
            <input
              type="text"
              maxLength={18}
              value={draft.trainerName}
              onChange={(e) => setDraft((prev) => ({ ...prev, trainerName: e.target.value }))}
              placeholder="Viajante"
              className="w-full px-3 py-1.5 border-2 border-[#565078] bg-[#191528] text-xs text-[#F4ECD8] focus:outline-none focus:border-[#E84A63]"
            />
            <PixelButton
              size="xs"
              onClick={() => {
                const pick = <T,>(arr: T[]) => arr[Math.floor(Math.random() * arr.length)];
                setDraft((prev) => ({
                  ...prev,
                  skinTone: pick(SKIN_TONES),
                  hairStyle: pick(HAIR_STYLES).id,
                  hairColor: pick(HAIR_COLORS),
                  shirtColor: pick(SHIRT_COLORS),
                  pantsColor: pick(PANTS_COLORS),
                  accentColor: pick(ACCENT_COLORS),
                }));
              }}
            >
              <Sparkles className="w-3 h-3 text-[#E84A63]" />
              <span>Aleatório</span>
            </PixelButton>
          </div>
        </PixelPanel>

        {/* Hair Style */}
        <div className="space-y-1.5">
          <div className="text-[11px] font-bold uppercase tracking-wider text-[#A8AFC9]">
            Estilo de Cabelo
          </div>
          <div className="flex flex-wrap gap-1.5">
            {HAIR_STYLES.map((hs) => (
              <PixelButton
                key={hs.id}
                size="xs"
                active={draft.hairStyle === hs.id}
                tone={draft.hairStyle === hs.id ? 'rose' : 'default'}
                onClick={() => setDraft((prev) => ({ ...prev, hairStyle: hs.id }))}
              >
                {hs.label}
              </PixelButton>
            ))}
          </div>
        </div>

        {renderSwatchRow('Tom de Pele', SKIN_TONES, draft.skinTone, (c) =>
          setDraft((prev) => ({ ...prev, skinTone: c }))
        )}
        {renderSwatchRow('Cor do Cabelo', HAIR_COLORS, draft.hairColor, (c) =>
          setDraft((prev) => ({ ...prev, hairColor: c }))
        )}
        {renderSwatchRow('Camisa / Jaqueta', SHIRT_COLORS, draft.shirtColor, (c) =>
          setDraft((prev) => ({ ...prev, shirtColor: c }))
        )}
        {renderSwatchRow('Calça', PANTS_COLORS, draft.pantsColor, (c) =>
          setDraft((prev) => ({ ...prev, pantsColor: c }))
        )}
        {renderSwatchRow('Detalhe / Boné', ACCENT_COLORS, draft.accentColor, (c) =>
          setDraft((prev) => ({ ...prev, accentColor: c }))
        )}
        {renderSwatchRow('Botas / Tênis', SHOE_COLORS, draft.shoeColor ?? '#1E293B', (c) =>
          setDraft((prev) => ({ ...prev, shoeColor: c }))
        )}

        {(
          [
            { slot: 'outfitStyle', title: 'Roupas & Casacos' },
            { slot: 'hatStyle', title: 'Chapéus & Acessórios de Cabeça' },
            { slot: 'glassesStyle', title: 'Óculos & Visores' },
          ] as const
        ).map((group) => (
          <div key={group.slot} className="space-y-1.5">
            <div className="text-[11px] font-bold uppercase tracking-wider text-[#A8AFC9]">
              {group.title}
            </div>
            <div className="flex flex-wrap gap-1.5">
              {QUIME_AVATAR_COSMETICS.filter((c) => c.slot === group.slot).map((item) => {
                const unlocked = isCosmeticUnlocked(item);
                const currentVal =
                  draft[group.slot] ??
                  (group.slot === 'outfitStyle' ? 'casual' : 'none');
                const active = currentVal === item.value;
                return (
                  <PixelButton
                    key={item.id}
                    size="xs"
                    active={active}
                    tone={active ? 'rose' : unlocked ? 'default' : 'gold'}
                    title={item.description}
                    onClick={() => handleSelectOrBuyCosmetic(item)}
                  >
                    {!unlocked && <Lock className="w-3 h-3 text-[#F7C648]" />}
                    <span>{item.name}</span>
                    {!unlocked && (
                      <span className="text-[10px] text-[#F7C648]">{item.priceQ}Q$</span>
                    )}
                  </PixelButton>
                );
              })}
            </div>
          </div>
        ))}

        <div className="flex items-center justify-end gap-2 pt-3 border-t-2 border-[#181425]">
          <PixelButton onClick={onClose}>
            Cancelar
          </PixelButton>
          <PixelButton
            tone="rose"
            onClick={() =>
              onSave({
                ...draft,
                trainerName: draft.trainerName.trim() || 'Viajante',
              })
            }
          >
            <Check className="w-3.5 h-3.5" />
            <span>Salvar no Cofre</span>
          </PixelButton>
        </div>
      </div>
    </PixelModal>
  );
}
