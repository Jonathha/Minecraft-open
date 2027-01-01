import React from 'react';
import { X } from 'lucide-react';
import { HotbarItem, MapId, ResourceCounts, ShopItem, Team, TeamUpgrade } from '../types/game';
import { ItemShopView } from './ItemShopView';
import { UpgradeShopView } from './UpgradeShopView';

interface ShopModalProps {
  type: 'item_shop' | 'upgrade_shop';
  resources: ResourceCounts;
  hotbar: (HotbarItem | null)[];
  myTeam?: Team;
  mapId?: MapId;
  onClose: () => void;
  onBuyItem: (item: ShopItem) => boolean;
  onBuyUpgrade: (upgrade: TeamUpgrade) => boolean;
}

export const ShopModal: React.FC<ShopModalProps> = ({
  type, resources, mapId, onClose, onBuyItem, onBuyUpgrade
}) => {
  return (
    <div
      onClick={onClose}
      className="fixed inset-0 bg-black/75 backdrop-blur-[2px] z-50 flex items-center justify-center p-2 sm:p-4"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="bg-stone-900 border-2 sm:border-4 border-stone-700 rounded-lg w-full max-w-2xl shadow-2xl flex flex-col max-h-[92dvh] sm:max-h-[85vh] overflow-hidden"
      >
        {/* Header */}
        <div className="shrink-0 flex justify-between items-center gap-3 px-3 sm:px-4 py-2.5 sm:py-3 border-b-2 border-stone-700 bg-stone-800">
          <h2 className="text-base sm:text-lg font-bold text-white tracking-wide">
            {type === 'item_shop' ? 'Loja de Itens' : 'Melhorias de Equipe'}
          </h2>
          <div className="flex items-center gap-2">
            <span className="hidden sm:inline text-[11px] font-mono text-stone-400 bg-stone-900/80 border border-stone-700 rounded px-1.5 py-0.5">
              E / Esc
            </span>
            <button
              type="button"
              onClick={onClose}
              aria-label="Fechar loja"
              className="min-w-[36px] min-h-[36px] flex items-center justify-center p-1 text-stone-400 hover:text-white rounded hover:bg-stone-700 transition cursor-pointer"
            >
              <X size={20} />
            </button>
          </div>
        </div>

        {/* Resources Bar in Shop */}
        <div className="shrink-0 flex flex-wrap items-center gap-x-4 gap-y-1 px-3 sm:px-4 py-2 bg-stone-950/80 text-xs font-bold border-b border-stone-800 tabular-nums">
          <span className="text-stone-300 flex items-center gap-1.5">
            <span className="w-2.5 h-2.5 bg-stone-300 rounded-xs inline-block" />
            Ferro: {resources.iron}
          </span>
          <span className="text-amber-400 flex items-center gap-1.5">
            <span className="w-2.5 h-2.5 bg-amber-400 rounded-xs inline-block" />
            Ouro: {resources.gold}
          </span>
          <span className="text-cyan-400 flex items-center gap-1.5">
            <span className="w-2.5 h-2.5 bg-cyan-400 rounded-xs inline-block" />
            Diamante: {resources.diamond}
          </span>
          <span className="text-emerald-400 flex items-center gap-1.5">
            <span className="w-2.5 h-2.5 bg-emerald-400 rounded-xs inline-block" />
            Esmeralda: {resources.emerald}
          </span>
        </div>

        {/* Views */}
        {type === 'item_shop' ? (
          <ItemShopView resources={resources} mapId={mapId} onBuyItem={onBuyItem} />
        ) : (
          <UpgradeShopView resources={resources} onBuyUpgrade={onBuyUpgrade} />
        )}
      </div>
    </div>
  );
};
