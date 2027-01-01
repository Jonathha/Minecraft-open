import React from 'react';
import type { OpenWorldOverlayProps } from './openworld/owOverlayTypes';
import { OWMobileLookZone } from './openworld/OWMobileLookZone';
import { OWTopHud } from './openworld/OWTopHud';
import { OWHotbar } from './openworld/OWHotbar';
import { OWMobileControls } from './openworld/OWMobileControls';
import { OWInventoryModal } from './openworld/OWInventoryModal';
import { OWPauseModal } from './openworld/OWPauseModal';

export const OpenWorldOverlay: React.FC<OpenWorldOverlayProps> = ({
  snapshot,
  debugOpen,
  inventoryOpen,
  pauseOpen,
  isMobile,
  onSelectSlot,
  onCloseInventory,
  onPickItem,
  onCraft,
  onTogglePause,
  onSetMode,
  onSetTime,
  onSetRenderDistance,
  onSave,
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
}) => (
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
      onToggleInventory={onToggleInventory}
      onTogglePause={onTogglePause}
    />

    {!inventoryOpen && !pauseOpen && (
      <div className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 flex items-center justify-center pointer-events-none">
        <div className="w-4 h-[2px] bg-white/85 shadow-[0_0_1px_#000]" />
        <div className="h-4 w-[2px] bg-white/85 absolute shadow-[0_0_1px_#000]" />
      </div>
    )}

    <OWHotbar snapshot={snapshot} onSelectSlot={onSelectSlot} />

    {isMobile && !inventoryOpen && !pauseOpen && (
      <OWMobileControls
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
        onCraft={onCraft}
      />
    )}

    {pauseOpen && (
      <OWPauseModal
        snapshot={snapshot}
        onTogglePause={onTogglePause}
        onSetMode={onSetMode}
        onSetTime={onSetTime}
        onSetRenderDistance={onSetRenderDistance}
        onSave={onSave}
        onTeleportSpawn={onTeleportSpawn}
        onExitToMenu={onExitToMenu}
      />
    )}
  </div>
);
