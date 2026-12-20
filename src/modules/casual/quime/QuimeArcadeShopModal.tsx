import { Coins, Gamepad2, Lock, Sparkles, Ticket, X } from 'lucide-react';
import type { QuimeEconomyState } from '../../../core/types/vault';
import { QUIME_ARCADE_PRIZE_ITEMS, type QuimeArcadePrizeItem } from '../../../shared/utils/quimeEconomy';
import { PixelBadge, PixelButton, PixelModal, PixelPanel } from './QuimePixelUi';

interface QuimeArcadeShopModalProps {
  economy: QuimeEconomyState;
  onUpdateEconomy: (updater: (eco: QuimeEconomyState) => QuimeEconomyState) => void;
  onNotify: (msg: string) => void;
  onClose: () => void;
}

export function QuimeArcadeShopModal({
  economy,
  onUpdateEconomy,
  onNotify,
  onClose,
}: QuimeArcadeShopModalProps) {
  const handleRedeem = (item: QuimeArcadePrizeItem) => {
    if (economy.arcadeTokens < item.costTokens) {
      onNotify(`Fichas insuficientes! Jogue Lúcia, A Cobra para ganhar mais Fichas Arcade.`);
      return;
    }
    if (item.rewardCosmeticId && economy.unlockedCosmetics.includes(item.rewardCosmeticId)) {
      onNotify(`Você já desbloqueou ${item.name}!`);
      return;
    }

    onUpdateEconomy((eco) => {
      const next: QuimeEconomyState = {
        ...eco,
        arcadeTokens: eco.arcadeTokens - item.costTokens,
        unlockedArcadeItems: Array.from(new Set([...eco.unlockedArcadeItems, item.id])),
      };
      if (item.rewardExtraKey) {
        next.extraItems = {
          ...eco.extraItems,
          [item.rewardExtraKey]: (eco.extraItems[item.rewardExtraKey] ?? 0) + 1,
        };
      }
      if (item.rewardCosmeticId) {
        next.unlockedCosmetics = Array.from(new Set([...eco.unlockedCosmetics, item.rewardCosmeticId]));
      }
      if (item.rewardResource) {
        const k = item.rewardResource.key;
        next.resources = {
          ...eco.resources,
          [k]: eco.resources[k] + item.rewardResource.amount,
        };
      }
      return next;
    });
    onNotify(`Prêmio resgatado: ${item.name}!`);
  };

  return (
    <PixelModal
      open
      onClose={onClose}
      title="Balcão de Prêmios · Fliperama"
      tone="emerald"
      maxWidthClass="max-w-xl"
      headerRight={
        <PixelBadge tone="emerald">
          <Ticket className="w-3.5 h-3.5" />
          <span>{economy.arcadeTokens} Fichas</span>
        </PixelBadge>
      }
    >
      <div className="space-y-3 max-h-[72vh] overflow-y-auto quime-pixel-scroll pr-1">
        <p className="text-xs text-[#A8AFC9]">
          Troque <strong className="text-[#4FD17B]">Fichas Arcade</strong> ganhas em <em>Lúcia, A Cobra</em> por TMs raros de Pokémon, acessórios exclusivos, peças da Pizzaria e relíquias de Arkanyamon.
        </p>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
          {QUIME_ARCADE_PRIZE_ITEMS.map((item) => {
            const isOwnedCosmetic = Boolean(
              item.rewardCosmeticId && economy.unlockedCosmetics.includes(item.rewardCosmeticId)
            );
            const canAfford = economy.arcadeTokens >= item.costTokens;
            return (
              <PixelPanel
                key={item.id}
                elevated
                className="!p-3 flex flex-col justify-between gap-2.5"
              >
                <div className="space-y-1">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-bold text-[#F4ECD8]">{item.name}</span>
                    <Sparkles className="w-3.5 h-3.5 text-[#4FD17B] shrink-0" />
                  </div>
                  <p className="text-[11px] text-[#A8AFC9] leading-snug">{item.description}</p>
                </div>
                <PixelButton
                  disabled={isOwnedCosmetic || !canAfford}
                  tone={isOwnedCosmetic || canAfford ? 'emerald' : 'default'}
                  onClick={() => handleRedeem(item)}
                  className="w-full"
                >
                  {isOwnedCosmetic ? (
                    <span>Desbloqueado</span>
                  ) : (
                    <>
                      {!canAfford && <Lock className="w-3 h-3" />}
                      <Ticket className="w-3.5 h-3.5" />
                      <span>{item.costTokens} Fichas</span>
                    </>
                  )}
                </PixelButton>
              </PixelPanel>
            );
          })}
        </div>

        {/* Conversão rápida de Q$ para Fichas */}
        <PixelPanel elevated className="!p-3 flex items-center justify-between gap-3">
          <div className="text-xs text-[#A8AFC9]">
            Precisa de fichas extras? Converta <strong className="text-[#F7C648]">200 Q$</strong> em <strong className="text-[#4FD17B]">10 Fichas</strong>.
          </div>
          <PixelButton
            tone="gold"
            disabled={economy.coins < 200}
            onClick={() => {
              if (economy.coins < 200) return;
              onUpdateEconomy((eco) => ({
                ...eco,
                coins: eco.coins - 200,
                arcadeTokens: eco.arcadeTokens + 10,
              }));
              onNotify('Converteu 200 Q$ em 10 Fichas Arcade!');
            }}
            className="shrink-0"
          >
            <Coins className="w-3.5 h-3.5" />
            <span>200 Q$ → 10 Fichas</span>
          </PixelButton>
        </PixelPanel>
      </div>
    </PixelModal>
  );
}
