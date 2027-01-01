import React, { useEffect, useState } from 'react';
import { Backpack, Maximize2, Minimize2, Settings2 } from 'lucide-react';
import type { OpenWorldSnapshot } from '../../game/openworld/openWorldManager';
import { sounds } from '../../game/audio/soundManager';
import { isCurrentlyFullscreen, isFullscreenSupported, toggleGameFullscreen } from '../../utils/fullscreen';
import { formatOWTime } from './owOverlayTypes';

interface OWTopHudProps {
  snapshot: OpenWorldSnapshot;
  debugOpen: boolean;
  pauseOpen: boolean;
  inventoryOpen: boolean;
  onToggleInventory: () => void;
  onTogglePause: (open: boolean) => void;
}

export const OWTopHud: React.FC<OWTopHudProps> = ({
  snapshot,
  debugOpen,
  pauseOpen,
  inventoryOpen,
  onToggleInventory,
  onTogglePause,
}) => {
  const [isFs, setIsFs] = useState(() => isCurrentlyFullscreen());
  const canFs = isFullscreenSupported();
  const showSaved = snapshot.savedToastAt > 0 && performance.now() - snapshot.savedToastAt < 2200;

  useEffect(() => {
    const sync = () => setIsFs(isCurrentlyFullscreen());
    document.addEventListener('fullscreenchange', sync);
    document.addEventListener('webkitfullscreenchange', sync);
    return () => { document.removeEventListener('fullscreenchange', sync); document.removeEventListener('webkitfullscreenchange', sync); };
  }, []);

  const handleFs = () => toggleGameFullscreen();

  return (
    <div className="absolute top-[max(0.5rem,env(safe-area-inset-top))] inset-x-2 sm:inset-x-3 flex items-start justify-between gap-2">
      <div className="min-w-0 bg-stone-950/72 border border-white/15 rounded-md px-2 sm:px-3 py-1.5 text-xs text-white/95 shadow-lg">
        {snapshot.room && <div className="text-amber-200">{snapshot.room}</div>}
        {!debugOpen ? (
          <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 tabular-nums">
            <span className="font-semibold text-emerald-300 truncate max-w-full">{snapshot.biomeName}</span>
            <span className="hidden sm:inline text-white/35" aria-hidden="true">·</span>
            <span className="font-mono text-white/90 break-all">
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
          <div className="font-mono text-[10px] sm:text-[11px] leading-relaxed space-y-0.5 tabular-nums max-w-[340px] break-words">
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

      <div className="shrink-0 flex items-center gap-1 sm:gap-1.5 pointer-events-auto relative">
        {showSaved && (
          <div className="absolute top-full right-0 mt-1 px-2.5 py-1.5 rounded-md bg-emerald-950/90 border border-emerald-400/50 text-emerald-200 text-xs font-semibold">
            Salvo
          </div>
        )}
        <button
          type="button"
          onClick={() => {
            if (pauseOpen) return;
            sounds.playClick();
            document.exitPointerLock?.();
            onToggleInventory();
          }}
          disabled={pauseOpen}
          aria-label="Inventário"
          aria-pressed={inventoryOpen}
          title="Inventário (E)"
          className="h-9 min-w-9 px-2 sm:px-3 rounded-md bg-stone-950/80 hover:bg-stone-900 disabled:opacity-40 border border-white/18 text-white text-xs font-semibold cursor-pointer whitespace-nowrap flex items-center justify-center gap-1.5"
        >
          <Backpack className="w-4 h-4" />
          <span className="hidden sm:inline">Inventário [E]</span>
        </button>
        {canFs && (
          <button
            type="button"
            onClick={handleFs}
            aria-label={isFs ? "Sair da tela cheia" : "Tela cheia"}
            title={isFs ? "Sair da tela cheia" : "Tela cheia"}
            className="h-9 w-9 rounded-md bg-stone-950/80 hover:bg-stone-900 border border-white/18 text-white flex items-center justify-center cursor-pointer"
          >
            {isFs ? <Minimize2 className="w-4 h-4" /> : <Maximize2 className="w-4 h-4" />}
          </button>
        )}
        <button
          type="button"
          onClick={() => {
            if (inventoryOpen) return;
            sounds.playClick();
            document.exitPointerLock?.();
            onTogglePause(!pauseOpen);
          }}
          disabled={inventoryOpen}
          aria-label="Configurações"
          aria-pressed={pauseOpen}
          title="Configurações (Esc)"
          className="h-9 min-w-9 px-2 sm:px-3 rounded-md bg-stone-950/80 hover:bg-stone-900 disabled:opacity-40 border border-white/18 text-white text-xs font-semibold flex items-center justify-center gap-1.5 cursor-pointer whitespace-nowrap"
        >
          <Settings2 className="w-4 h-4" />
          <span className="hidden sm:inline">Configurações</span>
        </button>
      </div>
    </div>
  );
};
