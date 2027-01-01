import React from 'react';
import type { OpenWorldSnapshot } from '../../game/openworld/openWorldManager';
import { OW_BLOCK_META, OW_CRAFT_RECIPES } from '../../game/openworld/blocks';
import { matchesInventoryQuery } from './owInventorySearch';
import { canCraftRecipe, countBlockInHotbar } from '../../game/openworld/manager/owInventory';

interface OWCraftListProps {
  snapshot: OpenWorldSnapshot;
  onCraft: (recipeId: string) => void;
  query: string;
}

export const OWCraftList: React.FC<OWCraftListProps> = ({ snapshot, onCraft, query }) => {
  const recipes = OW_CRAFT_RECIPES.filter((rec) => matchesInventoryQuery(
    query, rec.label, rec.id, ...rec.inputs.map((input) => OW_BLOCK_META[input.block].name)
  ));
  return (
  <div className="space-y-2">
    {recipes.length === 0 && <p className="py-8 text-center text-sm text-white/65">Nenhuma receita encontrada.</p>}
    {recipes.map((rec) => {
      const outMeta = OW_BLOCK_META[rec.output];
      const hasInputs = snapshot.mode === 'creative' || rec.inputs.every((inp) => countBlockInHotbar(snapshot.hotbar, inp.block) >= inp.count);
      const can = canCraftRecipe(snapshot.hotbar, snapshot.mode, rec);
      return (
        <div
          key={rec.id}
          className="flex items-center justify-between gap-3 p-2.5 ow-settings-group"
        >
          <div className="flex items-center gap-3 min-w-0">
            <img
              src={outMeta.icon}
              alt={rec.label}
              className="w-8 h-8 object-contain shrink-0"
              style={{ imageRendering: 'pixelated' }}
            />
            <div className="min-w-0">
              <div className="text-xs font-bold text-white">
                {rec.label} ×{rec.outputCount}
              </div>
              <div className="text-[11px] text-sky-100/65 break-words">
                Requer: {rec.inputs.map((inp) => `${inp.count}× ${OW_BLOCK_META[inp.block].name}`).join(', ')}
              </div>
              {!can && hasInputs && <div className="text-[11px] text-amber-200">Sem espaço na barra rápida</div>}
            </div>
          </div>
          <button
            type="button"
            disabled={!can}
            onClick={() => onCraft(rec.id)}
            className="ow-game-button ow-game-primary px-3 py-1.5 text-xs font-bold shrink-0 cursor-pointer"
          >
            Criar
          </button>
        </div>
      );
    })}
  </div>
  );
};
