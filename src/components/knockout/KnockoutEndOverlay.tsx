import React from 'react';
import { RotateCcw, Trophy, LogOut } from 'lucide-react';
import type { KnockoutRoomSnapshot } from '../../types/knockout';

interface KnockoutEndOverlayProps {
  snapshot: KnockoutRoomSnapshot;
  onRematch: () => void;
  onLeave: () => void;
}

function hexToCss(hex: number): string {
  return `#${hex.toString(16).padStart(6, '0')}`;
}

export const KnockoutEndOverlay: React.FC<KnockoutEndOverlayProps> = ({
  snapshot,
  onRematch,
  onLeave,
}) => {
  const isSelfWinner = snapshot.winnerId === snapshot.selfId;

  return (
    <div className="fixed inset-0 bg-black/78 z-50 flex items-center justify-center p-3 sm:p-4 font-sans select-none pointer-events-auto">
      <div className="w-[min(96vw,460px)] overflow-hidden rounded-xl bg-[#091526] border border-white/18 shadow-[0_28px_80px_rgba(0,0,0,0.85)]">
        <div
          className={`px-5 py-4 border-b border-white/12 ${
            isSelfWinner
              ? 'bg-gradient-to-br from-amber-500/24 via-emerald-950/55 to-[#091526]'
              : 'bg-gradient-to-br from-sky-600/20 via-slate-900/80 to-[#091526]'
          }`}
        >
          <div className="flex items-center gap-3">
            <div
              className={`w-11 h-11 rounded-xl flex items-center justify-center border shrink-0 ${
                isSelfWinner
                  ? 'bg-amber-400/20 border-amber-300/50 text-amber-300'
                  : 'bg-sky-400/16 border-sky-300/40 text-sky-300'
              }`}
            >
              <Trophy className="w-6 h-6" />
            </div>
            <div className="min-w-0">
              <h2
                className={`font-display font-extrabold tracking-wide uppercase leading-none ${
                  isSelfWinner ? 'text-amber-300' : 'text-white'
                }`}
                style={{ fontSize: 'clamp(1.5rem, 4vw, 2rem)' }}
              >
                {isSelfWinner ? 'VITÓRIA!' : 'FIM DA RODADA'}
              </h2>
              <p className="text-xs sm:text-sm text-sky-100/85 mt-1 truncate">
                {snapshot.winnerName
                  ? `Vencedor: ${snapshot.winnerName}`
                  : 'Arena finalizada'}
              </p>
            </div>
          </div>
        </div>

        <div className="px-5 py-4 space-y-3.5">
          <div className="space-y-1.5 max-h-[220px] overflow-y-auto">
            {snapshot.standings.map((entry) => {
              const isSelf = entry.id === snapshot.selfId;
              return (
                <div
                  key={entry.id}
                  className={`flex items-center justify-between gap-2 px-3 py-2 rounded-lg border text-xs sm:text-sm ${
                    isSelf
                      ? 'bg-[#122a49] border-amber-300/55 text-white font-bold'
                      : 'bg-white/[0.04] border-white/10 text-sky-50'
                  }`}
                >
                  <div className="flex items-center gap-2.5 min-w-0">
                    <span className="font-display text-base font-extrabold tabular-nums w-6 text-amber-300">
                      #{entry.placement}
                    </span>
                    <span
                      className="w-3 h-3 rounded-xs shrink-0"
                      style={{ backgroundColor: hexToCss(entry.color) }}
                    />
                    <span className="truncate">
                      {isSelf ? `${entry.name} (Você)` : entry.name}
                    </span>
                  </div>
                  <span className="text-[11px] sm:text-xs text-sky-200/80 tabular-nums shrink-0">
                    {entry.eliminations} KO
                  </span>
                </div>
              );
            })}
          </div>

          <div className="text-center text-[11px] text-sky-200/70 tabular-nums">
            Nova partida automática em {Math.max(1, Math.ceil(snapshot.phaseRemainingMs / 1000))}s
          </div>

          <div className="flex flex-col sm:flex-row gap-2">
            <button
              id="btn-ko-rematch"
              type="button"
              onClick={onRematch}
              className="flex-1 min-h-[46px] py-2 bg-emerald-400 hover:bg-emerald-300 active:scale-[0.99] text-[#05231b] border-b-[3px] border-b-emerald-700 font-extrabold rounded-lg text-sm uppercase tracking-wide flex items-center justify-center gap-2 cursor-pointer"
            >
              <RotateCcw className="w-4 h-4" />
              <span>Jogar Novamente</span>
            </button>
            <button
              id="btn-ko-exit"
              type="button"
              onClick={onLeave}
              className="min-h-[46px] px-4 py-2 bg-white/8 hover:bg-white/14 text-white border border-white/18 font-bold rounded-lg text-xs sm:text-sm uppercase tracking-wide flex items-center justify-center gap-1.5 cursor-pointer"
            >
              <LogOut className="w-4 h-4" />
              <span>Menu</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
