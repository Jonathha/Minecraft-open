import React from 'react';
import { ChevronLeft, ChevronRight, Eye, Footprints, LogOut, Video } from 'lucide-react';
import { KNOCKOUT_ARENA_ORDER, KNOCKOUT_ARENAS, type KnockoutArenaId } from '../../shared/knockoutArenas';
import type { KnockoutRoomSnapshot, KnockoutViewPerspective } from '../../types/knockout';

interface KnockoutSpectatorBarProps {
  snapshot: KnockoutRoomSnapshot;
  cameraMode: 'deck' | 'follow';
  viewPerspective: KnockoutViewPerspective;
  isMobile: boolean;
  followTargetId: string | null;
  onSetCameraMode: (mode: 'deck' | 'follow') => void;
  onTogglePerspective: () => void;
  onCycleFollow: (dir: 1 | -1) => void;
  onSetArena: (arenaId: KnockoutArenaId) => void;
  onLeave: () => void;
}

export const KnockoutSpectatorBar: React.FC<KnockoutSpectatorBarProps> = ({
  snapshot,
  cameraMode,
  viewPerspective,
  isMobile,
  followTargetId,
  onSetCameraMode,
  onTogglePerspective,
  onCycleFollow,
  onSetArena,
  onLeave,
}) => {
  const followedFighter = snapshot.fighters.find((f) => f.id === followTargetId && f.alive);
  const selfSpec = snapshot.spectators.find((s) => s.id === snapshot.selfId);
  const canPickArena = snapshot.phase === 'waiting' || snapshot.phase === 'countdown';
  const statusText =
    selfSpec?.reason === 'late_join'
      ? 'Partida em andamento · você joga na próxima'
      : selfSpec?.reason === 'waiting'
        ? 'No terraço aguardando início'
        : 'Eliminado · caminhando no terraço';

  return (
    <div className="w-full max-w-[640px] mx-auto pointer-events-auto">
      <div className="bg-[#0b1b30]/94 border border-sky-300/35 rounded-xl px-3.5 py-2.5 shadow-2xl flex flex-col gap-2">
        {canPickArena && (
          <div className="flex items-center justify-between gap-2 pb-1.5 border-b border-white/10">
            <span className="text-[10px] font-bold uppercase tracking-wider text-sky-200/80">
              Arena
            </span>
            <div className="flex items-center gap-1">
              {KNOCKOUT_ARENA_ORDER.map((id) => {
                const def = KNOCKOUT_ARENAS[id];
                const active = snapshot.arenaId === id;
                return (
                  <button
                    key={id}
                    id={`btn-ko-arena-${id}`}
                    type="button"
                    onClick={() => onSetArena(id)}
                    className={`min-h-[28px] px-2.5 rounded-md text-[11px] font-bold border transition-colors cursor-pointer ${
                      active
                        ? id === 'lava'
                          ? 'bg-orange-500 text-white border-orange-300'
                          : id === 'ice'
                            ? 'bg-sky-400 text-[#052035] border-sky-200'
                            : 'bg-amber-400 text-[#1d1404] border-amber-200'
                        : 'bg-white/6 text-sky-100 border-white/15 hover:bg-white/12'
                    }`}
                  >
                    {def.shortName}
                  </button>
                );
              })}
            </div>
          </div>
        )}

        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
          <div className="flex items-center gap-2 min-w-0">
            {cameraMode === 'deck' ? (
              <Footprints className="w-4 h-4 text-emerald-300 shrink-0" />
            ) : (
              <Eye className="w-4 h-4 text-sky-300 shrink-0" />
            )}
            <div className="min-w-0">
              <div className="text-xs font-bold text-white truncate">{statusText}</div>
              {cameraMode === 'follow' && followedFighter ? (
                <div className="text-[11px] text-amber-200 truncate">
                  Seguindo: {followedFighter.name}
                </div>
              ) : (
                <div className="text-[10px] sm:text-[11px] text-sky-200/80 truncate">
                  {isMobile
                    ? 'Joystick andar · arraste olhar · Shift agachar · pular'
                    : 'WASD andar · Shift agachar · Espaço pular · C alternar visão'}
                </div>
              )}
            </div>
          </div>

          <div className="flex items-center gap-1.5 shrink-0 flex-wrap">
            <button
              id="btn-ko-cam-deck"
              type="button"
              onClick={() => onSetCameraMode('deck')}
              className={`min-h-[36px] px-2.5 rounded-lg text-[11px] font-bold border transition-colors cursor-pointer ${
                cameraMode === 'deck'
                  ? 'bg-emerald-400 text-[#05231b] border-emerald-200'
                  : 'bg-white/6 text-sky-100 border-white/15 hover:bg-white/12'
              }`}
            >
              Terraço
            </button>

            <button
              id="btn-ko-spec-persp"
              type="button"
              onClick={onTogglePerspective}
              className="min-h-[36px] px-2.5 rounded-lg text-[11px] font-bold border border-white/15 bg-white/8 hover:bg-white/16 text-sky-50 cursor-pointer"
            >
              {viewPerspective === 'third' ? '3ª Pessoa' : '1ª Pessoa'}
            </button>

            <div className="flex items-center rounded-lg border border-white/15 bg-white/6 overflow-hidden">
              <button
                id="btn-ko-follow-prev"
                type="button"
                onClick={() => onCycleFollow(-1)}
                aria-label="Jogador anterior"
                className="min-h-[36px] px-1.5 text-sky-100 hover:bg-white/12 cursor-pointer"
              >
                <ChevronLeft className="w-4 h-4" />
              </button>
              <button
                id="btn-ko-cam-follow"
                type="button"
                onClick={() => onSetCameraMode('follow')}
                className={`min-h-[36px] px-2 text-[11px] font-bold flex items-center gap-1 cursor-pointer ${
                  cameraMode === 'follow' ? 'bg-amber-400 text-[#1d1404]' : 'text-sky-100 hover:bg-white/12'
                }`}
              >
                <Video className="w-3.5 h-3.5" />
                <span>Seguir</span>
              </button>
              <button
                id="btn-ko-follow-next"
                type="button"
                onClick={() => onCycleFollow(1)}
                aria-label="Próximo jogador"
                className="min-h-[36px] px-1.5 text-sky-100 hover:bg-white/12 cursor-pointer"
              >
                <ChevronRight className="w-4 h-4" />
              </button>
            </div>

            <button
              id="btn-ko-spec-leave"
              type="button"
              onClick={onLeave}
              aria-label="Sair"
              className="min-h-[36px] px-2 rounded-lg bg-white/6 hover:bg-rose-500/25 border border-white/15 text-sky-100 cursor-pointer"
            >
              <LogOut className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
