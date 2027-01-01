import React from 'react';
import { Ghost, Rocket, Video } from 'lucide-react';
import { AntiCheatMovementFly } from './AntiCheatMovementFly';
import { AntiCheatMovementSpeed } from './AntiCheatMovementSpeed';
import { AntiCheatMovementSlider } from './AntiCheatMovementSlider';

interface AntiCheatMovementSectionProps {
  flyEnabled: boolean;
  freeCamEnabled: boolean;
  noclipEnabled: boolean;
  speedEnabled: boolean;
  speedValue: number;
  onToggleFly: () => void;
  onToggleFreeCam: () => void;
  onToggleNoclip: () => void;
  onToggleSpeed: () => void;
  onSpeedChange: (val: number) => void;
}

export function AntiCheatMovementSection({
  flyEnabled,
  freeCamEnabled,
  noclipEnabled,
  speedEnabled,
  speedValue,
  onToggleFly,
  onToggleFreeCam,
  onToggleNoclip,
  onToggleSpeed,
  onSpeedChange,
}: AntiCheatMovementSectionProps) {
  return (
    <div className="p-2.5 bg-neutral-900/90 rounded-lg border border-neutral-800 space-y-2">
      <div className="flex items-center justify-between text-[11px] font-semibold text-neutral-300 border-b border-neutral-800 pb-1">
        <span className="flex items-center gap-1.5 text-amber-400">
          <Rocket className="w-3.5 h-3.5" />
          <span>Movimento, Fly & FreeCam</span>
        </span>
      </div>

      <button
        id="btn-toggle-freecam"
        onClick={onToggleFreeCam}
        className={`w-full flex items-center justify-between px-2.5 py-1.5 rounded border transition-colors ${
          freeCamEnabled
            ? 'bg-sky-950/70 border-sky-500/80 text-sky-200'
            : 'bg-neutral-800/70 border-neutral-700/60 text-neutral-300 hover:bg-neutral-700'
        }`}
      >
        <div className="flex flex-col text-left">
          <span className="flex items-center gap-1.5 font-medium text-xs">
            <Video className="w-3.5 h-3.5 text-sky-400" />
            FreeCam (Visual) [ Tecla V ]
          </span>
          <span className="text-[9.5px] text-neutral-400">
            {freeCamEnabled
              ? 'Voando só no visual • Clique ou aperte [V] para sair'
              : 'Voe livremente no visual e tente interagir'}
          </span>
        </div>
        <span className="font-mono text-[10px] font-semibold px-1.5 py-0.5 rounded bg-neutral-900/80">
          {freeCamEnabled ? 'LIGADO' : 'DESLIGADO'}
        </span>
      </button>

      <button
        id="btn-toggle-noclip"
        onClick={onToggleNoclip}
        className={`w-full flex items-center justify-between px-2.5 py-1.5 rounded border transition-colors ${
          noclipEnabled
            ? 'bg-purple-950/70 border-purple-500/80 text-purple-200'
            : 'bg-neutral-800/70 border-neutral-700/60 text-neutral-300 hover:bg-neutral-700'
        }`}
      >
        <div className="flex flex-col text-left">
          <span className="flex items-center gap-1.5 font-medium text-xs">
            <Ghost className="w-3.5 h-3.5 text-purple-400" />
            Noclip (Paredes) [ Tecla N ]
          </span>
          <span className="text-[9.5px] text-neutral-400">
            {noclipEnabled
              ? 'Atravessando paredes • Chão sólido • [N] para sair'
              : 'Atravessa apenas paredes (nunca o chão)'}
          </span>
        </div>
        <span className="font-mono text-[10px] font-semibold px-1.5 py-0.5 rounded bg-neutral-900/80">
          {noclipEnabled ? 'LIGADO' : 'DESLIGADO'}
        </span>
      </button>

      <AntiCheatMovementFly
        flyEnabled={flyEnabled}
        onToggleFly={onToggleFly}
      />

      <AntiCheatMovementSpeed
        speedEnabled={speedEnabled}
        speedValue={speedValue}
        onToggleSpeed={onToggleSpeed}
      />

      <AntiCheatMovementSlider
        speedValue={speedValue}
        onSpeedChange={onSpeedChange}
      />
    </div>
  );
}
