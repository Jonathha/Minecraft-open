import React, { useState } from 'react';
import { ResourceCounts, TeamUpgrade } from '../types/game';
import { TEAM_UPGRADES } from '../game/shops/shopData';

interface UpgradeShopViewProps {
  resources: ResourceCounts;
  onBuyUpgrade: (upgrade: TeamUpgrade) => boolean;
}

const COST_META: Record<keyof ResourceCounts, { label: string; colorClass: string }> = {
  iron: { label: 'Ferro', colorClass: 'text-stone-300' },
  gold: { label: 'Ouro', colorClass: 'text-amber-400' },
  diamond: { label: 'Diamante', colorClass: 'text-cyan-400' },
  emerald: { label: 'Esmeralda', colorClass: 'text-emerald-400' },
};

export function UpgradeShopView({ resources, onBuyUpgrade }: UpgradeShopViewProps) {
  const [upgrades, setUpgrades] = useState<TeamUpgrade[]>(TEAM_UPGRADES);

  const buyUpgrade = (upgrade: TeamUpgrade) => {
    const success = onBuyUpgrade(upgrade);
    if (success) {
      setUpgrades([...upgrades]);
    }
  };

  return (
    <div className="p-3 sm:p-4 grid grid-cols-1 gap-2.5 sm:gap-3 overflow-y-auto flex-1 min-h-0 content-start">
      {upgrades.map(up => {
        const canAfford = resources[up.costType] >= up.costAmount && up.level < up.maxLevel;
        const isMax = up.level >= up.maxLevel;
        const costMeta = COST_META[up.costType];
        return (
          <div
            key={up.id}
            className="flex justify-between items-center gap-3 p-3 rounded bg-stone-800/80 border border-stone-700"
          >
            <div className="min-w-0">
              <div className="font-bold text-sm text-stone-100 flex flex-wrap items-center gap-1.5 sm:gap-2">
                <span>{up.name}</span>
                <span className="text-xs px-2 py-0.5 rounded bg-stone-700 text-stone-300 font-mono whitespace-nowrap">
                  Nível {up.level}/{up.maxLevel}
                </span>
              </div>
              <div className="text-xs text-stone-400 mt-0.5">{up.description}</div>
              <div className="text-xs mt-1 font-semibold tabular-nums">
                {isMax ? (
                  <span className="text-emerald-400">Máximo Atingido</span>
                ) : (
                  <span className="text-stone-400">
                    Custo:{' '}
                    <span className={costMeta.colorClass}>
                      {up.costAmount} {costMeta.label}
                    </span>
                  </span>
                )}
              </div>
            </div>
            <button
              type="button"
              onClick={() => buyUpgrade(up)}
              disabled={!canAfford}
              className={`shrink-0 px-3.5 sm:px-4 py-2 rounded text-xs font-bold transition ${
                canAfford
                  ? 'bg-emerald-600 hover:bg-emerald-500 text-white cursor-pointer active:scale-95'
                  : 'bg-stone-700 text-stone-500 cursor-not-allowed'
              }`}
            >
              {isMax ? 'Completo' : 'Melhorar'}
            </button>
          </div>
        );
      })}
    </div>
  );
}
