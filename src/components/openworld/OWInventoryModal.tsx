import React, { useState } from 'react';
import { X } from 'lucide-react';
import type { OpenWorldSnapshot } from '../../game/openworld/openWorldManager';
import {
  OW_BLOCK_META,
  OW_PALETTE_BLOCKS,
  OW_TOOL_PRESETS,
  createBlockSlot,
  type OWSlotItem,
} from '../../game/openworld/blocks';
import { sounds } from '../../game/audio/soundManager';
import { OWCraftList } from './OWCraftList';

interface OWInventoryModalProps {
  snapshot: OpenWorldSnapshot;
  onCloseInventory: () => void;
  onPickItem: (item: OWSlotItem) => void;
  onCraft: (recipeId: string) => void;
}

export const OWInventoryModal: React.FC<OWInventoryModalProps> = ({
  snapshot,
  onCloseInventory,
  onPickItem,
  onCraft,
}) => {
  const isCreative = snapshot.mode === 'creative';
  const [invTab, setInvTab] = useState<'blocks' | 'craft'>(() => (isCreative ? 'blocks' : 'craft'));

  React.useEffect(() => {
    if (!isCreative && invTab === 'blocks') {
      setInvTab('craft');
    }
  }, [isCreative, invTab]);

  return (
    <div className="fixed inset-0 z-40 flex items-center justify-center bg-black/55 p-4 pointer-events-auto">
      <div className="w-full max-w-[560px] max-h-[82vh] flex flex-col rounded-xl bg-[#0e2138] border border-white/18 text-white shadow-2xl overflow-hidden">
        <div className="flex items-center justify-between px-4 py-3 border-b border-white/12">
          <div className="flex items-center gap-1 p-1 bg-[#081526] rounded-lg border border-white/10">
            {isCreative && (
              <button
                type="button"
                onClick={() => setInvTab('blocks')}
                className={`px-3 py-1.5 rounded-md text-xs font-semibold cursor-pointer ${
                  invTab === 'blocks' ? 'bg-emerald-400 text-[#05231b]' : 'text-sky-100/75 hover:text-white'
                }`}
              >
                Blocos e Itens
              </button>
            )}
            <button
              type="button"
              onClick={() => setInvTab('craft')}
              className={`px-3 py-1.5 rounded-md text-xs font-semibold cursor-pointer ${
                invTab === 'craft' ? 'bg-emerald-400 text-[#05231b]' : 'text-sky-100/75 hover:text-white'
              }`}
            >
              Criar (Crafting)
            </button>
          </div>
          <button
            type="button"
            onClick={onCloseInventory}
            aria-label="Fechar inventário"
            className="w-8 h-8 rounded hover:bg-white/10 flex items-center justify-center cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-4 overflow-y-auto">
          {isCreative && invTab === 'blocks' ? (
            <div className="space-y-4">
              <div>
                <div className="text-xs font-semibold text-sky-100/75 mb-2">
                  Ferramentas e Comida (clique para equipar no slot {snapshot.selectedSlot + 1})
                </div>
                <div className="grid grid-cols-4 sm:grid-cols-7 gap-2">
                  {OW_TOOL_PRESETS.map((tool) => (
                    <button
                      key={tool.id}
                      type="button"
                      title={tool.name}
                      onClick={() => {
                        sounds.playClick();
                        onPickItem({ ...tool });
                      }}
                      className="h-12 rounded-lg bg-[#081526] hover:bg-white/12 border border-white/12 flex items-center justify-center cursor-pointer"
                    >
                      <img src={tool.icon} alt={tool.name} className="w-7 h-7 object-contain" style={{ imageRendering: 'pixelated' }} />
                    </button>
                  ))}
                </div>
              </div>

              <div>
                <div className="text-xs font-semibold text-sky-100/75 mb-2">
                  Blocos ({OW_PALETTE_BLOCKS.length})
                </div>
                <div className="grid grid-cols-5 sm:grid-cols-8 gap-2">
                  {OW_PALETTE_BLOCKS.map((bid) => {
                    const meta = OW_BLOCK_META[bid];
                    return (
                      <button
                        key={bid}
                        type="button"
                        title={meta.name}
                        onClick={() => {
                          sounds.playClick();
                          onPickItem(createBlockSlot(bid, 64));
                        }}
                        className="h-12 rounded-lg bg-[#081526] hover:bg-white/12 border border-white/12 flex items-center justify-center cursor-pointer"
                      >
                        <img src={meta.icon} alt={meta.name} className="w-7 h-7 object-contain" style={{ imageRendering: 'pixelated' }} />
                      </button>
                    );
                  })}
                </div>
              </div>
            </div>
          ) : (
            <OWCraftList snapshot={snapshot} onCraft={onCraft} />
          )}
        </div>
      </div>
    </div>
  );
};
