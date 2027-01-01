import React, { useState } from 'react';
import { Search, X } from 'lucide-react';
import type { OpenWorldSnapshot } from '../../game/openworld/openWorldManager';
import type { OWSlotItem } from '../../game/openworld/blocks';
import { sounds } from '../../game/audio/soundManager';
import { OWCraftList } from './OWCraftList';
import { useOWDialog } from './useOWDialog';
import { INVENTORY_CATALOG, INVENTORY_CATEGORIES, matchesInventoryQuery, type InventoryCategory } from './owInventorySearch';

interface OWInventoryModalProps {
  snapshot: OpenWorldSnapshot;
  onCloseInventory: () => void;
  onPickItem: (item: OWSlotItem) => void;
  onSelectSlot: (slot: number) => void;
  onCraft: (recipeId: string) => void;
}

const pixelated = { imageRendering: 'pixelated' as const };
const CATEGORY_ICONS: Record<InventoryCategory | 'all', string> = {
  all: '/textures/items/compass.png',
  construction: '/textures/openworld/blocks/stone_bricks.png',
  nature: '/textures/openworld/blocks/grass_block_side.png',
  ores: '/textures/openworld/blocks/diamond_ore.png',
  utility: '/textures/openworld/blocks/crafting_table_front.png',
  tools: '/textures/items/pickaxeDiamond.png',
  food: '/textures/items/bread.png',
};

