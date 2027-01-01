import React from 'react';

interface OWMobileControlsProps {
  action: string;
  onMobileMove: (x: number, y: number) => void;
  onMobileJump: (active: boolean) => void;
  onMobileSneak: (active: boolean) => void;
  onMobileBreakStart: () => void;
  onMobileBreakEnd: () => void;
  onMobilePlaceStart: () => void;
  onMobilePlaceEnd: () => void;
}

export const OWMobileControls: React.FC<OWMobileControlsProps> = ({
  action,
  onMobileMove,
  onMobileJump,
  onMobileSneak,
  onMobileBreakStart,
  onMobileBreakEnd,
  onMobilePlaceStart,
  onMobilePlaceEnd,
}) => (
  <>
    <div className="absolute bottom-24 left-4 grid grid-cols-3 gap-1 pointer-events-auto">
      <div />
      <button
        type="button"
        onTouchStart={() => onMobileMove(0, -1)}
        onTouchEnd={() => onMobileMove(0, 0)}
        className="w-11 h-11 rounded bg-stone-950/60 border border-white/20 text-white text-sm font-bold"
      >
        ↑
      </button>
      <div />
      <button
        type="button"
        onTouchStart={() => onMobileMove(-1, 0)}
        onTouchEnd={() => onMobileMove(0, 0)}
        className="w-11 h-11 rounded bg-stone-950/60 border border-white/20 text-white text-sm font-bold"
      >
        ←
      </button>
      <button
        type="button"
        onTouchStart={() => onMobileSneak(true)}
        onTouchEnd={() => onMobileSneak(false)}
        className="w-11 h-11 rounded bg-stone-950/60 border border-white/20 text-white text-xs font-bold"
      >
        Ag
      </button>
      <button
        type="button"
        onTouchStart={() => onMobileMove(1, 0)}
        onTouchEnd={() => onMobileMove(0, 0)}
        className="w-11 h-11 rounded bg-stone-950/60 border border-white/20 text-white text-sm font-bold"
      >
        →
      </button>
      <div />
      <button
        type="button"
        onTouchStart={() => onMobileMove(0, 1)}
        onTouchEnd={() => onMobileMove(0, 0)}
        className="w-11 h-11 rounded bg-stone-950/60 border border-white/20 text-white text-sm font-bold"
      >
        ↓
      </button>
      <div />
    </div>
    <div className="absolute bottom-24 right-4 flex flex-col gap-2 pointer-events-auto">
      <button
        type="button"
        onTouchStart={onMobileBreakStart}
        onTouchEnd={onMobileBreakEnd}
        className="h-11 px-3 rounded bg-rose-900/75 border border-rose-300/40 text-white text-xs font-bold"
      >
        Quebrar
      </button>
      <button
        type="button"
        onTouchStart={onMobilePlaceStart}
        onTouchEnd={onMobilePlaceEnd}
        className="h-11 px-3 rounded bg-emerald-900/75 border border-emerald-300/40 text-white text-xs font-bold"
      >
        {action}
      </button>
      <button
        type="button"
        onTouchStart={() => onMobileJump(true)}
        onTouchEnd={() => onMobileJump(false)}
        className="h-11 px-3 rounded bg-stone-950/70 border border-white/25 text-white text-xs font-bold"
      >
        Pular
      </button>
    </div>
  </>
);
