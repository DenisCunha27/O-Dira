import { Coins, Pizza, Sparkles, X } from 'lucide-react';
import type { QuimeEconomyState } from '../../../core/types/vault';
import { PixelBadge, PixelButton, PixelModal, PixelPanel } from './QuimePixelUi';

interface QuimePizzeriaShopModalProps {
  economy: QuimeEconomyState;
  onUpdateEconomy: (updater: (eco: QuimeEconomyState) => QuimeEconomyState) => void;
  onNotify: (msg: string) => void;
  onClose: () => void;
}

const SNACK_PACKS = [
  {
    id: 'slice',
    name: 'Fatia PHP Calabresa',
    desc: '1x Pizza/Lanche para curar HP, PP e status de um Pokémon.',
    qty: 1,
    priceQ: 140,
  },
  {
    id: 'combo',
    name: 'Combo Família Quimê',
    desc: '3x Pizzas/Lanches com desconto especial do turno.',
    qty: 3,
    priceQ: 360,
  },
  {
    id: 'party_box',
    name: 'Caixa Festa da Banda',
    desc: '6x Pizzas/Lanches para expedições longas no Cânion Rubi.',
    qty: 6,
    priceQ: 650,
  },
] as const;

export function QuimePizzeriaShopModal({
  economy,
  onUpdateEconomy,
  onNotify,
  onClose,
}: QuimePizzeriaShopModalProps) {
  const handleBuySnack = (qty: number, priceQ: number, name: string) => {
    if (economy.coins < priceQ) {
      onNotify(`Q$ insuficientes! Precisa de ${priceQ} Q$.`);
      return;
    }
    onUpdateEconomy((eco) => ({
      ...eco,
      coins: eco.coins - priceQ,
      resources: {
        ...eco.resources,
        pizzaSnacks: eco.resources.pizzaSnacks + qty,
      },
    }));
    onNotify(`Comprou ${name}! (+${qty} Lanche${qty > 1 ? 's' : ''} na mochila)`);
  };

  return (
    <PixelModal
      open
      onClose={onClose}
      title="Cantina · Pizzaria PHP Extreme"
      tone="amber"
      maxWidthClass="max-w-lg"
      headerRight={
        <PixelBadge tone="gold">
          <Coins className="w-3.5 h-3.5" />
          <span>{economy.coins} Q$</span>
        </PixelBadge>
      }
    >
      <div className="space-y-3">
        <div className="text-xs text-[#A8AFC9] flex items-center justify-between gap-2">
          <span>Lanches curam HP, PP e status dos seus Pokémon no menu Equipe.</span>
          <span className="tabular-nums text-[#F4ECD8] font-bold shrink-0">
            Mochila: {economy.resources.pizzaSnacks}
          </span>
        </div>

        <div className="space-y-2">
          {SNACK_PACKS.map((pack) => (
            <PixelPanel
              key={pack.id}
              elevated
              className="!p-3 flex items-center justify-between gap-3"
            >
              <div>
                <div className="text-xs font-bold text-[#F4ECD8] flex items-center gap-1.5">
                  <Sparkles className="w-3.5 h-3.5 text-[#F7C648]" />
                  {pack.name}
                </div>
                <div className="text-[11px] text-[#A8AFC9]">{pack.desc}</div>
              </div>
              <PixelButton
                tone="amber"
                onClick={() => handleBuySnack(pack.qty, pack.priceQ, pack.name)}
                aria-label={`Comprar ${pack.name} por ${pack.priceQ} Q$`}
                className="shrink-0"
              >
                {pack.priceQ} Q$
              </PixelButton>
            </PixelPanel>
          ))}
        </div>
      </div>
    </PixelModal>
  );
}