export const OWInventoryModal: React.FC<OWInventoryModalProps> = ({
  snapshot,
  onCloseInventory,
  onPickItem,
  onSelectSlot,
  onCraft,
}) => {
  const { dialogRef, trapTab } = useOWDialog();
  const isCreative = snapshot.mode === 'creative';
  const [invTab, setInvTab] = useState<'items' | 'craft'>('items');
  const [query, setQuery] = useState('');
  const [category, setCategory] = useState<InventoryCategory | 'all'>('all');
  const catalog = INVENTORY_CATALOG.filter((entry) =>
    (category === 'all' || category === entry.category) && matchesInventoryQuery(query, ...entry.searchKeys),
  );
  const owned = snapshot.hotbar.flatMap((item, slot) => item && matchesInventoryQuery(query, item.name, item.id) ? [{ item, slot }] : []);
  const selectedItem = snapshot.hotbar[snapshot.selectedSlot];
  const changeTab = (tab: typeof invTab) => {
    setInvTab(tab);
    setQuery('');
    setCategory('all');
  };
  const tabClass = 'ow-game-button flex-1 min-w-0 px-3 py-2 [@media(max-height:450px)]:py-1 text-sm font-bold cursor-pointer whitespace-nowrap';

  return (
    <div
      className="fixed inset-0 z-40 flex items-center justify-center bg-black/65 p-2 sm:p-4 pointer-events-auto"
      onKeyDown={(e) => {
        if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); onCloseInventory(); }
        else trapTab(e);
      }}
    >
      <section
        ref={dialogRef}
        tabIndex={-1}
        role="dialog"
        aria-modal="true"
        aria-label="Inventário"
        className="w-full max-w-[760px] max-h-[calc(100dvh-1rem)] sm:max-h-[86dvh] flex flex-col ow-game-panel overflow-hidden outline-none"
      >
        <header className="ow-game-header flex shrink-0 items-center justify-between px-3 sm:px-5 py-3 [@media(max-height:450px)]:py-1.5">
          <div className="min-w-0">
            <h2 className="ow-game-title font-display text-2xl font-extrabold leading-none">Inventário</h2>
            <p className="mt-1 text-[11px] text-white/55">{isCreative ? 'Criativo' : 'Sobrevivência'}</p>
          </div>
          <button type="button" onClick={onCloseInventory} aria-label="Fechar inventário" className="ow-game-button w-9 h-9 flex items-center justify-center cursor-pointer">
            <X className="w-5 h-5" />
          </button>
        </header>

        <div className="ow-game-tabs shrink-0 flex">
          <button type="button" aria-pressed={invTab === 'items'} onClick={() => changeTab('items')} className={tabClass}>
            {isCreative ? 'Blocos e itens' : 'Meus itens'}
          </button>
          <button type="button" aria-pressed={invTab === 'craft'} onClick={() => changeTab('craft')} className={tabClass}>
            Criar itens
          </button>
        </div>

        <div className="shrink-0 px-3 sm:px-5 pt-3 pb-2 border-b-2 border-[#22261e] [@media(max-height:450px)]:pt-1.5 [@media(max-height:450px)]:pb-1.5">
          <div className="relative flex items-center">
            <Search aria-hidden="true" className="absolute left-3 w-4 h-4 text-white/50 pointer-events-none" />
            <input
              type="search"
              aria-label={invTab === 'craft' ? 'Buscar receitas' : 'Buscar itens'}
              placeholder={invTab === 'craft' ? 'Buscar por receita ou material…' : 'Buscar por nome…'}
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              className="ow-game-search w-full h-10 pl-9 pr-9 placeholder:text-white/50 text-base select-text"
            />
            {query && (
              <button type="button" onClick={() => setQuery('')} aria-label="Limpar busca" className="ow-game-button absolute right-1 w-8 h-8 flex items-center justify-center cursor-pointer">
                <X className="w-4 h-4" />
              </button>
            )}
          </div>
          {isCreative && invTab === 'items' && (
            <div className="flex flex-nowrap overflow-x-auto gap-1 pb-1 mt-2.5 [@media(max-height:450px)]:mt-1" aria-label="Categorias de itens">
              {[{ id: 'all' as const, label: 'Todos' }, ...INVENTORY_CATEGORIES].map(({ id, label }) => (
                <button
                  key={id}
                  type="button"
                  aria-pressed={category === id}
                  onClick={() => setCategory(id)}
                  className="ow-game-button ow-game-category px-2 py-1.5 flex items-center justify-center gap-1.5 text-[11px] font-bold cursor-pointer"
                >
                  <img src={CATEGORY_ICONS[id]} alt="" className="w-5 h-5 [image-rendering:pixelated] shrink-0" draggable={false} />
                  {label}
                </button>
              ))}
            </div>
          )}
        </div>

        <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-3 sm:px-5 py-3" aria-live="polite">
          {invTab === 'craft' ? (
            <OWCraftList snapshot={snapshot} onCraft={onCraft} query={query} />
          ) : isCreative ? (
            <>
              <p className="text-xs font-semibold text-white/60 mb-2">{catalog.length} {catalog.length === 1 ? 'item' : 'itens'}</p>
              {catalog.length === 0 ? (
                <p className="py-8 text-center text-sm text-white/65">Nenhum item encontrado.</p>
              ) : (
                <div className="ow-inventory-grid">
                  {catalog.map(({ item }) => (
                    <button
                      key={item.id}
                      type="button"
                      title={item.name}
                      aria-label={item.name}
                      onClick={() => { sounds.playClick(); onPickItem({ ...item }); }}
                      className="ow-item-button"
                    >
                      <span className="ow-game-slot"><img src={item.icon} alt="" className="w-[78%] h-[78%] object-contain" style={pixelated} draggable={false} /></span>
                      <span className="ow-game-slot-label">{item.name}</span>
                    </button>
                  ))}
                </div>
              )}
            </>
          ) : owned.length > 0 ? (
            <div className="ow-inventory-grid">
              {owned.map(({ item, slot }) => (
                <button key={slot} type="button" aria-pressed={snapshot.selectedSlot === slot} onClick={() => onSelectSlot(slot)}
                  className="ow-item-button">
                  <span className="ow-game-slot">
                    <img src={item.icon} alt="" className="w-[78%] h-[78%] object-contain" style={pixelated} draggable={false} />
                    <span className="absolute bottom-0 right-1 text-xs font-extrabold [text-shadow:1px_1px_2px_black]">×{item.count}</span>
                  </span>
                  <span className="ow-game-slot-label">{item.name}</span>
                </button>
              ))}
            </div>
          ) : (
            <p className="py-8 text-center text-sm text-white/65">{query.trim() ? 'Nenhum item encontrado.' : 'Seu inventário está vazio.'}</p>
          )}
        </div>

        <footer className="ow-inventory-footer shrink-0 px-3 sm:px-5 py-2.5 [@media(max-height:450px)]:py-1">
          <div className="flex items-center justify-between mb-2 gap-2 text-[11px]">
            <span className="font-semibold">Barra rápida · slot {snapshot.selectedSlot + 1}</span>
            <span className="truncate text-white/55" title={selectedItem?.name}>{selectedItem?.name ?? 'Vazio'}</span>
          </div>
          <div className="mx-auto grid grid-cols-9 gap-1 max-w-[500px] [@media(max-height:450px)]:max-w-[340px]">
            {snapshot.hotbar.map((item, slot) => (
              <button
                key={slot}
                type="button"
                onClick={() => onSelectSlot(slot)}
                aria-label={`Slot ${slot + 1}: ${item?.name ?? 'vazio'}`}
                aria-pressed={slot === snapshot.selectedSlot}
                className="ow-game-slot relative min-w-0 aspect-square max-h-12 flex items-center justify-center cursor-pointer"
              >
                {item && <img src={item.icon} alt="" className="w-3/4 h-3/4 object-contain" style={pixelated} draggable={false} />}
                {item && item.count > 1 && <span className="absolute bottom-0 right-0.5 font-bold text-[10px] [text-shadow:1px_1px_2px_black]">{item.count}</span>}
              </button>
            ))}
          </div>
        </footer>
      </section>
    </div>
  );
};
