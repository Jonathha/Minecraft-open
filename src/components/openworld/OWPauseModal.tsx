import React, { useState } from 'react';
import { Check, Copy, Sun } from 'lucide-react';
import type { OpenWorldSnapshot } from '../../game/openworld/openWorldManager';
import { sounds } from '../../game/audio/soundManager';
import { OWPauseActions } from './OWPauseActions';

interface OWPauseModalProps {
  snapshot: OpenWorldSnapshot;
  onTogglePause: (open: boolean) => void;
  onSetMode: (mode: 'survival' | 'creative') => void;
  onSetTime: (preset: 'morning' | 'noon' | 'sunset' | 'night') => void;
  onSetRenderDistance: (rd: number) => void;
  onSave: () => void;
  onTeleportSpawn: () => void;
  onExitToMenu: () => void;
}

const TIME_PRESETS = [
  ['morning', 'Manhã'],
  ['noon', 'Dia'],
  ['sunset', 'Tarde'],
  ['night', 'Noite'],
] as const;

export const OWPauseModal: React.FC<OWPauseModalProps> = ({
  snapshot,
  onTogglePause,
  onSetMode,
  onSetTime,
  onSetRenderDistance,
  onSave,
  onTeleportSpawn,
  onExitToMenu,
}) => {
  const [copied, setCopied] = useState(false);

  const handleCopySeed = () => {
    navigator.clipboard?.writeText(snapshot.seedInput).catch(() => {});
    setCopied(true);
    window.setTimeout(() => setCopied(false), 1500);
  };

  return (
    <div className="fixed inset-0 z-40 flex items-center justify-center bg-black/62 p-4 pointer-events-auto">
      <div className="w-full max-w-[380px] rounded-xl bg-[#0e2138] border border-white/18 p-5 text-white shadow-2xl space-y-4">
        <div className="text-center">
          <h2 className="font-display text-2xl font-extrabold">{snapshot.worldName}</h2>
          <button
            type="button"
            onClick={handleCopySeed}
            className="mt-1 inline-flex items-center gap-1.5 text-xs font-mono text-sky-200/80 hover:text-white cursor-pointer"
          >
            <span>Seed: {snapshot.seedInput}</span>
            {copied ? <Check className="w-3.5 h-3.5 text-emerald-300" /> : <Copy className="w-3.5 h-3.5" />}
          </button>
        </div>

        <div className="flex gap-1 p-1 bg-[#081526] rounded-lg border border-white/10">
          <button
            type="button"
            onClick={() => { sounds.playClick(); onSetMode('survival'); }}
            className={`flex-1 py-2 rounded-md text-xs font-semibold cursor-pointer ${
              snapshot.mode === 'survival' ? 'bg-amber-400 text-[#1e1203]' : 'text-sky-100/75'
            }`}
          >
            Sobrevivência
          </button>
          <button
            type="button"
            onClick={() => { sounds.playClick(); onSetMode('creative'); }}
            className={`flex-1 py-2 rounded-md text-xs font-semibold cursor-pointer ${
              snapshot.mode === 'creative' ? 'bg-sky-400 text-[#051a2e]' : 'text-sky-100/75'
            }`}
          >
            Criativo
          </button>
        </div>

        <div>
          <div className="flex items-center gap-1.5 text-xs font-semibold text-sky-100/80 mb-1.5">
            <Sun className="w-3.5 h-3.5 text-amber-300" />
            <span>Horário</span>
          </div>
          <div className="grid grid-cols-4 gap-1">
            {TIME_PRESETS.map(([key, label]) => (
              <button
                key={key}
                type="button"
                onClick={() => { sounds.playClick(); onSetTime(key); }}
                className="py-1.5 rounded bg-[#081526] hover:bg-white/12 border border-white/12 text-xs font-semibold cursor-pointer"
              >
                {label}
              </button>
            ))}
          </div>
        </div>

        <div>
          <div className="flex items-center justify-between text-xs mb-1">
            <span className="font-semibold text-sky-100/80">Distância de Visão</span>
            <span className="font-mono text-emerald-300 tabular-nums">{snapshot.renderDistance} chunks</span>
          </div>
          <input
            type="range" min={3} max={8} step={1}
            value={snapshot.renderDistance}
            onChange={(e) => onSetRenderDistance(Number(e.target.value))}
            className="w-full bw-slider"
          />
        </div>

        <OWPauseActions
          onTogglePause={onTogglePause}
          onSave={onSave}
          onTeleportSpawn={onTeleportSpawn}
          onExitToMenu={onExitToMenu}
        />
      </div>
    </div>
  );
};
