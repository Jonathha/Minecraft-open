/**
 * Pause Menu Action Buttons for Open World
 */

import React from 'react';
import { Compass, Save } from 'lucide-react';
import { sounds } from '../../game/audio/soundManager';

interface OWPauseActionsProps {
  onTogglePause: (open: boolean) => void;
  onSave: () => void;
  onTeleportSpawn: () => void;
  onExitToMenu: () => void;
}

export const OWPauseActions: React.FC<OWPauseActionsProps> = ({
  onTogglePause,
  onSave,
  onTeleportSpawn,
  onExitToMenu,
}) => (
  <div className="space-y-2 pt-1">
    <button
      type="button"
      onClick={() => { sounds.playClick(); onTogglePause(false); }}
      className="w-full h-11 rounded-lg bg-emerald-400 hover:bg-emerald-300 text-[#05231b] font-extrabold text-sm cursor-pointer"
    >
      Voltar ao Jogo
    </button>
    <div className="grid grid-cols-2 gap-2">
      <button
        type="button"
        onClick={() => { sounds.playClick(); onSave(); }}
        className="h-10 rounded-lg bg-[#081526] hover:bg-white/12 border border-white/15 text-xs font-semibold flex items-center justify-center gap-1.5 cursor-pointer"
      >
        <Save className="w-3.5 h-3.5" />
        <span>Salvar Mundo</span>
      </button>
      <button
        type="button"
        onClick={() => { sounds.playClick(); onTeleportSpawn(); onTogglePause(false); }}
        className="h-10 rounded-lg bg-[#081526] hover:bg-white/12 border border-white/15 text-xs font-semibold flex items-center justify-center gap-1.5 cursor-pointer"
      >
        <Compass className="w-3.5 h-3.5" />
        <span>Ir p/ Spawn</span>
      </button>
    </div>
    <button
      type="button"
      onClick={() => { sounds.playClick(); onExitToMenu(); }}
      className="w-full h-10 rounded-lg bg-rose-500/20 hover:bg-rose-500/32 border border-rose-400/40 text-rose-100 text-xs font-bold cursor-pointer"
    >
      Salvar e Sair para o Menu
    </button>
  </div>
);
