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
  showSaved: boolean;
}

export const OWPauseActions: React.FC<OWPauseActionsProps> = ({
  onTogglePause,
  onSave,
  onTeleportSpawn,
  onExitToMenu,
  showSaved,
}) => (
  <div className="space-y-2 pt-1">
    <button
      type="button"
      onClick={() => { sounds.playClick(); onTogglePause(false); }}
      className="ow-game-button ow-game-primary w-full h-11 font-extrabold text-sm cursor-pointer"
    >
      Voltar ao jogo
    </button>
    <div className="grid grid-cols-2 gap-2">
      <button
        type="button"
        onClick={() => { sounds.playClick(); onSave(); }}
        className="ow-game-button h-10 text-xs font-semibold flex items-center justify-center gap-1.5 cursor-pointer"
      >
        <Save className="w-3.5 h-3.5" />
        <span aria-live="polite">{showSaved ? "Mundo salvo" : "Salvar mundo"}</span>
      </button>
      <button
        type="button"
        onClick={() => { sounds.playClick(); onTeleportSpawn(); onTogglePause(false); }}
        className="ow-game-button h-10 text-xs font-semibold flex items-center justify-center gap-1.5 cursor-pointer"
      >
        <Compass className="w-3.5 h-3.5" />
        <span>Ir ao spawn</span>
      </button>
    </div>
    <button
      type="button"
      onClick={() => { sounds.playClick(); onExitToMenu(); }}
      className="ow-game-button ow-game-danger w-full h-10 text-xs font-bold cursor-pointer"
    >
      Salvar e sair para o menu
    </button>
  </div>
);
