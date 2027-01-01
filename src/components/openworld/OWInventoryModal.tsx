import React, { useState } from 'react';
import { Search, X } from 'lucide-react';
import type { OpenWorldSnapshot } from '../../game/openworld/openWorldManager';
import { OWBlock, OW_TOOL_PRESETS, type OWSlotItem } from '../../game/openworld/blocks';
import { sounds } from '../../game/audio/soundManager';
import { OWCraftList } from './OWCraftList';
import { useOWDialog } from './useOWDialog';
import { INVENTORY_CATALOG, INVENTORY_CATEGORIES, matchesInventoryQuery, type InventoryCategory } from './owInventorySearch';

interface OWInventoryModalProps {
  snapshot: OpenWorldSnapshot;
  onCloseInventory: () => void;
  onPickItem: (item: OWSlotItem) => void;
  onSelectSlot: (slot: number) => void;
  onMoveItem?: (from: number, to: number, split?: boolean) => void;
  onEnchant?: () => void;
  onRepair?: () => void;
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
  onMoveItem,
  onEnchant,
  onRepair,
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
  const owned = snapshot.hotbar.concat(snapshot.backpack ?? []).flatMap((item, slot) => item && matchesInventoryQuery(query, item.name, item.id) ? [{ item, slot }] : []);
  const freeSlot = snapshot.backpack?.indexOf(null) ?? -1;
  const selectedItem = snapshot.hotbar[snapshot.selectedSlot];
  const draggableSlot = (slot: number, occupied: boolean) => ({
    draggable: !isCreative && occupied,
    onDragStart: (event: React.DragEvent) => event.dataTransfer.setData('application/x-ow-slot', String(slot)),
    onDragOver: (event: React.DragEvent) => event.preventDefault(),
    onDrop: (event: React.DragEvent) => {
      event.preventDefault();
      const source = event.dataTransfer.getData('application/x-ow-slot');
      if (source) onMoveItem?.(Number(source), slot, event.shiftKey);
    },
  });
  const maxUses = OW_TOOL_PRESETS.find(t => t.id === selectedItem?.id)?.durability;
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
          {!isCreative && invTab === 'items' && (
            <div className="mb-3">
              <div className="grid grid-cols-5 gap-1">
                {['Cabeça', 'Peito', 'Pernas', 'Pés', 'Mão livre'].map((label, index) => {
                  const equipped = snapshot.equipment?.[index];
                  const accepts = index === 4 || selectedItem?.armor === ['head', 'body', 'legs', 'feet'][index];
                  const dest = accepts || !selectedItem ? snapshot.selectedSlot : snapshot.hotbar.concat(snapshot.backpack ?? []).indexOf(null);
                  return (
                    <button type="button" key={label} {...draggableSlot(36 + index, !!equipped)}
                      className="ow-game-button min-w-0 text-[10px] py-1" title={equipped?.name ?? label}
                      onClick={() => equipped ? onMoveItem?.(36 + index, dest) : onMoveItem?.(snapshot.selectedSlot, 36 + index)}>
                      {equipped ? <img className="mx-auto w-6 h-6" draggable={false} style={pixelated} src={equipped.icon} alt={equipped.name} /> :
                        <span className="block h-6 text-base opacity-50">+</span>}
                      {label}
                    </button>
                  );
                })}
              </div>
              {snapshot.chest && <>
                <p className="mt-3 mb-1 text-xs">Baú próximo · toque para trocar com o slot ativo</p>
                <div className="grid grid-cols-9 gap-1">
                  {snapshot.chest.map((item, i) => (
                    <button type="button" key={i} {...draggableSlot(41+i, !!item)}
                      className="ow-game-slot relative aspect-square" aria-label={'Baú ' + (i+1) + ' ' + (item?.name ?? 'vazio')}
                      onClick={() => item ? onMoveItem?.(41+i, snapshot.selectedSlot) : onMoveItem?.(snapshot.selectedSlot, 41+i)}>
                      {item && <img className="mx-auto w-3/4" src={item.icon} alt="" draggable={false} style={pixelated} />}
                      {item && item.count > 1 && <span className="absolute right-1 bottom-0 text-xs">{item.count}</span>}
                    </button>
                  ))}
                </div>
              </>}
              {selectedItem?.tool && !selectedItem.enchanted && (
                <button type="button" className="ow-game-button px-2 py-1 mt-2 text-xs"
                  disabled={!snapshot.stations?.includes(OWBlock.WORKBENCH) || (snapshot.experience ?? 0) < 20}
                  onClick={onEnchant}>Encantar na bancada · 20 XP</button>
              )}
              {maxUses && selectedItem?.durability && selectedItem.durability < maxUses && (
                <button type="button" className="ow-game-button px-2 py-1 mt-2 text-xs"
                  disabled={!snapshot.stations?.includes(OWBlock.WORKBENCH) || (snapshot.experience ?? 0) < 5}
                  onClick={onRepair}>Reparar na bancada · 5 XP</button>
              )}
            </div>
          )}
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
            <>
              <div className="flex items-center justify-between gap-2 mb-2 text-xs">
                <span>Mochila · {snapshot.backpack?.filter(Boolean).length ?? 0}/27 · Toque no item da mochila para trocar com o slot ativo.</span>
                {selectedItem && selectedItem.count > 1 && freeSlot >= 0 && (
                  <button type="button" className="ow-game-button px-2 py-2" onClick={() => onMoveItem?.(snapshot.selectedSlot, 9 + freeSlot, true)}>Dividir</button>
                )}
                {selectedItem && freeSlot >= 0 && (
                  <button type="button" className="ow-game-button px-3 py-2" onClick={() => onSelectSlot(9 + freeSlot)}>Guardar</button>
                )}
              </div>
              <div className="ow-inventory-grid">
                {owned.map(({ item, slot }) => (
                  <button key={slot} {...draggableSlot(slot, true)} type="button" aria-pressed={snapshot.selectedSlot === slot} onClick={() => onSelectSlot(slot)}
                    className="ow-item-button">
                    <span className="ow-game-slot">
                      <img src={item.icon} alt="" className="w-[78%] h-[78%] object-contain" style={pixelated} draggable={false} />
                      <span className="absolute bottom-0 right-1 text-xs font-extrabold [text-shadow:1px_1px_2px_black]">{item.durability !== undefined ? item.durability + ' usos' : '×' + item.count}</span>
                    </span>
                    <span className="ow-game-slot-label">{slot >= 9 ? 'Mochila · ' : ''}{item.name}{item.enchanted ? ' ✦' : ''}</span>
                  </button>
                ))}
              </div>
            </>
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
                {...draggableSlot(slot, !!item)}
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
