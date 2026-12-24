import {
  AudioLines,
  Disc3,
  Folder,
  Pause,
  Play,
  SlidersHorizontal,
  Volume2,
} from 'lucide-react';
import type { MusicAlbum, MusicSubTool, MusicWorkspaceData } from '../../core/types/vault';
import {
  MUSIC_STUDIO_SUBTABS_REGISTRY,
  type MusicStudioSubViewId,
} from '../../core/registry/moduleModesRegistry';
import { playUiSound } from '../../services/uiSoundService';
import { useCustomization } from '../../core/contexts/CustomizationProvider';
import { ModuleFormatConverterButton } from '../../shared/components/ModuleFormatConverter';
import { AccessibleTooltip } from '../../shared/ui';

interface MusicHomeViewProps {
  data: MusicWorkspaceData;
  activeVinylId: string | null;
  isPlaying: boolean;
  onSelectTool: (tool: MusicSubTool) => void;
  onOpenStudioSubView: (view: MusicStudioSubViewId) => void;
  onPlayAlbum: (album: MusicAlbum) => void;
}

export function MusicHomeView({
  data,
  activeVinylId,
  isPlaying,
  onSelectTool,
  onOpenStudioSubView,
  onPlayAlbum,
}: MusicHomeViewProps) {
  const customization = useCustomization();

  const jump = (tool: MusicSubTool) => {
    playUiSound('switch');
    onSelectTool(tool);
  };

  const musicCards = [
    {
      id: 'estudio',
      label: 'Estúdio',
      node: (
        <AccessibleTooltip
          content="Abrir Estúdio com DAW multipista, Piano-Roll e Sequenciador de bateria"
          side="bottom"
        >
          <button
            type="button"
            onClick={() => jump('estudio')}
            aria-label="Abrir Estúdio DAW, Piano-Roll e Sequenciador"
            className="odira-surface-card odira-card-interactive group w-full h-full rounded-2xl border border-[var(--cg-border)] bg-[var(--cg-surface)] hover:border-[#34D399]/60 overflow-hidden text-left transition-all cursor-pointer flex flex-col"
          >
            <div className="hidden sm:flex h-32 w-full bg-[var(--cg-surface-soft)] border-b border-[var(--cg-border)]/70 p-4 flex-col justify-center gap-2">
              <div className="flex items-end justify-between gap-1 h-14 px-1">
                {[32, 74, 52, 92, 64, 86, 40, 78, 58, 96, 46, 68, 82, 44].map((pct, idx) => (
                  <span
                    key={idx}
                    className="flex-1 rounded-full bg-[#34D399]/75 group-hover:bg-[#34D399] transition-transform duration-300 group-hover:scale-y-110 origin-bottom"
                    style={{
                      height: `${pct}%`,
                      transitionDelay: `${(idx % 5) * 28}ms`,
                    }}
                  />
                ))}
              </div>
              <div className="flex items-center gap-1.5">
                <span className="h-1.5 flex-1 rounded-full bg-[#34D399]/40 group-hover:bg-[#34D399]/65 transition-colors" />
                <span className="h-1.5 w-8 rounded-full bg-[#6EE7B7]/50" />
                <span className="h-1.5 w-12 rounded-full bg-[#10B981]/50" />
              </div>
            </div>
            <div className="p-3 sm:p-3.5 flex items-center gap-2 sm:gap-2.5">
              <span className="w-8 h-8 sm:w-9 sm:h-9 rounded-xl bg-[#34D399]/15 text-[#34D399] flex items-center justify-center shrink-0 transition-transform duration-200 group-hover:scale-105">
                <AudioLines className="w-4 h-4" />
              </span>
              <div className="min-w-0">
                <div className="text-xs sm:text-sm font-semibold text-[var(--cg-ink)] group-hover:text-[#34D399] transition-colors truncate">
                  Estúdio
                </div>
                <div className="hidden sm:block text-[11px] text-[var(--cg-ink-muted)] truncate">
                  DAW, Piano-Roll e Bateria
                </div>
              </div>
            </div>
          </button>
        </AccessibleTooltip>
      ),
    },
    {
      id: 'audio',
      label: 'Áudio & Equalização',
      node: (
        <AccessibleTooltip
          content="Abrir editor de áudio com waveform, cortes, fade, equalização 3 bandas e exportação WAV"
          side="bottom"
        >
          <button
            type="button"
            onClick={() => jump('audio')}
            aria-label="Abrir Áudio e Equalização"
            className="odira-surface-card odira-card-interactive group w-full h-full rounded-2xl border border-[var(--cg-border)] bg-[var(--cg-surface)] hover:border-[#34D399]/60 overflow-hidden text-left transition-all cursor-pointer flex flex-col"
          >
            <div className="hidden sm:flex h-32 w-full bg-[var(--cg-surface-soft)] border-b border-[var(--cg-border)]/70 p-4 items-center justify-center">
              <div className="flex items-end justify-center gap-1.5 h-16 w-full px-3">
                {[28, 62, 86, 44, 96, 70, 38, 84, 56, 92, 48, 72].map((pct, idx) => (
                  <span
                    key={idx}
                    className="flex-1 rounded-full bg-[#34D399]/65 group-hover:bg-[#34D399] transition-all"
                    style={{ height: `${pct}%` }}
                  />
                ))}
              </div>
            </div>
            <div className="p-3 sm:p-3.5 flex items-center gap-2 sm:gap-2.5">
              <span className="w-8 h-8 sm:w-9 sm:h-9 rounded-xl bg-[#34D399]/15 text-[#34D399] flex items-center justify-center shrink-0 transition-transform duration-200 group-hover:scale-105">
                <SlidersHorizontal className="w-4 h-4" />
              </span>
              <div className="min-w-0">
                <div className="text-xs sm:text-sm font-semibold text-[var(--cg-ink)] group-hover:text-[#34D399] transition-colors truncate">
                  Áudio &amp; Equalização
                </div>
                <div className="hidden sm:block text-[11px] text-[var(--cg-ink-muted)] truncate">
                  Cortes, EQ 3 bandas e WAV
                </div>
              </div>
            </div>
          </button>
        </AccessibleTooltip>
      ),
    },
    {
      id: 'albuns',
      label: 'Vitrola & Vinis',
      node: (
        <AccessibleTooltip
          content="Abrir coleção de vinis para tocar, organizar faixas e salvar áudios offline"
          side="bottom"
        >
          <button
            type="button"
            onClick={() => jump('albuns')}
            aria-label="Abrir Vitrola e Vinis"
            className="odira-surface-card odira-card-interactive group w-full h-full rounded-2xl border border-[var(--cg-border)] bg-[var(--cg-surface)] hover:border-[#34D399]/60 overflow-hidden text-left transition-all cursor-pointer flex flex-col"
          >
            <div className="hidden sm:flex h-32 w-full bg-[var(--cg-surface-soft)] border-b border-[var(--cg-border)]/70 p-3 items-center justify-center">
              <div className="relative flex items-center">
                <div className="w-20 h-20 rounded-xl border border-[var(--cg-border)] bg-[var(--cg-surface)] overflow-hidden shadow-md relative z-10 flex items-center justify-center transition-transform duration-300 group-hover:-translate-x-1">
                  {data.albums[0]?.coverUrl ? (
                    <img
                      src={data.albums[0].coverUrl}
                      alt={data.albums[0].title}
                      className="w-full h-full object-cover"
                    />
                  ) : (
                    <Disc3 className="w-8 h-8 text-[#34D399]/75" />
                  )}
                </div>
                <div
                  className={`-ml-8 w-20 h-20 rounded-full border border-zinc-700/70 flex items-center justify-center shadow-lg transition-transform duration-300 group-hover:translate-x-2.5 group-hover:rotate-12 ${
                    isPlaying ? 'odira-vinyl-spin' : ''
                  }`}
                  style={{
                    background:
                      'repeating-radial-gradient(circle at center, #111827 0px, #09090b 2px, #1f2937 4px)',
                  }}
                >
                  <span
                    className="w-6 h-6 rounded-full border border-zinc-900"
                    style={{ backgroundColor: data.albums[0]?.labelColor || '#34D399' }}
                  />
                </div>
              </div>
            </div>
            <div className="p-3 sm:p-3.5 flex items-center justify-between gap-2">
              <div className="flex items-center gap-2 sm:gap-2.5 min-w-0">
                <span className="w-8 h-8 sm:w-9 sm:h-9 rounded-xl bg-[#34D399]/15 text-[#34D399] flex items-center justify-center shrink-0 transition-transform duration-200 group-hover:scale-105">
                  <Disc3 className="w-4 h-4" />
                </span>
                <div className="min-w-0">
                  <div className="text-xs sm:text-sm font-semibold text-[var(--cg-ink)] group-hover:text-[#34D399] transition-colors truncate">
                    Vitrola &amp; Vinis
                  </div>
                  <div className="hidden sm:block text-[11px] text-[var(--cg-ink-muted)] truncate">
                    Discos e áudios offline
                  </div>
                </div>
              </div>
              <span className="text-xs font-mono tabular-nums text-[var(--cg-ink-muted)]">
                {data.albums.length}
              </span>
            </div>
          </button>
        </AccessibleTooltip>
      ),
    },
    {
      id: 'banco_sfx',
      label: 'Banco & Pastas SFX',
      node: (
        <AccessibleTooltip
          content="Explorar efeitos por pastas, gerar áudio procedural e acessar portais CC0"
          side="bottom"
        >
          <button
            type="button"
            onClick={() => jump('banco_sfx')}
            aria-label="Abrir Banco e Pastas de SFX"
            className="odira-surface-card odira-card-interactive group w-full h-full rounded-2xl border border-[var(--cg-border)] bg-[var(--cg-surface)] hover:border-[#34D399]/60 overflow-hidden text-left transition-all cursor-pointer flex flex-col"
          >
            <div className="hidden sm:flex h-32 w-full bg-[var(--cg-surface-soft)] border-b border-[var(--cg-border)]/70 p-4 items-center justify-center">
              <svg viewBox="0 0 180 86" className="w-40 h-20 text-[#34D399] transition-transform duration-300 group-hover:scale-105" fill="none" aria-hidden="true">
                <rect x="26" y="14" width="128" height="58" rx="10" fill="currentColor" opacity="0.1" stroke="currentColor" strokeWidth="1.3" />
                <path d="M26 28 H68 L78 18 H154" stroke="currentColor" strokeWidth="1.4" opacity="0.65" />
                <path d="M52 50 Q66 36 80 50 T108 50 T132 50" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" />
              </svg>
            </div>
            <div className="p-3 sm:p-3.5 flex items-center justify-between gap-2">
              <div className="flex items-center gap-2 sm:gap-2.5 min-w-0">
                <span className="w-8 h-8 sm:w-9 sm:h-9 rounded-xl bg-[#34D399]/15 text-[#34D399] flex items-center justify-center shrink-0 transition-transform duration-200 group-hover:scale-105">
                  <Folder className="w-4 h-4" />
                </span>
                <div className="min-w-0">
                  <div className="text-xs sm:text-sm font-semibold text-[var(--cg-ink)] group-hover:text-[#34D399] transition-colors truncate">
                    Banco &amp; Pastas SFX
                  </div>
                  <div className="hidden sm:block text-[11px] text-[var(--cg-ink-muted)] truncate">
                    Pastas organizadas e portais CC0
                  </div>
                </div>
              </div>
              <span className="text-xs font-mono tabular-nums text-[var(--cg-ink-muted)]">
                {data.sfxFolders.length}p
              </span>
            </div>
          </button>
        </AccessibleTooltip>
      ),
    },
  ];

  const orderedMusicCards = customization
    ? customization.orderItems('music_home_cards', musicCards, (c) => c.id)
    : musicCards;

  return (
    <div className="max-w-6xl mx-auto w-full px-1 py-1 sm:py-2 space-y-5 sm:space-y-7 odira-view-enter">
      {/* Header editorial transparente */}
      <header className="odira-plain-header flex flex-wrap items-end justify-between gap-3 sm:gap-4 bg-transparent">
        <div className="space-y-0.5 sm:space-y-1">
          <h1 className="font-editorial text-2xl sm:text-4xl md:text-5xl font-extrabold tracking-tight text-[var(--cg-ink)]">
            Estúdio <span className="text-[#34D399]">Musical</span>
          </h1>
          <p className="text-[11px] sm:text-sm text-[var(--cg-ink-muted)] font-mono tabular-nums">
            {data.albums.length} vinis · {data.tracks.length} faixas · {data.sfxItems.length} efeitos
          </p>
        </div>

        <div className="flex items-center gap-1.5 sm:gap-2 flex-wrap">
          <ModuleFormatConverterButton domain="audio" accentHex="#34D399" />
          {MUSIC_STUDIO_SUBTABS_REGISTRY.map((sub) => {
            const Icon = sub.icon;
            return (
              <AccessibleTooltip key={sub.id} content={sub.tip} side="bottom">
                <button
                  type="button"
                  onClick={() => {
                    playUiSound('switch');
                    onOpenStudioSubView(sub.id);
                  }}
                  aria-label={sub.tip}
                  className="inline-flex items-center gap-1.5 px-2.5 sm:px-3 py-1.5 sm:py-2 rounded-xl border border-[var(--cg-border)] bg-[var(--cg-surface)] hover:border-[#34D399]/60 text-xs font-semibold text-[var(--cg-ink)] transition-colors cursor-pointer"
                >
                  <Icon className="w-3.5 h-3.5 text-[#34D399]" />
                  <span>{sub.shortLabel || sub.label}</span>
                </button>
              </AccessibleTooltip>
            );
          })}
        </div>
      </header>

      {/* 4 cards visuais principais */}
      <section className="grid grid-cols-2 lg:grid-cols-4 gap-2.5 sm:gap-3.5">
        {orderedMusicCards.map((card) => (
          <div key={card.id} className="h-full">
            {card.node}
          </div>
        ))}
      </section>

      {/* Vitrine visual de Vinis */}
      {data.albums.length > 0 && (
        <section className="space-y-3">
          <div className="flex items-center justify-between">
            <h2 className="text-xs font-semibold uppercase tracking-wider text-[var(--cg-ink-muted)] flex items-center gap-1.5">
              <Volume2 className="w-3.5 h-3.5 text-[#34D399]" />
              <span>Sua estante de vinis</span>
            </h2>
            <AccessibleTooltip content="Ir para a aba Vitrola & Vinis" side="left">
              <button
                type="button"
                onClick={() => jump('albuns')}
                aria-label="Abrir Vitrola & Vinis"
                className="text-xs text-[#34D399] hover:underline cursor-pointer"
              >
                Abrir Vitrola
              </button>
            </AccessibleTooltip>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
            {data.albums.slice(0, 4).map((album) => {
              const playingThis = isPlaying && activeVinylId === album.id;
              return (
                <div
                  key={album.id}
                  className="odira-surface-card group rounded-2xl border border-[var(--cg-border)] bg-[var(--cg-surface)] hover:border-[#34D399]/55 p-3 flex items-center gap-3 transition"
                >
                  <AccessibleTooltip
                    content={playingThis ? `Pausar reprodução de ${album.title}` : `Tocar ${album.title} na Vitrola`}
                    side="top"
                  >
                    <button
                      type="button"
                      onClick={() => onPlayAlbum(album)}
                      aria-label={playingThis ? `Pausar ${album.title}` : `Tocar ${album.title}`}
                      className="relative w-14 h-14 rounded-full shrink-0 flex items-center justify-center border border-zinc-700/70 shadow-md cursor-pointer"
                      style={{
                        background: `repeating-radial-gradient(circle at center, ${
                          album.vinylColor || '#111827'
                        } 0px, #09090b 2px, #1f2937 4px)`,
                      }}
                    >
                      <span
                        className={`w-7 h-7 rounded-full flex items-center justify-center text-zinc-950 overflow-hidden ${
                          playingThis ? 'odira-vinyl-spin' : ''
                        }`}
                        style={{ backgroundColor: album.labelColor || '#34D399' }}
                      >
                        {playingThis ? (
                          <Pause className="w-3.5 h-3.5" />
                        ) : (
                          <Play className="w-3.5 h-3.5 ml-0.5" />
                        )}
                      </span>
                    </button>
                  </AccessibleTooltip>
                  <AccessibleTooltip content={`Abrir disco ${album.title} na Vitrola`} side="top">
                    <button
                      type="button"
                      onClick={() => jump('albuns')}
                      aria-label={`Abrir disco ${album.title} na Vitrola`}
                      className="min-w-0 flex-1 text-left cursor-pointer"
                    >
                      <div className="text-sm font-semibold text-[var(--cg-ink)] truncate">
                        {album.title}
                      </div>
                      <div className="text-xs text-[var(--cg-ink-muted)] truncate">
                        {album.artist || 'Sem artista'} · {album.trackIds.length} faixas
                      </div>
                    </button>
                  </AccessibleTooltip>
                </div>
              );
            })}
          </div>
        </section>
      )}
    </div>
  );
}
