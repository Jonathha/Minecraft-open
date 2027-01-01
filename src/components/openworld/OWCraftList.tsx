import React from 'react';
import type { OpenWorldSnapshot } from '../../game/openworld/openWorldManager';
import { OWBlock, OW_BLOCK_META, OW_CRAFT_RECIPES } from '../../game/openworld/blocks';
import { matchesInventoryQuery } from './owInventorySearch';
import { canCraftRecipe, countBlockInHotbar } from '../../game/openworld/manager/owInventory';

interface OWCraftListProps {
  snapshot: OpenWorldSnapshot;
  onCraft: (recipeId: string) => void;
  query: string;
}

export const OWCraftList: React.FC<OWCraftListProps> = ({ snapshot, onCraft, query }) => {
  const slots = snapshot.mode === 'creative' ? snapshot.hotbar : snapshot.hotbar.concat(snapshot.backpack ?? []);
  const [manual, setManual] = React.useState(false);
  const [grid, setGrid] = React.useState<(OWBlock | 'planks')[]>([]);
  const side = snapshot.stations?.includes(OWBlock.WORKBENCH) ? 3 : 2;
  const materials = new Set<OWBlock | 'planks'>();
  for (const slot of slots) {
    if (slot?.blockId) materials.add(countBlockInHotbar([slot], 'planks') ? 'planks' : slot.blockId);
  }
  const manualMode = manual && snapshot.mode === 'survival';
  const recipes = OW_CRAFT_RECIPES.filter((rec) => (!manualMode || (
    grid.length === rec.inputs.reduce((sum, input) => sum + input.count, 0) &&
    rec.inputs.every(input => grid.filter(id => id === input.block).length === input.count)
  )) && matchesInventoryQuery(
    query, rec.label, rec.id, ...rec.inputs.map((input) => input.block === 'planks' ? 'Tábuas de qualquer madeira' : OW_BLOCK_META[input.block].name)
  ));
  return (
  <div className="space-y-2">
    {snapshot.mode === 'survival' && (
      <div className="flex gap-2 items-center text-xs">
        <button type="button" className="ow-game-button px-3 py-2" aria-pressed={manualMode}
          onClick={() => { setManual(!manual); setGrid([]); }}>
          {manualMode ? 'Ver receitas' : 'Montar na grade ' + side + '×' + side}
        </button>
        {manualMode && <button type="button" className="ow-game-button px-3 py-2" onClick={() => setGrid([])}>Limpar</button>}
      </div>
    )}
    {manualMode && (
      <div className="flex gap-3 items-start">
        <div className="grid gap-1 shrink-0" style={{gridTemplateColumns: 'repeat(' + side + ', 36px)'}}>
          {Array.from({length: side * side}, (_, i) => {
            const id = grid[i];
            const meta = OW_BLOCK_META[id === 'planks' ? OWBlock.OAK_PLANKS : id];
            return <button key={i} type="button" disabled={!meta} className="ow-game-slot h-9"
              aria-label={meta ? 'Retirar ' + meta.name : 'Espaço livre'}
              onClick={() => setGrid(grid.filter((_, index) => i !== index))}>
              {meta && <img src={meta.icon} alt="" className="mx-auto w-6 h-6 [image-rendering:pixelated]" />}
            </button>;
          })}
        </div>
        <div className="min-w-0">
          <p className="mb-2 text-xs">Toque nos materiais para adicionar. A ordem é livre. Os itens só são usados ao criar.</p>
          <div className="flex gap-1 flex-wrap">
            {Array.from(materials, id => {
              const meta = OW_BLOCK_META[id === 'planks' ? OWBlock.OAK_PLANKS : id];
              const remaining = countBlockInHotbar(slots, id) - grid.filter(b => b === id).length;
              const label = id === 'planks' ? 'Tábuas' : meta.name;
              return <button type="button" key={id} title={label} aria-label={'Adicionar ' + label}
                className="ow-game-button flex items-center gap-1 px-1 py-1 text-xs"
                disabled={remaining <= 0 || grid.length >= side * side}
                onClick={() => setGrid([...grid, id])}>
                <img src={meta.icon} alt="" className="w-6 h-6 [image-rendering:pixelated]" />{remaining}
              </button>;
            })}
          </div>
        </div>
      </div>
    )}
    {recipes.length === 0 && (!manualMode || grid.length > 0) && <p className="py-3 text-center text-sm text-white/65">Nenhuma receita encontrada.</p>}
    {recipes.map((rec) => {
      const outMeta = typeof rec.output === 'number' ? OW_BLOCK_META[rec.output] : rec.output;
      const hasInputs = snapshot.mode === 'creative' || rec.inputs.every((inp) => countBlockInHotbar(slots, inp.block) >= inp.count);
      const missing = snapshot.mode === 'survival' && rec.station && !snapshot.stations?.includes(rec.station);
      const can = !missing && canCraftRecipe(slots, snapshot.mode, rec);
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
                Requer: {rec.inputs.map((inp) => `${inp.count}× ${inp.block === 'planks' ? 'Tábuas de qualquer madeira' : OW_BLOCK_META[inp.block].name}`).join(', ')}
              </div>
              {missing && rec.station && <div className="text-[11px] text-amber-200">Aproxime-se de {OW_BLOCK_META[rec.station].name}</div>}
              {!missing && !can && hasInputs && <div className="text-[11px] text-amber-200">Sem espaço no inventário</div>}
            </div>
          </div>
          <button
            type="button"
            disabled={!can}
            onClick={() => { onCraft(rec.id); if (manualMode) setGrid([]); }}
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
