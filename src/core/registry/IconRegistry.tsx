import { useEffect, useRef, useState } from 'react';
import {
  Anchor,
  Book,
  BookMarked,
  BookOpen,
  Box,
  Calendar,
  Castle,
  Clock,
  Coffee,
  Compass,
  Crown,
  Eye,
  Feather,
  FileText,
  Film,
  Flag,
  Flame,
  Flower2,
  Folder,
  Gamepad2,
  Gem,
  GitFork,
  Globe,
  Heart,
  Highlighter,
  Home,
  Hourglass,
  Key,
  Landmark,
  Languages,
  Layers,
  LayoutGrid,
  Leaf,
  Lightbulb,
  Map as MapIcon,
  MapPin,
  MessageCircle,
  Moon,
  Mountain,
  Music,
  Network,
  Palette,
  PenTool,
  ScrollText,
  Settings,
  Shield,
  Sliders,
  Sparkles,
  Star,
  Sun,
  Swords,
  Table2,
  Trees,
  User,
  Users,
  Wand2,
  type LucideIcon,
} from 'lucide-react';

export interface IconEntry {
  id: string;
  label: string;
  icon: LucideIcon;
}

export const ICON_CATALOG: IconEntry[] = [
  { id: 'compass', label: 'Bússola', icon: Compass },
  { id: 'sparkles', label: 'Brilhos', icon: Sparkles },
  { id: 'layers', label: 'Camadas', icon: Layers },
  { id: 'star', label: 'Estrela', icon: Star },
  { id: 'moon', label: 'Lua', icon: Moon },
  { id: 'sun', label: 'Sol', icon: Sun },
  { id: 'heart', label: 'Coração', icon: Heart },
  { id: 'flower', label: 'Flor', icon: Flower2 },
  { id: 'leaf', label: 'Folha', icon: Leaf },
  { id: 'trees', label: 'Bosque', icon: Trees },
  { id: 'coffee', label: 'Café / Chá', icon: Coffee },
  { id: 'feather', label: 'Pena', icon: Feather },
  { id: 'book-open', label: 'Livro aberto', icon: BookOpen },
  { id: 'book-marked', label: 'Biblioteca', icon: BookMarked },
  { id: 'book', label: 'Livro', icon: Book },
  { id: 'highlighter', label: 'Destaques', icon: Highlighter },
  { id: 'lightbulb', label: 'Ideias', icon: Lightbulb },
  { id: 'languages', label: 'Idiomas', icon: Languages },
  { id: 'scroll', label: 'Pergaminho', icon: ScrollText },
  { id: 'file-text', label: 'Folha', icon: FileText },
  { id: 'folder', label: 'Pasta', icon: Folder },
  { id: 'layout-grid', label: 'Painel', icon: LayoutGrid },
  { id: 'home', label: 'Casa', icon: Home },
  { id: 'globe', label: 'Globo', icon: Globe },
  { id: 'map', label: 'Mapa', icon: MapIcon },
  { id: 'map-pin', label: 'Pino', icon: MapPin },
  { id: 'mountain', label: 'Montanha', icon: Mountain },
  { id: 'castle', label: 'Castelo', icon: Castle },
  { id: 'landmark', label: 'Monumento', icon: Landmark },
  { id: 'anchor', label: 'Âncora', icon: Anchor },
  { id: 'crown', label: 'Coroa', icon: Crown },
  { id: 'user', label: 'Pessoa', icon: User },
  { id: 'users', label: 'Grupo', icon: Users },
  { id: 'message-circle', label: 'Chat', icon: MessageCircle },
  { id: 'flag', label: 'Bandeira', icon: Flag },
  { id: 'shield', label: 'Escudo', icon: Shield },
  { id: 'swords', label: 'Espadas', icon: Swords },
  { id: 'gem', label: 'Gema', icon: Gem },
  { id: 'key', label: 'Chave', icon: Key },
  { id: 'flame', label: 'Chama', icon: Flame },
  { id: 'wand', label: 'Varinha', icon: Wand2 },
  { id: 'eye', label: 'Olho', icon: Eye },
  { id: 'music', label: 'Música', icon: Music },
  { id: 'film', label: 'Cinema', icon: Film },
  { id: 'gamepad-2', label: 'Jogos', icon: Gamepad2 },
  { id: 'clock', label: 'Relógio', icon: Clock },
  { id: 'hourglass', label: 'Ampulheta', icon: Hourglass },
  { id: 'calendar', label: 'Calendário', icon: Calendar },
  { id: 'table', label: 'Tabela', icon: Table2 },
  { id: 'git-fork', label: 'Árvore', icon: GitFork },
  { id: 'pen-tool', label: 'Quadro / Pena', icon: PenTool },
  { id: 'palette', label: 'Paleta', icon: Palette },
  { id: 'network', label: 'Rede / Grafo', icon: Network },
  { id: 'box', label: 'Caixa', icon: Box },
  { id: 'sliders', label: 'Ajustes', icon: Sliders },
  { id: 'settings', label: 'Engrenagem', icon: Settings },
];

