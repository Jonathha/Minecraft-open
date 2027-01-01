import React, { useState } from 'react';
import { Maximize2, Minimize2, Pause } from 'lucide-react';
import type { OpenWorldSnapshot } from '../../game/openworld/openWorldManager';
import { sounds } from '../../game/audio/soundManager';
import { isCurrentlyFullscreen, isFullscreenSupported, toggleGameFullscreen } from '../../utils/fullscreen';
import { formatOWTime } from './owOverlayTypes';

interface OWTopHudProps {
  snapshot: OpenWorldSnapshot;
  debugOpen: boolean;
  pauseOpen: boolean;
  onToggleInventory: () => void;
  onTogglePause: (open: boolean) => void;
}

export const OWTopHud: React.FC<OWTopHudProps> = ({
  snapshot,
  debugOpen,
  pauseOpen,
  onToggleInventory,
  onTogglePause,
}) => {
  const [isFs, setIsFs] = useState(() => isCurrentlyFullscreen());
  const canFs = isFullscreenSupported();
  const showSaved = performance.now() - snapshot.savedToastAt < 2200;

  const handleFs = () => {
    toggleGameFullscreen();
    window.setTimeout(() => setIsFs(isCurrentlyFullscreen()), 120);
  };

  return (
    <div className="absolute top-3 inset-x-3 flex items-start justify-between gap-2">
      <div className="bg-stone-950/72 border border-white/15 rounded-md px-3 py-1.5 text-xs text-white/95 shadow-lg">
        {!debugOpen ? (
          <div className="flex items-center gap-2 tabular-nums">
            <span className="font-semibold text-emerald-300">{snapshot.biomeName}</span>
            <span className="text-white/35" aria-hidden="true">·</span>
            <span className="font-mono text-white/90">
              {Math.floor(snapshot.x)} {Math.floor(snapshot.y)} {Math.floor(snapshot.z)}
            </span>
            <span className="hidden sm:inline text-white/35" aria-hidden="true">·</span>
            <span className="hidden sm:inline font-mono text-amber-200">{formatOWTime(snapshot.timeOfDay)}</span>
            {snapshot.flying && (
              <>
                <span className="text-white/35" aria-hidden="true">·</span>
                <span className="text-sky-300 font-semibold">Voando</span>
              </>
            )}
          </div>
        ) : (
          <div className="font-mono text-[11px] leading-relaxed space-y-0.5 tabular-nums max-w-[340px]">
            <div className="text-amber-300 font-semibold">
              {snapshot.worldName} ({snapshot.mode === 'creative' ? 'Criativo' : 'Sobrevivência'})
            </div>
            <div>
              FPS: {snapshot.fps} · Chunks: {snapshot.loadedChunks} · Dia {snapshot.dayNumber} ({formatOWTime(snapshot.timeOfDay)})
            </div>
            <div>
              XYZ: {snapshot.x.toFixed(1)} / {snapshot.y.toFixed(1)} / {snapshot.z.toFixed(1)}
            </div>
            <div>
              Chunk: {snapshot.chunkX}, {snapshot.chunkZ} · Olhando: {snapshot.facing}
            </div>
            <div className="text-emerald-300">Bioma: {snapshot.biomeName} ({snapshot.biomeId})</div>
            <div className="text-sky-200">
              C:{snapshot.climate.c.toFixed(2)} E:{snapshot.climate.e.toFixed(2)} PV:{snapshot.climate.pv.toFixed(2)}
            </div>
            <div className="text-sky-200">
              T:{snapshot.climate.t.toFixed(2)} H:{snapshot.climate.h.toFixed(2)} W:{snapshot.climate.w.toFixed(2)}
            </div>
            <div className="text-white/75 truncate">
              Seed: {snapshot.seedInput} ({snapshot.seedNumeric})
            </div>
            {snapshot.targetBlockName && (
              <div className="text-amber-200">Bloco: {snapshot.targetBlockName}</div>
            )}
          </div>
        )}
      </div>

      <div className="flex items-center gap-1.5 pointer-events-auto">
        {showSaved && (
          <div className="px-2.5 py-1.5 rounded-md bg-emerald-950/90 border border-emerald-400/50 text-emerald-200 text-xs font-semibold">
            Salvo
          </div>
        )}
        <button
          type="button"
          onClick={() => {
            sounds.playClick();
            document.exitPointerLock?.();
            onToggleInventory();
          }}
          className="h-9 px-3 rounded-md bg-stone-950/80 hover:bg-stone-900 border border-white/18 text-white text-xs font-semibold cursor-pointer whitespace-nowrap"
        >
          Blocos [E]
        </button>
        {canFs && (
          <button
            type="button"
            onClick={handleFs}
            aria-label="Tela cheia"
            className="h-9 w-9 rounded-md bg-stone-950/80 hover:bg-stone-900 border border-white/18 text-white flex items-center justify-center cursor-pointer"
          >
            {isFs ? <Minimize2 className="w-4 h-4" /> : <Maximize2 className="w-4 h-4" />}
          </button>
        )}
        <button
          type="button"
          onClick={() => {
            sounds.playClick();
            document.exitPointerLock?.();
            onTogglePause(!pauseOpen);
          }}
          aria-label="Pausar"
          className="h-9 w-9 rounded-md bg-stone-950/80 hover:bg-stone-900 border border-white/18 text-white flex items-center justify-center cursor-pointer"
        >
          <Pause className="w-4 h-4" />
        </button>
      </div>
    </div>
  );
};
