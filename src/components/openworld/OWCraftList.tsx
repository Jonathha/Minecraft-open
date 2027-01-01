import React from 'react';
import type { OpenWorldSnapshot } from '../../game/openworld/openWorldManager';
import { OW_BLOCK_META, OW_CRAFT_RECIPES } from '../../game/openworld/blocks';

interface OWCraftListProps {
  snapshot: OpenWorldSnapshot;
  onCraft: (recipeId: string) => void;
}

export const OWCraftList: React.FC<OWCraftListProps> = ({ snapshot, onCraft }) => (
  <div className="space-y-2">
    {OW_CRAFT_RECIPES.map((rec) => {
      const outMeta = OW_BLOCK_META[rec.output];
      const can =
        snapshot.mode === 'creative' ||
        rec.inputs.every((inp) => {
          const have = snapshot.hotbar.reduce(
            (acc, s) => acc + (s && s.kind === 'block' && s.blockId === inp.block ? s.count : 0),
            0
          );
          return have >= inp.count;
        });
      return (
        <div
          key={rec.id}
          className="flex items-center justify-between gap-3 p-2.5 rounded-lg bg-[#081526] border border-white/10"
        >
          <div className="flex items-center gap-3 min-w-0">
            <img
              src={outMeta.icon}
              alt={rec.label}
              className="w-8 h-8 object-contain shrink-0"
              style={{ imageRendering: 'pixelated' }}
            />
            <div className="min-w-0">
              <div className="text-xs font-bold text-white truncate">
                {rec.label} ×{rec.outputCount}
              </div>
              <div className="text-[11px] text-sky-100/65 truncate">
                Requer: {rec.inputs.map((inp) => `${inp.count}× ${OW_BLOCK_META[inp.block].name}`).join(', ')}
              </div>
            </div>
          </div>
          <button
            type="button"
            disabled={!can}
            onClick={() => onCraft(rec.id)}
            className={`px-3 py-1.5 rounded-md text-xs font-bold shrink-0 ${
              can
                ? 'bg-emerald-400 hover:bg-emerald-300 text-[#05231b] cursor-pointer'
                : 'bg-white/10 text-white/35 cursor-not-allowed'
            }`}
          >
            Criar
          </button>
        </div>
      );
    })}
  </div>
);
