import type { OpenWorldSnapshot } from '../../game/openworld/openWorldManager';
import type { OWSlotItem } from '../../game/openworld/blocks';

export type CloudQuality = 'off' | 'fast' | 'fancy';

export interface OpenWorldOverlayProps {
  snapshot: OpenWorldSnapshot;
  debugOpen: boolean;
  inventoryOpen: boolean;
  pauseOpen: boolean;
  isMobile: boolean;
  onSelectSlot: (slot: number) => void;
  onCloseInventory: () => void;
  onPickItem: (item: OWSlotItem) => void;
  onMoveItem?: (from: number, to: number, split?: boolean) => void;
  onEnchant?: () => void;
  onRepair?: () => void;
  onCraft: (recipeId: string) => void;
  onTogglePause: (open: boolean) => void;
  onSetMode: (mode: 'survival' | 'creative') => void;
  onSetTime: (preset: 'morning' | 'noon' | 'sunset' | 'night') => void;
  onSetRenderDistance: (rd: number) => void;
  cloudQuality: CloudQuality;
  onSetCloudQuality: (quality: CloudQuality) => void;
  mouseSensitivity: number;
  onSetMouseSensitivity: (value: number) => void;
  effectVolume: number;
  onSetEffectVolume: (value: number) => void;
  onSave: () => void;
  onRespawn: () => void;
  onTravel?: (region: 'home' | 'frost' | 'geode') => void;
  onTeleportSpawn: () => void;
  onExitToMenu: () => void;
  onMobileMove: (x: number, y: number) => void;
  onMobileLook: (dx: number, dy: number) => void;
  onMobileJump: (active: boolean) => void;
  onMobileSneak: (active: boolean) => void;
  onMobileBreakStart: () => void;
  onMobileBreakEnd: () => void;
  onMobilePlaceStart: () => void;
  onMobilePlaceEnd: () => void;
  onToggleInventory: () => void;
}

export function formatOWTime(t: number): string {
  // 0.0 = 06:00 sunrise, 0.25 = 12:00 noon, 0.5 = 18:00 sunset, 0.75 = 00:00 midnight
  const totalHours = (t * 24 + 6) % 24;
  const h = Math.floor(totalHours);
  const m = Math.floor((totalHours - h) * 60);
  return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`;
}
