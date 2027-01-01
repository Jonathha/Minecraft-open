import React, { useEffect, useState } from 'react';
import { Flag, Maximize2, Minimize2 } from 'lucide-react';
import { GameState, HotbarItem, MatchInfo, ResourceCounts } from '../types/game';
import type { SoloWaveState } from '../types/solo';
import { GameStatusBars } from './GameStatusBars';
import { GameHotbar } from './GameHotbar';
import { MailboxButton } from './MailboxButton';
import { isCurrentlyFullscreen, isFullscreenSupported, toggleGameFullscreen } from '../utils/fullscreen';

interface GameHudProps {
  state: GameState;
  health: number;
  resources: ResourceCounts;
  matchInfo: MatchInfo;
  hotbar: (HotbarItem | null)[];
  selectedSlot: number;
  freeCamEnabled?: boolean;
  hurtActive?: boolean;
  shieldActive?: boolean;
  isRespawning?: boolean;
  onExitFreeCam?: () => void;
  onSelectSlot: (index: number) => void;
  onOpenReport?: () => void;
  mailboxUnreadCount?: number;
  mailboxAnalyzingCount?: number;
  onOpenMailbox?: () => void;
  isMobile?: boolean;
  soloState?: SoloWaveState;
}

export const GameHud: React.FC<GameHudProps> = ({
  state, health, resources, matchInfo, hotbar, selectedSlot, freeCamEnabled, hurtActive, shieldActive, isRespawning, onExitFreeCam, onSelectSlot, onOpenReport, mailboxUnreadCount = 0, mailboxAnalyzingCount = 0, onOpenMailbox, isMobile = false, soloState
}) => {
  const isMatch = state === 'match' || state === 'ended';
  const isFlatArena = matchInfo.mapId === 'flat_stone';
  const isSolo = Boolean(soloState?.active && matchInfo.roomId.startsWith('solo_'));
  const showSoloEvent = isSolo && Boolean(soloState?.eventText) && performance.now() < (soloState?.eventUntil ?? 0);
  const [canFullscreen] = useState(() => isFullscreenSupported());
  const [isFullscreen, setIsFullscreen] = useState(() => isCurrentlyFullscreen());

  useEffect(() => {
    const syncFullscreen = () => setIsFullscreen(isCurrentlyFullscreen());
    document.addEventListener('fullscreenchange', syncFullscreen);
    document.addEventListener('webkitfullscreenchange', syncFullscreen);
    return () => {
      document.removeEventListener('fullscreenchange', syncFullscreen);
      document.removeEventListener('webkitfullscreenchange', syncFullscreen);
    };
  }, []);

  return (
    <div className="absolute inset-0 pointer-events-none select-none flex flex-col justify-between p-3 md:p-4 z-30 font-sans">
      {hurtActive && (
        <div
          className="fixed inset-0 pointer-events-none z-10 transition-opacity duration-150"
          style={{ boxShadow: 'inset 0 0 90px 28px rgba(220, 38, 38, 0.42)' }}
        />
      )}
      {shieldActive && (
        <div
          className="fixed inset-0 pointer-events-none z-10 transition-opacity duration-150"
          style={{ boxShadow: 'inset 0 0 38px 10px rgba(56, 189, 248, 0.28)' }}
        />
      )}
      {/* Top Section: Bed Status & Resource Counter */}
      <div className="w-full flex justify-between items-start gap-1.5 sm:gap-2">
        {isMatch ? (
          <div className="bg-stone-900/80 border border-stone-700/80 sm:border-2 rounded px-2 py-0.5 sm:px-3 sm:py-1 flex flex-col text-[10px] sm:text-xs md:text-sm font-bold shadow-lg">
            {isSolo && soloState ? (
              <>
                <div className="flex items-center gap-2 text-stone-100 flex-wrap tabular-nums">
                  <span className="text-amber-300">Onda {soloState.wave}</span>
                  <span className="text-stone-500">·</span>
                  <span>
                    {soloState.phase === 'combat'
                      ? `${soloState.enemiesRemaining} restante${soloState.enemiesRemaining === 1 ? '' : 's'}`
                      : soloState.phase === 'prep'
                        ? `Prepara ${Math.max(1, Math.ceil(soloState.timerRemainingMs / 1000))}s`
                        : `Pausa ${Math.max(1, Math.ceil(soloState.timerRemainingMs / 1000))}s`}
                  </span>
                  <span className="text-stone-500">·</span>
                  <span className="text-emerald-300">{soloState.score} pts</span>
                  {soloState.combo >= 2 && (
                    <>
                      <span className="text-stone-500">·</span>
                      <span className="text-amber-200">Combo x{Math.min(6, soloState.combo)}</span>
                    </>
                  )}
                </div>
                <div className="flex items-center gap-1.5 text-[9px] sm:text-[11px] font-normal leading-tight text-stone-300 tabular-nums">
                  <img src="/textures/items/bed.png" alt="Cama" className="w-3 h-3 sm:w-3.5 sm:h-3.5 object-contain inline-block" style={{ imageRendering: 'pixelated' }} />
                  <span className={matchInfo.redBed ? 'text-emerald-300 font-semibold' : 'text-rose-400 font-semibold'}>
                    {matchInfo.redBed ? 'Cama Intacta' : 'Última Vida!'}
                  </span>
                  <span className="text-stone-500">·</span>
                  <span>{soloState.kills} abates</span>
                </div>
              </>
            ) : isFlatArena ? (
              <div className="flex items-center gap-2 text-stone-200 flex-wrap">
                <span className="text-amber-300">Round {matchInfo.roundNumber ?? 1}</span>
                <span className="text-stone-500">•</span>
                <span className="flex items-center gap-1 text-red-400 tabular-nums">
                  <span>V</span>
                  <span className="flex items-center gap-0.5">
                    {Array.from({ length: matchInfo.targetRounds ?? 4 }).map((_, i) => (
                      <span
                        key={i}
                        className={`w-2 h-2 rounded-[2px] border ${
                          i < (matchInfo.redRounds ?? 0)
                            ? 'bg-red-500 border-red-300'
                            : 'bg-stone-800 border-stone-600'
                        }`}
                      />
                    ))}
                  </span>
                  <span>{matchInfo.redRounds ?? 0}</span>
                </span>
                <span className="text-stone-500">×</span>
                <span className="flex items-center gap-1 text-blue-400 tabular-nums">
                  <span>{matchInfo.blueRounds ?? 0}</span>
                  <span className="flex items-center gap-0.5">
                    {Array.from({ length: matchInfo.targetRounds ?? 4 }).map((_, i) => (
                      <span
                        key={i}
                        className={`w-2 h-2 rounded-[2px] border ${
                          i < (matchInfo.blueRounds ?? 0)
                            ? 'bg-blue-500 border-blue-300'
                            : 'bg-stone-800 border-stone-600'
                        }`}
                      />
                    ))}
                  </span>
                  <span>A</span>
                </span>
              </div>
            ) : (
              <div className="flex items-center gap-1.5 sm:gap-2.5">
                <span className="flex items-center gap-1 sm:gap-1.5 text-red-400">
                  <img src="/textures/items/bed.png" alt="Cama" className="w-3 h-3 sm:w-4 sm:h-4 object-contain inline-block" style={{ imageRendering: 'pixelated' }} />
                  <span className="sm:hidden">{matchInfo.redBed ? 'V ✓' : 'V ✗'}</span>
                  <span className="hidden sm:inline">Vermelho: {matchInfo.redBed ? 'Cama [✓]' : 'Destruída [✗]'}</span>
                </span>
                <span className="text-stone-500">|</span>
                <span className="flex items-center gap-1 sm:gap-1.5 text-blue-400">
                  <img src="/textures/items/bed.png" alt="Cama" className="w-3 h-3 sm:w-4 sm:h-4 object-contain inline-block filter hue-rotate-180" style={{ imageRendering: 'pixelated' }} />
                  <span className="sm:hidden">{matchInfo.blueBed ? 'A ✓' : 'A ✗'}</span>
                  <span className="hidden sm:inline">Azul: {matchInfo.blueBed ? 'Cama [✓]' : 'Destruída [✗]'}</span>
                </span>
              </div>
            )}
            {!isSolo && (
              <div className="text-stone-300 text-[9px] sm:text-[11px] font-normal leading-tight">
                <span className="sm:hidden">Time: </span>
                <span className="hidden sm:inline">Sua equipe: </span>
                <strong className={matchInfo.myTeam === 'red' ? 'text-red-400' : 'text-blue-400'}>
                  {matchInfo.myTeam === 'red' ? 'VERMELHO' : 'AZUL'}
                </strong>
              </div>
            )}
          </div>
        ) : null}

        <div className="ml-auto flex items-center gap-1.5 sm:gap-2">
          {isMatch && !isFlatArena && (
            <div className="bg-stone-900/80 border border-stone-700/80 sm:border-2 rounded px-2 py-1 sm:px-3 sm:py-1.5 flex items-center gap-1.5 sm:gap-2.5 text-[10px] sm:text-xs md:text-sm font-bold shadow-lg">
              <span className="text-stone-300 flex items-center gap-0.5 sm:gap-1">
                <span className="w-2 h-2 sm:w-2.5 sm:h-2.5 bg-stone-300 rounded-xs inline-block" /> {resources.iron}
              </span>
              <span className="text-amber-400 flex items-center gap-0.5 sm:gap-1">
                <span className="w-2 h-2 sm:w-2.5 sm:h-2.5 bg-amber-400 rounded-xs inline-block" /> {resources.gold}
              </span>
              <span className="text-cyan-400 flex items-center gap-0.5 sm:gap-1">
                <span className="w-2 h-2 sm:w-2.5 sm:h-2.5 bg-cyan-400 rounded-xs inline-block" /> {resources.diamond}
              </span>
              <span className="text-emerald-400 flex items-center gap-0.5 sm:gap-1">
                <span className="w-2 h-2 sm:w-2.5 sm:h-2.5 bg-emerald-400 rounded-xs inline-block" /> {resources.emerald}
              </span>
            </div>
          )}

          {canFullscreen && (
            <button
              id="btn-hud-fullscreen"
              type="button"
              onClick={toggleGameFullscreen}
              title={isFullscreen ? 'Sair da tela cheia' : 'Tela cheia'}
              aria-label={isFullscreen ? 'Sair da tela cheia' : 'Tela cheia'}
              className="pointer-events-auto bg-stone-900/85 hover:bg-stone-800/90 border border-stone-700/80 sm:border-2 rounded p-1.5 sm:p-2 text-stone-200 shadow-lg cursor-pointer transition active:scale-95"
            >
              {isFullscreen ? <Minimize2 className="w-3.5 h-3.5 sm:w-4 sm:h-4" /> : <Maximize2 className="w-3.5 h-3.5 sm:w-4 sm:h-4" />}
            </button>
          )}
        </div>
      </div>

      {/* Corner Report Button (unobstructed top-left below bed status) */}
      {state === 'match' && !isSolo && onOpenReport && (
        <button
          id="btn-open-report"
          type="button"
          onClick={() => {
            document.exitPointerLock?.();
            onOpenReport();
          }}
          className="fixed top-[3.75rem] left-3 sm:top-16 sm:left-4 z-40 pointer-events-auto flex items-center gap-1.5 px-2.5 py-1 bg-red-950/85 hover:bg-red-900/90 text-red-100 border border-red-500/60 rounded-md text-[11px] sm:text-xs font-semibold shadow-lg backdrop-blur-sm transition-all cursor-pointer active:scale-95"
        >
          <Flag className="w-3 h-3 sm:w-3.5 sm:h-3.5 text-red-400" />
          <span>Denunciar</span>
        </button>
      )}

      {state === 'lobby' && onOpenMailbox && (
        <MailboxButton
          placement="lobby"
          isMobile={isMobile}
          unreadCount={mailboxUnreadCount}
          analyzingCount={mailboxAnalyzingCount}
          onClick={() => {
            document.exitPointerLock?.();
            onOpenMailbox();
          }}
        />
      )}

      {/* Solo Wave Boss Bar & Event Banner */}
      {isSolo && soloState && state === 'match' && soloState.bossAlive && soloState.bossMaxHp > 0 && (
        <div className="absolute top-14 sm:top-4 left-1/2 -translate-x-1/2 w-[min(86vw,320px)] bg-stone-950/88 border border-amber-400/50 rounded-md px-3 py-1.5 shadow-xl pointer-events-none">
          <div className="flex items-center justify-between text-[11px] font-bold text-amber-200 mb-1 tabular-nums">
            <span className="truncate">{soloState.bossName || 'Titã'}</span>
            <span>{Math.max(0, Math.ceil(soloState.bossHp))}/{soloState.bossMaxHp} HP</span>
          </div>
          <div className="h-2 w-full rounded bg-stone-800 overflow-hidden">
            <div
              className="h-full bg-gradient-to-r from-red-600 via-amber-500 to-amber-300 transition-[width] duration-100"
              style={{ width: `${Math.max(0, Math.min(100, (soloState.bossHp / soloState.bossMaxHp) * 100))}%` }}
            />
          </div>
        </div>
      )}

      {isSolo && soloState && state === 'match' && (showSoloEvent || soloState.phase === 'prep' || soloState.phase === 'intermission') && (
        <div
          className={`absolute left-1/2 -translate-x-1/2 bg-stone-950/86 border border-white/15 rounded-lg px-4 py-1.5 shadow-xl text-center pointer-events-none ${
            soloState.bossAlive ? 'top-[6.25rem] sm:top-[4.5rem]' : 'top-20 sm:top-16'
          }`}
        >
          <div className="text-xs sm:text-sm font-extrabold tracking-wide text-amber-200">
            {showSoloEvent
              ? soloState.eventText
              : soloState.phase === 'prep'
                ? `Onda ${soloState.wave} em ${Math.max(1, Math.ceil(soloState.timerRemainingMs / 1000))}s`
                : `Próxima onda em ${Math.max(1, Math.ceil(soloState.timerRemainingMs / 1000))}s`}
          </div>
          {(soloState.phase === 'prep' || soloState.phase === 'intermission') && !showSoloEvent && (
            <div className="text-[10px] sm:text-[11px] text-stone-300 mt-0.5">
              {soloState.phase === 'prep'
                ? 'Proteja a cama ou use a loja da base'
                : 'Descanse, cure e melhore seus equipamentos'}
            </div>
          )}
        </div>
      )}

      {/* 1v1 Round Transition Banner */}
      {isFlatArena && state === 'match' && matchInfo.roundWinner && (
        <div className="absolute top-20 left-1/2 -translate-x-1/2 bg-stone-950/90 border border-amber-400/60 rounded-lg px-4 py-2 shadow-xl text-center">
          <div className={`text-xs sm:text-sm font-extrabold uppercase tracking-wide ${
            matchInfo.roundWinner === matchInfo.myTeam ? 'text-emerald-300' : 'text-rose-400'
          }`}>
            {matchInfo.roundWinner === matchInfo.myTeam
              ? `Round ${matchInfo.roundNumber ?? 1} Vencido!`
              : `Round ${matchInfo.roundNumber ?? 1} Perdido!`}
          </div>
          <div className="text-[11px] text-stone-300 tabular-nums mt-0.5">
            Vermelho {matchInfo.redRounds ?? 0} × {matchInfo.blueRounds ?? 0} Azul • Primeiro a {matchInfo.targetRounds ?? 4}
          </div>
        </div>
      )}

      {/* FreeCam Active Banner */}
      {freeCamEnabled && (
        <div className="absolute top-14 left-1/2 -translate-x-1/2 flex items-center gap-3 bg-sky-950/90 border border-sky-500/70 text-sky-100 px-3 py-1.5 rounded-lg shadow-lg pointer-events-auto text-xs">
          <div className="flex flex-col">
            <span className="font-bold text-sky-300 leading-tight">FREECAM ATIVA (Visual)</span>
            <span className="text-[10px] text-sky-200/80">WASD mover • Espaço sobe • Shift desce</span>
          </div>
          {onExitFreeCam && (
            <button
              id="btn-exit-freecam-hud"
              onClick={onExitFreeCam}
              className="px-2.5 py-1 bg-sky-600 hover:bg-sky-500 text-white font-semibold rounded text-[11px] border border-sky-400/60 transition-colors cursor-pointer"
            >
              Sair [V]
            </button>
          )}
        </div>
      )}

      {/* Center Reticle / Crosshair */}
      {!isRespawning && isMatch && (
        <div className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 flex items-center justify-center pointer-events-none">
          <div className="w-4 h-[2px] bg-white/80 shadow-[0_0_1px_#000]" />
          <div className="h-4 w-[2px] bg-white/80 absolute shadow-[0_0_1px_#000]" />
        </div>
      )}

      {/* Bottom Section: Minecraft Status Bars & Hotbar */}
      {!isRespawning && isMatch && (
        <div className="relative z-30 w-full flex flex-col items-center gap-1 mb-1 pointer-events-none">
          {isMatch && <GameStatusBars health={health} armorTier={isFlatArena ? 3 : undefined} />}
          <GameHotbar hotbar={hotbar} selectedSlot={selectedSlot} onSelectSlot={onSelectSlot} />
        </div>
      )}
    </div>
  );
};
