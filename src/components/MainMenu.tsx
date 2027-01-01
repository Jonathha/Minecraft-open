import React, { useEffect, useState } from 'react';
import {
  ArrowLeft,
  Bot,
  ChevronRight,
  Compass,
  Gamepad2,
  Globe,
  RotateCcw,
  Shield,
  SlidersHorizontal,
  Swords,
  Trophy,
  User,
  Volume2,
  VolumeX,
} from 'lucide-react';
import { GameEngine } from '../game/gameEngine';
import type { RenderQuality } from '../game/graphics/textures';
import { sounds } from '../game/audio/soundManager';
import { MailboxButton } from './MailboxButton';
import { getRankProgress, PlayerRankProfile } from '../types/ranking';
import { loadSoloRecords } from '../types/solo';
import { RankEmblem, RankStarTrack } from './RankEmblem';

interface MainMenuProps {
  engine: GameEngine | null;
  onEnter: () => void;
  onPlay1v1: (playerName: string) => void;
  onPlayBot: () => void;
  onPlaySolo?: () => void;
  onOpenWorld?: () => void;
  mailboxUnreadCount?: number;
  mailboxAnalyzingCount?: number;
  onOpenMailbox?: () => void;
  rankProfile?: PlayerRankProfile;
  selfRankPosition?: number | null;
  onOpenRanking?: (tab?: 'ranks' | 'leaderboard') => void;
}

type MenuView = 'home' | 'options' | 'controls';

const MENU_HERO_SRC = '/src/assets/images/bedwars_menu_hero_1798757550734.jpg';

const BedEmblem: React.FC = () => (
  <svg
    viewBox="0 0 36 36"
    className="w-10 h-10 shrink-0 drop-shadow-[0_4px_12px_rgba(7,18,34,0.55)]"
    aria-hidden="true"
  >
    <rect x="3" y="19" width="30" height="9" rx="1" fill="#78350f" />
    <rect x="4" y="14" width="9" height="7" rx="1" fill="#f8fafc" />
    <rect x="13" y="14" width="19" height="7" rx="1" fill="#dc2626" />
    <rect x="13" y="14" width="19" height="2.5" fill="#f87171" />
    <rect x="4" y="28" width="4" height="4" fill="#451a03" />
    <rect x="28" y="28" width="4" height="4" fill="#451a03" />
    <path d="M24 3L31 3L31 10L21 20L16 15Z" fill="#38bdf8" stroke="#0c2038" strokeWidth="1.4" />
    <path d="M14 17L19 22" stroke="#f59e0b" strokeWidth="2.4" strokeLinecap="square" />
  </svg>
);

const KeyCap: React.FC<{ children: React.ReactNode }> = ({ children }) => (
  <kbd className="inline-flex items-center justify-center min-w-[28px] px-2 py-0.5 rounded bg-white/12 border border-white/22 text-white font-mono text-[11px] font-semibold shadow-[inset_0_-2px_0_rgba(0,0,0,0.28)] whitespace-nowrap">
    {children}
  </kbd>
);

