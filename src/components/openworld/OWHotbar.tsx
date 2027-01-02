import React from 'react';
import type { OpenWorldSnapshot } from '../../game/openworld/openWorldManager';
import { OW_TOOL_PRESETS } from '../../game/openworld/blocks';
import { GameStatusBars } from '../GameStatusBars';

interface OWHotbarProps {
  snapshot: OpenWorldSnapshot;
  onSelectSlot: (slot: number) => void;
}

const MAX_DURABILITY = new Map<string, number>();
for (const preset of OW_TOOL_PRESETS) {
  if (preset.durability !== undefined) MAX_DURABILITY.set(preset.id, preset.durability);
}

export const OWHotbar: React.FC<OWHotbarProps> = ({ snapshot, onSelectSlot }) => (
  <div className="absolute bottom-3 left-1/2 -translate-x-1/2 flex flex-col items-center gap-1 pointer-events-none">
    {snapshot.mode === 'survival' && (
      <GameStatusBars
        health={snapshot.health}
        armorTier={Math.min(3, snapshot.equipment?.slice(0, 4).filter(Boolean).length ?? 0)}
        xpLevel={Math.floor((snapshot.experience ?? 0) / 20)}
        xpProgress={((snapshot.experience ?? 0) % 20) * 5}
        hunger={snapshot.hunger ?? 20}
      />
    )}

    <div className="relative flex items-center pointer-events-auto">
      <span className="hidden sm:inline text-white/90 text-xs font-mono font-bold mr-1 select-none drop-shadow-[1px_1px_0_#000]">
        [{snapshot.selectedSlot + 1}]
      </span>
      <div
        className="flex items-center bg-[#8f8f8f] p-[2px] border-2 border-black shadow-2xl rounded-[2px]"
        style={{
          borderTopColor: '#c6c6c6',
          borderLeftColor: '#c6c6c6',
          borderRightColor: '#373737',
          borderBottomColor: '#373737',
        }}
      >
        {snapshot.hotbar.map((item, idx) => {
          const isSelected = idx === snapshot.selectedSlot;
          const maxDur = item && item.durability !== undefined ? MAX_DURABILITY.get(item.id) : undefined;
          const durRatio = item && item.durability !== undefined && maxDur && item.durability < maxDur
            ? Math.max(0, Math.min(1, item.durability / maxDur))
            : null;
          const durColor = durRatio !== null
            ? (durRatio > 0.5 ? '#22c55e' : durRatio > 0.25 ? '#eab308' : '#ef4444')
            : undefined;
          return (
            <div key={idx} className="relative">
              <button
                type="button"
                onClick={() => onSelectSlot(idx)}
                className="w-7 h-7 min-[380px]:w-8 min-[380px]:h-8 sm:w-9 sm:h-9 md:w-11 md:h-11 bg-[#8b8b8b] relative flex items-center justify-center cursor-pointer transition-none border-2 active:scale-95"
                style={{
                  borderTopColor: '#373737',
                  borderLeftColor: '#373737',
                  borderRightColor: '#ffffff',
                  borderBottomColor: '#ffffff',
                }}
              >
                {item && item.icon && (
                  <div className="w-full h-full flex items-center justify-center p-1 pointer-events-none">
                    <img
                      src={item.icon}
                      alt={item.name}
                      className="w-full h-full object-contain"
                      style={{ imageRendering: 'pixelated' }}
                      draggable={false}
                    />
                    {item.count > 1 && (
                      <span
                        className="absolute bottom-0.5 right-1 text-xs md:text-sm font-bold text-white select-none leading-none tracking-tighter"
                        style={{ textShadow: '1px 1px 0 #000, -1px -1px 0 #000, 1px -1px 0 #000, -1px 1px 0 #000, 1px 2px 0 #000' }}
                      >
                        {item.count}
                      </span>
                    )}
                    {durRatio !== null && durColor && (
                      <div className="absolute bottom-[3px] left-[4px] right-[4px] h-[3px] bg-black/85 pointer-events-none">
                        <div className="h-full" style={{ width: `${Math.max(4, Math.round(durRatio * 100))}%`, backgroundColor: durColor }} />
                      </div>
                    )}
                  </div>
                )}
              </button>
              {isSelected && (
                <div
                  className="absolute -inset-1 pointer-events-none border-2 z-10"
                  style={{ borderColor: '#ffffff', boxShadow: 'inset 0 0 0 2px #555555, 0 0 0 1px #000000' }}
                />
              )}
            </div>
          );
        })}
      </div>
    </div>

    {snapshot.hotbar[snapshot.selectedSlot] && (
      <div className="text-[11px] font-semibold text-white drop-shadow-[0_1px_2px_rgba(0,0,0,0.9)]">
        {snapshot.hotbar[snapshot.selectedSlot]?.name}
      </div>
    )}
  </div>
);