const ICON_MAP = new Map<string, LucideIcon>(ICON_CATALOG.map((e) => [e.id, e.icon]));

export function getLucideIcon(id: string | undefined, fallback: LucideIcon = FileText): LucideIcon {
  if (!id) return fallback;
  return ICON_MAP.get(id) || fallback;
}

export function DynamicIcon({
  name,
  className = 'w-4 h-4',
  style,
}: {
  name?: string;
  className?: string;
  style?: React.CSSProperties;
}) {
  const Icon = getLucideIcon(name);
  return <Icon className={className} style={style} />;
}

interface IconPickerButtonProps {
  value: string;
  onChange: (nextIconId: string) => void;
  color?: string;
  label?: string;
}

export function IconPickerButton({ value, onChange, color, label }: IconPickerButtonProps) {
  const [open, setOpen] = useState(false);
  const [filter, setFilter] = useState('');
  const wrapRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    const onDown = (e: MouseEvent) => {
      if (wrapRef.current && !wrapRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpen(false);
    };
    window.addEventListener('mousedown', onDown);
    window.addEventListener('keydown', onKey);
    return () => {
      window.removeEventListener('mousedown', onDown);
      window.removeEventListener('keydown', onKey);
    };
  }, [open]);

  const filtered = filter.trim()
    ? ICON_CATALOG.filter((e) => e.label.toLowerCase().includes(filter.trim().toLowerCase()))
    : ICON_CATALOG;

  const currentMeta = ICON_CATALOG.find((e) => e.id === value);

  return (
    <div ref={wrapRef} className="relative inline-block">
      <button
        type="button"
        onClick={() => {
          setFilter('');
          setOpen((v) => !v);
        }}
        title={label ? `Escolher ícone de ${label}` : 'Escolher ícone'}
        aria-label={label ? `Escolher ícone de ${label}` : 'Escolher ícone'}
        aria-expanded={open}
        className="w-9 h-9 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface-elevated)] text-[var(--text-primary)] hover:border-[var(--accent-primary)] hover:bg-[var(--hover-tint)] flex items-center justify-center transition-colors shrink-0 cursor-pointer"
      >
        <DynamicIcon name={value} className="w-4 h-4" style={color ? { color } : undefined} />
      </button>

      {open && (
        <div className="odira-surface-card absolute left-0 mt-1.5 z-50 w-64 p-2.5 bg-[var(--bg-surface)] border border-[var(--border-subtle)] rounded-xl shadow-[var(--shadow-elevated)] space-y-2">
          <div className="flex items-center justify-between gap-2">
            <input
              type="text"
              autoFocus
              value={filter}
              onChange={(e) => setFilter(e.target.value)}
              placeholder={`Buscar ícone (${currentMeta?.label || ''})...`}
              className="w-full px-2.5 py-1 text-xs rounded-lg bg-[var(--bg-surface-elevated)] border border-[var(--border-subtle)] text-[var(--text-primary)] placeholder:text-[var(--text-secondary)] focus:outline-none focus:border-[var(--accent-primary)] transition-colors"
            />
          </div>
          <div className="odira-scroll grid grid-cols-6 gap-1 max-h-48 overflow-y-auto pr-0.5">
            {filtered.map((entry) => {
              const Icon = entry.icon;
              const selected = entry.id === value;
              return (
                <button
                  key={entry.id}
                  type="button"
                  title={entry.label}
                  aria-label={entry.label}
                  onClick={() => {
                    onChange(entry.id);
                    setOpen(false);
                  }}
                  className={`p-2 rounded-lg flex items-center justify-center transition-colors cursor-pointer ${
                    selected
                      ? 'bg-[var(--cg-accent-soft)] text-[var(--cg-accent-text)] ring-1 ring-[var(--accent-primary)]'
                      : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--hover-tint)]'
                  }`}
                >
                  <Icon className="w-4 h-4" />
                </button>
              );
            })}
            {filtered.length === 0 && (
              <div className="col-span-6 py-4 text-center text-[11px] text-[var(--text-secondary)]">
                Nenhum ícone encontrado.
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