export const MainMenu: React.FC<MainMenuProps> = ({
  engine,
  onEnter,
  onPlay1v1,
  onPlayBot,
  onPlaySolo,
  onOpenWorld,
  mailboxUnreadCount = 0,
  mailboxAnalyzingCount = 0,
  onOpenMailbox,
  rankProfile,
  selfRankPosition,
  onOpenRanking,
}) => {
  const [view, setView] = useState<MenuView>('home');
  const [soloRecords] = useState(() => loadSoloRecords());
  const [heroLoaded, setHeroLoaded] = useState<boolean>(true);
  const [parallax, setParallax] = useState<{ x: number; y: number }>({ x: 0, y: 0 });
  const [playerName, setPlayerName] = useState<string>(() => {
    try {
      return localStorage.getItem('bw_player_name') || 'Jogador';
    } catch {
      return 'Jogador';
    }
  });

  const [fov, setFov] = useState<number>(() => {
    try {
      const v = Number(localStorage.getItem('bw_fov'));
      return Number.isFinite(v) && v >= 60 && v <= 110 ? v : 75;
    } catch {
      return 75;
    }
  });

  const [sensitivity, setSensitivity] = useState<number>(() => {
    try {
      const v = Number(localStorage.getItem('bw_sensitivity'));
      return Number.isFinite(v) && v >= 0.3 && v <= 3.0 ? v : 1.0;
    } catch {
      return 1.0;
    }
  });

  const [quality, setQuality] = useState<RenderQuality>(() => {
    try {
      const saved = localStorage.getItem('bw_quality');
      return saved === 'balanced' || saved === 'medium' || saved === 'high' ? saved : 'high';
    } catch {
      return 'high';
    }
  });

  const [soundEnabled, setSoundEnabled] = useState<boolean>(() => sounds.isEnabled());

  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && view !== 'home') {
        sounds.playClick();
        setView('home');
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [view]);

  useEffect(() => {
    const reducedMotion = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
    if (reducedMotion) return;
    let rafId = 0;
    let pendingX = 0;
    let pendingY = 0;
    const handlePointerMove = (e: PointerEvent) => {
      if (window.innerWidth === 0 || window.innerHeight === 0) return;
      pendingX = (e.clientX / window.innerWidth) * 2 - 1;
      pendingY = (e.clientY / window.innerHeight) * 2 - 1;
      if (rafId) return;
      rafId = window.requestAnimationFrame(() => {
        rafId = 0;
        setParallax({ x: pendingX, y: pendingY });
      });
    };
    window.addEventListener('pointermove', handlePointerMove, { passive: true });
    return () => {
      window.removeEventListener('pointermove', handlePointerMove);
      if (rafId) window.cancelAnimationFrame(rafId);
    };
  }, []);

  const resolvedName = playerName.trim() || 'Jogador';

  const handleNameChange = (val: string) => {
    const next = val.slice(0, 20);
    setPlayerName(next);
    try {
      localStorage.setItem('bw_player_name', next.trim() || 'Jogador');
    } catch {}
  };

  const handleFovChange = (nextFov: number) => {
    setFov(nextFov);
    engine?.setFov(nextFov);
  };

  const handleSensChange = (nextSens: number) => {
    setSensitivity(nextSens);
    engine?.setSensitivity(nextSens);
  };

  const handleQualityChange = (nextQuality: RenderQuality) => {
    sounds.playClick();
    setQuality(nextQuality);
    engine?.setQuality(nextQuality);
  };

  const handleToggleSound = () => {
    const next = sounds.toggleMute();
    setSoundEnabled(next);
    try {
      localStorage.setItem('bw_sound', next ? 'on' : 'off');
    } catch {}
    if (next) sounds.playClick();
  };

  const handleResetDefaults = () => {
    setFov(75);
    setSensitivity(1.0);
    setQuality('high');
    engine?.setFov(75);
    engine?.setSensitivity(1.0);
    engine?.setQuality('high');
    if (!sounds.isEnabled()) {
      sounds.toggleMute();
      setSoundEnabled(true);
    }
    try {
      localStorage.setItem('bw_sound', 'on');
    } catch {}
    sounds.playClick();
  };

  const switchView = (next: MenuView) => {
    sounds.playClick();
    setView(next);
  };

  const bgShiftX = (-parallax.x * 12).toFixed(2);
  const bgShiftY = (-parallax.y * 8).toFixed(2);

  return (
    <div className="absolute inset-0 z-10 select-none font-sans overflow-y-auto overflow-x-hidden bg-gradient-to-br from-[#205ea8] via-[#4f8fd4] to-[#f2c28b]">
      {/* Lightweight sunlit BedWars key art backdrop with subtle GPU parallax */}
      <div className="fixed inset-0 pointer-events-none overflow-hidden" aria-hidden="true">
        {heroLoaded && (
          <img
            src={MENU_HERO_SRC}
            alt="Ilhas flutuantes do BedWars ao pôr do sol com castelo vermelho, torre azul e santuário de esmeralda"
            referrerPolicy="no-referrer"
            decoding="async"
            onError={() => setHeroLoaded(false)}
            className="w-full h-full object-cover object-[72%_center] md:object-center will-change-transform transition-transform duration-300 ease-out"
            style={{
              transform: `translate3d(${bgShiftX}px, ${bgShiftY}px, 0) scale(1.05)`,
            }}
          />
        )}

        {/* Measured directional scrim: crisp legibility on left, vivid sky islands on right */}
        <div className="absolute inset-0 bg-gradient-to-b from-[#0b1f3b]/72 via-[#0d2442]/56 to-[#0b1e36]/78 md:bg-[linear-gradient(95deg,rgba(9,26,48,0.86)_0%,rgba(12,33,60,0.62)_32%,rgba(12,33,60,0.18)_58%,rgba(12,33,60,0.04)_100%)]" />
        {/* Soft lower horizon warmth anchoring the bottom bar */}
        <div className="absolute inset-x-0 bottom-0 h-28 bg-gradient-to-t from-[#091a30]/55 to-transparent" />
      </div>

      <div className="relative min-h-full w-full flex flex-col justify-between px-5 py-6 pb-20 sm:px-10 sm:py-9 md:px-14 lg:px-20 md:py-11">
        {/* Quiet top spacing */}
        <div className="h-1" />

        {/* Left Open Command Column */}
        <div className="w-full max-w-[392px] mx-auto md:mx-0 animate-menu-reveal">
          {/* Brand Title Block */}
          <div className="mb-7">
            <div className="flex items-center gap-3.5 mb-2">
              <BedEmblem />
              <h1
                className="font-display font-extrabold tracking-tight text-white leading-none drop-shadow-[0_4px_18px_rgba(6,19,36,0.6)]"
                style={{ fontSize: 'clamp(2.9rem, 5.2vw, 4.2rem)', textWrap: 'balance' }}
              >
                BEDWARS <span className="text-amber-300">1v1</span>
              </h1>
            </div>
            <p className="text-[15px] text-sky-50/90 leading-relaxed max-w-[34ch] drop-shadow-[0_2px_8px_rgba(6,19,36,0.55)]">
              Ilhas flutuantes, defesa de cama e duelos rápidos direto no navegador.
            </p>
          </div>

          {view === 'home' && (
            <div className="space-y-3 animate-panel-in">
              {/* Nickname Input */}
              <div className="relative flex items-center bg-[#0c203a]/62 backdrop-blur-md border border-white/18 focus-within:border-amber-300/80 rounded-lg transition-colors duration-150 shadow-[0_8px_24px_rgba(6,18,34,0.22)]">
                <User className="w-4 h-4 text-sky-200/75 ml-3.5 shrink-0 pointer-events-none" />
                <label htmlFor="input-player-name" className="sr-only">
                  Apelido na partida
                </label>
                <input
                  id="input-player-name"
                  type="text"
                  value={playerName}
                  onChange={(e) => handleNameChange(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') {
                      sounds.playClick();
                      onPlay1v1(resolvedName);
                    }
                  }}
                  placeholder="Seu apelido"
                  maxLength={20}
                  className="w-full min-h-[46px] px-3 bg-transparent text-sm font-semibold text-white placeholder:text-sky-100/45 focus:outline-none"
                />
                <span className="pr-3.5 text-[11px] font-medium text-sky-100/65 whitespace-nowrap shrink-0">
                  Apelido
                </span>
              </div>

              {/* Single Dominant Primary CTA */}
              <button
                id="btn-play-1v1"
                onClick={() => {
                  sounds.playClick();
                  onPlay1v1(resolvedName);
                }}
                className="group w-full min-h-[58px] px-5 py-3 rounded-lg bg-emerald-400 hover:bg-emerald-300 text-[#05231b] border-t border-emerald-100/80 border-b-4 border-b-emerald-700 active:border-b-0 active:translate-y-[3px] shadow-[0_14px_34px_rgba(5,35,27,0.38)] transition-all duration-150 cursor-pointer flex items-center justify-between gap-3 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white"
              >
                <span className="flex items-center gap-3 min-w-0">
                  <Swords className="w-5 h-5 shrink-0 text-[#05231b] transition-transform duration-150 group-hover:scale-110" />
                  <span className="flex flex-col items-start text-left min-w-0">
                    <span className="text-[17px] font-extrabold tracking-tight leading-tight whitespace-nowrap">
                      Jogar 1v1
                    </span>
                    <span className="text-xs text-[#05231b]/80 font-semibold truncate max-w-full">
                      Duelo online ou Bot automático
                    </span>
                  </span>
                </span>
                <ChevronRight className="w-5 h-5 shrink-0 text-[#05231b] transition-transform duration-150 group-hover:translate-x-0.5" />
              </button>

              {/* Solo Wave Survival CTA */}
              {onPlaySolo && (
                <button
                  id="btn-play-solo"
                  onClick={() => {
                    sounds.playClick();
                    onPlaySolo();
                  }}
                  className="group w-full min-h-[52px] px-4 py-2.5 rounded-lg bg-[#0d213d]/72 hover:bg-[#143058]/86 backdrop-blur-md text-white border border-amber-300/32 hover:border-amber-300/60 border-b-[3px] border-b-[#071324]/90 active:border-b active:translate-y-[2px] shadow-[0_10px_26px_rgba(6,18,34,0.28)] transition-all duration-150 cursor-pointer flex items-center justify-between gap-3 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-300"
                >
                  <span className="flex items-center gap-3 min-w-0">
                    <Shield className="w-5 h-5 shrink-0 text-amber-300 transition-transform duration-150 group-hover:scale-110" />
                    <span className="flex flex-col items-start text-left min-w-0">
                      <span className="text-[15px] font-bold tracking-tight leading-tight whitespace-nowrap text-white">
                        Sobrevivência Solo
                      </span>
                      <span className="text-[11px] text-sky-100/72 truncate max-w-full">
                        Defenda sua cama contra ondas e chefes
                      </span>
                    </span>
                  </span>
                  {soloRecords.bestWave > 0 ? (
                    <span className="text-xs font-semibold text-amber-200 tabular-nums whitespace-nowrap shrink-0">
                      Onda {soloRecords.bestWave}
                    </span>
                  ) : (
                    <ChevronRight className="w-4 h-4 shrink-0 text-amber-200/80 transition-transform duration-150 group-hover:translate-x-0.5" />
                  )}
                </button>
              )}

              {/* Open World Minecraft Mode CTA */}
              {onOpenWorld && (
                <button
                  id="btn-open-world"
                  onClick={() => {
                    sounds.playClick();
                    onOpenWorld();
                  }}
                  className="group w-full min-h-[52px] px-4 py-2.5 rounded-lg bg-[#0d213d]/72 hover:bg-[#143058]/86 backdrop-blur-md text-white border border-sky-300/32 hover:border-sky-300/60 border-b-[3px] border-b-[#071324]/90 active:border-b active:translate-y-[2px] shadow-[0_10px_26px_rgba(6,18,34,0.28)] transition-all duration-150 cursor-pointer flex items-center justify-between gap-3 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-300"
                >
                  <span className="flex items-center gap-3 min-w-0">
                    <Globe className="w-5 h-5 shrink-0 text-sky-300 transition-transform duration-150 group-hover:scale-110" />
                    <span className="flex flex-col items-start text-left min-w-0">
                      <span className="text-[15px] font-bold tracking-tight leading-tight whitespace-nowrap text-white">
                        Mundo Aberto
                      </span>
                      <span className="text-[11px] text-sky-100/72 truncate max-w-full">
                        Explore, minere e construa com seeds
                      </span>
                    </span>
                  </span>
                  <ChevronRight className="w-4 h-4 shrink-0 text-sky-200/80 transition-transform duration-150 group-hover:translate-x-0.5" />
                </button>
              )}

              {/* Secondary Mode Row */}
              <div className="grid grid-cols-2 gap-2.5">
                <button
                  id="btn-play-bot"
                  onClick={() => {
                    sounds.playClick();
                    onPlayBot();
                  }}
                  className="min-h-[46px] px-3.5 py-2.5 rounded-lg bg-[#0d213d]/66 hover:bg-[#132d52]/80 backdrop-blur-md text-white border border-white/18 border-b-[3px] border-b-[#071324]/90 active:border-b active:translate-y-[2px] transition-all duration-150 cursor-pointer flex items-center justify-center gap-2 text-sm font-semibold whitespace-nowrap focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-300"
                >
                  <Bot className="w-4 h-4 text-amber-300 shrink-0" />
                  <span>Treino vs Bot</span>
                </button>

                <button
                  id="btn-enter-lobby"
                  onClick={() => {
                    sounds.playClick();
                    onEnter();
                  }}
                  className="min-h-[46px] px-3.5 py-2.5 rounded-lg bg-[#0d213d]/66 hover:bg-[#132d52]/80 backdrop-blur-md text-white border border-white/18 border-b-[3px] border-b-[#071324]/90 active:border-b active:translate-y-[2px] transition-all duration-150 cursor-pointer flex items-center justify-center gap-2 text-sm font-semibold whitespace-nowrap focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-300"
                >
                  <Compass className="w-4 h-4 text-sky-300 shrink-0" />
                  <span>Explorar Lobby</span>
                </button>
              </div>

              {/* Compact Rank Preview Row */}
              {onOpenRanking && (() => {
                const progress = getRankProgress(rankProfile?.totalStars ?? 0);
                return (
                  <button
                    id="btn-open-ranking-card"
                    type="button"
                    onClick={() => {
                      sounds.playClick();
                      onOpenRanking('ranks');
                    }}
                    className="w-full text-left rounded-lg bg-[#0b1d35]/58 hover:bg-[#122b4d]/76 backdrop-blur-md border border-white/16 hover:border-amber-300/50 px-3.5 py-2.5 transition-all duration-150 cursor-pointer flex items-center justify-between gap-3 group focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-300"
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <RankEmblem tierId={progress.tier.id} size="md" animated />
                      <div className="min-w-0">
                        <div className="flex items-center gap-2 min-w-0 text-sm">
                          <span className={`font-display text-base sm:text-lg font-extrabold tracking-tight leading-none ${progress.tier.badgeTextColor}`}>
                            {progress.tier.name}
                          </span>
                          <span className="text-white/35" aria-hidden="true">·</span>
                          <span className="text-xs text-sky-100/80 tabular-nums whitespace-nowrap">
                            {progress.totalStars} ★{selfRankPosition ? ` · #${selfRankPosition}` : ''}
                          </span>
                        </div>
                        <div className="mt-1">
                          <RankStarTrack
                            starsInTier={progress.starsInTier}
                            starsNeededInTier={progress.starsNeededInTier}
                            accentColor={progress.tier.primaryColor}
                            compact
                          />
                        </div>
                      </div>
                    </div>

                    <div className="flex items-center gap-1 text-xs font-semibold text-amber-200 whitespace-nowrap shrink-0">
                      <span>Patentes</span>
                      <ChevronRight className="w-4 h-4 transition-transform duration-150 group-hover:translate-x-0.5" />
                    </div>
                  </button>
                );
              })()}

              {/* Clean Unboxed Utility Links */}
              <div className="pt-1 flex items-center flex-wrap gap-x-5 gap-y-1">
                {onOpenRanking && (
                  <button
                    id="btn-top-players"
                    onClick={() => {
                      sounds.playClick();
                      onOpenRanking('leaderboard');
                    }}
                    className="min-h-[40px] inline-flex items-center gap-2 text-[13px] font-semibold text-amber-200 hover:text-white transition-colors duration-150 cursor-pointer whitespace-nowrap focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-300 rounded px-1"
                  >
                    <Trophy className="w-4 h-4 text-amber-300" />
                    <span className="hover:underline underline-offset-4">Top Estrelas</span>
                  </button>
                )}

                <button
                  id="btn-options"
                  onClick={() => switchView('options')}
                  className="min-h-[40px] inline-flex items-center gap-2 text-[13px] font-semibold text-sky-100/90 hover:text-white transition-colors duration-150 cursor-pointer whitespace-nowrap focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-300 rounded px-1"
                >
                  <SlidersHorizontal className="w-4 h-4 text-sky-200/80" />
                  <span className="hover:underline underline-offset-4">Opções</span>
                </button>

                <button
                  id="btn-controls"
                  onClick={() => switchView('controls')}
                  className="min-h-[40px] inline-flex items-center gap-2 text-[13px] font-semibold text-sky-100/90 hover:text-white transition-colors duration-150 cursor-pointer whitespace-nowrap focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-300 rounded px-1"
                >
                  <Gamepad2 className="w-4 h-4 text-sky-200/80" />
                  <span className="hover:underline underline-offset-4">Controles</span>
                </button>
              </div>
            </div>
          )}

          {view === 'options' && (
            <div className="rounded-xl bg-[#0b1c33]/84 backdrop-blur-xl border border-white/18 shadow-[0_24px_60px_rgba(6,18,34,0.48)] p-5 space-y-4 animate-panel-in">
              <div className="flex items-center justify-between pb-2.5 border-b border-white/12">
                <button
                  id="btn-options-back"
                  onClick={() => switchView('home')}
                  className="inline-flex items-center gap-1.5 text-xs font-semibold text-sky-100/85 hover:text-white transition-colors cursor-pointer min-h-[36px] px-2 -ml-2 rounded hover:bg-white/8"
                >
                  <ArrowLeft className="w-4 h-4" />
                  <span>Voltar</span>
                </button>
                <h2 className="text-sm font-bold text-white">Opções de Jogo</h2>
                <button
                  id="btn-options-reset"
                  onClick={handleResetDefaults}
                  title="Restaurar padrões"
                  className="inline-flex items-center gap-1 text-xs font-medium text-sky-100/70 hover:text-white transition-colors cursor-pointer min-h-[36px] px-2 -mr-2 rounded hover:bg-white/8"
                >
                  <RotateCcw className="w-3.5 h-3.5" />
                  <span>Padrão</span>
                </button>
              </div>

              <div className="flex items-center justify-between gap-3">
                <div className="min-w-0">
                  <div className="text-sm font-medium text-white">Áudio e Efeitos</div>
                  <div className="text-xs text-sky-100/65">Sons de clique, blocos e combate</div>
                </div>
                <button
                  id="btn-toggle-sound"
                  onClick={handleToggleSound}
                  className={`min-h-[40px] px-3.5 rounded-lg border text-xs font-semibold transition-all duration-150 cursor-pointer inline-flex items-center gap-2 whitespace-nowrap shrink-0 ${
                    soundEnabled
                      ? 'bg-emerald-400/18 border-emerald-300/50 text-emerald-200 hover:bg-emerald-400/26'
                      : 'bg-white/6 border-white/15 text-sky-100/65 hover:text-white'
                  }`}
                >
                  {soundEnabled ? <Volume2 className="w-4 h-4" /> : <VolumeX className="w-4 h-4" />}
                  <span>{soundEnabled ? 'Ativado' : 'Silenciado'}</span>
                </button>
              </div>

              <div>
                <div className="flex items-center justify-between text-sm mb-1.5">
                  <label htmlFor="slider-fov" className="font-medium text-white">
                    Campo de Visão (FOV)
                  </label>
                  <span className="font-mono tabular-nums text-xs font-semibold text-amber-300">
                    {fov}°
                  </span>
                </div>
                <input
                  id="slider-fov"
                  type="range"
                  min={65}
                  max={105}
                  step={1}
                  value={fov}
                  onChange={(e) => handleFovChange(Number(e.target.value))}
                  className="w-full bw-slider"
                />
              </div>

              <div>
                <div className="flex items-center justify-between text-sm mb-1.5">
                  <label htmlFor="slider-sensitivity" className="font-medium text-white">
                    Sensibilidade do Mouse
                  </label>
                  <span className="font-mono tabular-nums text-xs font-semibold text-amber-300">
                    {sensitivity.toFixed(1)}x
                  </span>
                </div>
                <input
                  id="slider-sensitivity"
                  type="range"
                  min={0.5}
                  max={2.5}
                  step={0.1}
                  value={sensitivity}
                  onChange={(e) => handleSensChange(Number(e.target.value))}
                  className="w-full bw-slider"
                />
              </div>

              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 sm:gap-3 pt-1">
                <div>
                  <div className="text-sm font-medium text-white">Qualidade Gráfica</div>
                  <div className="text-xs text-sky-100/65">Normal (leve), Médio (nítido) ou Full (sombras e realismo)</div>
                </div>
                <div className="flex items-center gap-1 p-1 bg-[#071424]/80 rounded-lg border border-white/12 shrink-0 self-start sm:self-auto">
                  <button
                    id="btn-quality-balanced"
                    onClick={() => handleQualityChange('balanced')}
                    className={`px-2.5 py-1.5 text-xs font-semibold rounded-md transition-colors cursor-pointer whitespace-nowrap ${
                      quality === 'balanced'
                        ? 'bg-white/20 text-white shadow-sm'
                        : 'text-sky-100/65 hover:text-white'
                    }`}
                  >
                    Normal
                  </button>
                  <button
                    id="btn-quality-medium"
                    onClick={() => handleQualityChange('medium')}
                    className={`px-2.5 py-1.5 text-xs font-semibold rounded-md transition-colors cursor-pointer whitespace-nowrap ${
                      quality === 'medium'
                        ? 'bg-sky-400 text-[#07192e] shadow-sm'
                        : 'text-sky-100/65 hover:text-white'
                    }`}
                  >
                    Médio
                  </button>
                  <button
                    id="btn-quality-high"
                    onClick={() => handleQualityChange('high')}
                    className={`px-2.5 py-1.5 text-xs font-semibold rounded-md transition-colors cursor-pointer whitespace-nowrap ${
                      quality === 'high'
                        ? 'bg-emerald-400 text-[#05231b] shadow-sm'
                        : 'text-sky-100/65 hover:text-white'
                    }`}
                  >
                    Full
                  </button>
                </div>
              </div>
            </div>
          )}

          {view === 'controls' && (
            <div className="rounded-xl bg-[#0b1c33]/84 backdrop-blur-xl border border-white/18 shadow-[0_24px_60px_rgba(6,18,34,0.48)] p-5 space-y-3.5 animate-panel-in">
              <div className="flex items-center justify-between pb-2.5 border-b border-white/12">
                <button
                  id="btn-controls-back"
                  onClick={() => switchView('home')}
                  className="inline-flex items-center gap-1.5 text-xs font-semibold text-sky-100/85 hover:text-white transition-colors cursor-pointer min-h-[36px] px-2 -ml-2 rounded hover:bg-white/8"
                >
                  <ArrowLeft className="w-4 h-4" />
                  <span>Voltar</span>
                </button>
                <h2 className="text-sm font-bold text-white">Controles e Objetivo</h2>
                <span className="w-12" aria-hidden="true" />
              </div>

              <div className="space-y-2 text-xs">
                <div className="flex items-center justify-between py-1">
                  <span className="text-sky-50/90">Movimentação</span>
                  <div className="flex items-center gap-1">
                    <KeyCap>W</KeyCap>
                    <KeyCap>A</KeyCap>
                    <KeyCap>S</KeyCap>
                    <KeyCap>D</KeyCap>
                  </div>
                </div>
                <div className="flex items-center justify-between py-1 border-t border-white/10">
                  <span className="text-sky-50/90">Pular / Agachar na borda</span>
                  <div className="flex items-center gap-1.5">
                    <KeyCap>Espaço</KeyCap>
                    <KeyCap>Shift</KeyCap>
                  </div>
                </div>
                <div className="flex items-center justify-between py-1 border-t border-white/10">
                  <span className="text-sky-50/90">Atacar e quebrar blocos</span>
                  <KeyCap>Clique Esq.</KeyCap>
                </div>
                <div className="flex items-center justify-between py-1 border-t border-white/10">
                  <span className="text-sky-50/90">Colocar blocos / Usar item</span>
                  <div className="flex items-center gap-1.5">
                    <KeyCap>Clique Dir.</KeyCap>
                    <KeyCap>E</KeyCap>
                  </div>
                </div>
                <div className="flex items-center justify-between py-1 border-t border-white/10">
                  <span className="text-sky-50/90">Selecionar item na hotbar</span>
                  <div className="flex items-center gap-1.5">
                    <KeyCap>1–9</KeyCap>
                    <KeyCap>Scroll</KeyCap>
                  </div>
                </div>
                <div className="flex items-center justify-between py-1 border-t border-white/10">
                  <span className="text-sky-50/90">Câmera Livre (FreeCam)</span>
                  <KeyCap>V</KeyCap>
                </div>
              </div>

              <p className="pt-2 border-t border-white/12 text-xs text-sky-100/70 leading-relaxed">
                No 1v1, colete ferro, ouro, diamante e esmeralda nos geradores, compre melhorias nos NPCs da base e destrua a cama adversária antes de eliminar o oponente.
              </p>
            </div>
          )}
        </div>

        {/* Quiet Bottom Controls Bar */}
        <div className="hidden md:flex items-center gap-3 text-xs font-medium text-sky-50/80 drop-shadow-[0_1px_4px_rgba(6,19,36,0.65)] pointer-events-none">
          <span>WASD Mover</span>
          <span aria-hidden="true">·</span>
          <span>Espaço Pular</span>
          <span aria-hidden="true">·</span>
          <span>Shift Agachar</span>
          <span aria-hidden="true">·</span>
          <span>Clique Esq Quebrar / Atacar</span>
          <span aria-hidden="true">·</span>
          <span>Clique Dir Construir</span>
        </div>
      </div>

      {onOpenMailbox && (
        <MailboxButton
          placement="menu"
          unreadCount={mailboxUnreadCount}
          analyzingCount={mailboxAnalyzingCount}
          onClick={() => {
            sounds.playClick();
            onOpenMailbox();
          }}
        />
      )}
    </div>
  );
};
