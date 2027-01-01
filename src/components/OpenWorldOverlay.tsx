import React from 'react';
import './openworld/owGamePanels.css';
import type { OpenWorldOverlayProps } from './openworld/owOverlayTypes';
import { OWMobileLookZone } from './openworld/OWMobileLookZone';
import { OWTopHud } from './openworld/OWTopHud';
import { OWHotbar } from './openworld/OWHotbar';
import { OWMobileControls } from './openworld/OWMobileControls';
import { OWInventoryModal } from './openworld/OWInventoryModal';
import { OWPauseModal } from './openworld/OWPauseModal';

function actionLabel(snapshot: OpenWorldOverlayProps['snapshot']) {
  const item = snapshot.hotbar[snapshot.selectedSlot];
  if (!item) return 'Usar';
  if (item.id === 'ow_rod') return 'Pescar';
  if (item.id === 'ow_elixir') return 'Beber';
  return item.kind === 'food' ? 'Comer' : 'Colocar';
}

export const OpenWorldOverlay: React.FC<OpenWorldOverlayProps> = ({
  snapshot,
  debugOpen,
  inventoryOpen,
  pauseOpen,
  isMobile,
  onSelectSlot,
  onCloseInventory,
  onPickItem,
  onMoveItem,
  onEnchant,
  onRepair,
  onCraft,
  onTogglePause,
  onSetMode,
  onSetTime,
  onSetRenderDistance,
  cloudQuality,
  onSetCloudQuality,
  mouseSensitivity,
  onSetMouseSensitivity,
  effectVolume,
  onSetEffectVolume,
  onSave,
  onRespawn,
  onTravel,
  onTeleportSpawn,
  onExitToMenu,
  onMobileMove,
  onMobileJump,
  onMobileSneak,
  onMobileBreakStart,
  onMobileBreakEnd,
  onMobilePlaceStart,
  onMobilePlaceEnd,
  onMobileLook,
  onToggleInventory,
}) => snapshot.health === 0 ? (
  <div className="fixed inset-0 z-40 grid place-items-center bg-red-950/65 p-4 text-center text-white">
    <section role="dialog" aria-modal="true" aria-labelledby="ow-death" className="ow-game-panel p-5 w-full max-w-sm">
      <h2 id="ow-death" className="ow-game-title text-2xl font-bold">Você morreu</h2>
      <p className="mt-2 font-mono text-sm">X {Math.floor(snapshot.x)} · Y {Math.floor(snapshot.y)} · Z {Math.floor(snapshot.z)}</p>
      <p className="mt-2 mb-4 text-sm">Volte a esse local para recuperar os itens que carregava.</p>
      <div className="grid grid-cols-2 gap-2">
        <button type="button" className="ow-game-button ow-game-primary py-2" onClick={onRespawn}>Renascer</button>
        <button type="button" className="ow-game-button py-2" onClick={onExitToMenu}>Salvar e sair</button>
      </div>
    </section>
  </div>
) : (
  <div className="fixed inset-0 z-30 pointer-events-none select-none font-sans">
    {isMobile && !inventoryOpen && !pauseOpen && (
      <OWMobileLookZone onMobileLook={onMobileLook} />
    )}

    {snapshot.underwater && (
      <div className="fixed inset-0 bg-[#0d4d9c]/38 pointer-events-none" />
    )}

    {snapshot.hurtFlash && (
      <div
        className="fixed inset-0 pointer-events-none"
        style={{ boxShadow: 'inset 0 0 90px 28px rgba(220, 38, 38, 0.45)' }}
      />
    )}

    <OWTopHud
      snapshot={snapshot}
      debugOpen={debugOpen}
      pauseOpen={pauseOpen}
      inventoryOpen={inventoryOpen}
      onToggleInventory={onToggleInventory}
      onTogglePause={onTogglePause}
    />

    {!inventoryOpen && !pauseOpen && (
      <div className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 flex items-center justify-center pointer-events-none">
        <div className="w-4 h-[2px] bg-white/85 shadow-[0_0_1px_#000]" />
        <div className="h-4 w-[2px] bg-white/85 absolute shadow-[0_0_1px_#000]" />
      </div>
    )}

    {!inventoryOpen && !pauseOpen && <OWHotbar snapshot={snapshot} onSelectSlot={onSelectSlot} />}

    {isMobile && !inventoryOpen && !pauseOpen && (
      <OWMobileControls
        action={actionLabel(snapshot)}
        onMobileMove={onMobileMove}
        onMobileJump={onMobileJump}
        onMobileSneak={onMobileSneak}
        onMobileBreakStart={onMobileBreakStart}
        onMobileBreakEnd={onMobileBreakEnd}
        onMobilePlaceStart={onMobilePlaceStart}
        onMobilePlaceEnd={onMobilePlaceEnd}
      />
    )}

    {inventoryOpen && (
      <OWInventoryModal
        snapshot={snapshot}
        onCloseInventory={onCloseInventory}
        onPickItem={onPickItem}
        onSelectSlot={onSelectSlot}
        onMoveItem={onMoveItem}
        onEnchant={onEnchant}
        onRepair={onRepair}
        onCraft={onCraft}
      />
    )}

    {pauseOpen && !inventoryOpen && (
      <OWPauseModal
        snapshot={snapshot}
        onTogglePause={onTogglePause}
        onSetMode={onSetMode}
        onSetTime={onSetTime}
        onSetRenderDistance={onSetRenderDistance}
        cloudQuality={cloudQuality}
        onSetCloudQuality={onSetCloudQuality}
        mouseSensitivity={mouseSensitivity}
        onSetMouseSensitivity={onSetMouseSensitivity}
        effectVolume={effectVolume}
        onSetEffectVolume={onSetEffectVolume}
        onSave={onSave}
        onTravel={onTravel}
        onTeleportSpawn={onTeleportSpawn}
        onExitToMenu={onExitToMenu}
      />
    )}
  </div>
);
