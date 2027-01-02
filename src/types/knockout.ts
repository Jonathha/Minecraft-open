import type { KnockoutArenaId } from '../shared/knockoutArenas';

export type KnockoutPhase =
  | 'waiting'
  | 'countdown'
  | 'aiming'
  | 'resolving'
  | 'round_end'
  | 'ended';

export type KnockoutRole = 'fighter' | 'spectator';

export type KnockoutViewPerspective = 'third' | 'first';

export interface KnockoutFighterSnapshot {
  id: string;
  name: string;
  color: number;
  isBot: boolean;
  isSelf?: boolean;
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  facingAngle: number;
  alive: boolean;
  falling: boolean;
  lockedIn: boolean;
  eliminations: number;
  placement: number | null;
  // Strictly populated ONLY during 'resolving' / 'round_end' (never during 'aiming' for opponents!)
  revealedAngle?: number;
  revealedPower?: number;
}

export interface KnockoutSpectatorSnapshot {
  id: string;
  name: string;
  seatIndex: number;
  reason: 'waiting' | 'eliminated' | 'late_join';
  x: number;
  y: number;
  z: number;
  yaw: number;
  moving: boolean;
  sneaking?: boolean;
}

export interface KnockoutSelfAimState {
  angle: number;
  power: number;
  lockedIn: boolean;
}

export interface KnockoutStandingEntry {
  id: string;
  name: string;
  color: number;
  isBot: boolean;
  placement: number;
  eliminations: number;
}

export interface KnockoutRoomSnapshot {
  roomId: string;
  arenaId: KnockoutArenaId;
  phase: KnockoutPhase;
  round: number;
  arenaRadius: number;
  nextArenaRadius: number;
  phaseRemainingMs: number;
  phaseTotalMs: number;
  selfId: string;
  selfRole: KnockoutRole;
  selfAlive: boolean;
  selfEliminations: number;
  selfAim: KnockoutSelfAimState | null;
  lockedCount: number;
  aliveCount: number;
  totalFighters: number;
  winnerId: string | null;
  winnerName: string | null;
  roundEvent: string | null;
  fighters: KnockoutFighterSnapshot[];
  spectators: KnockoutSpectatorSnapshot[];
  standings: KnockoutStandingEntry[];
}

export interface KnockoutAcFlagPayload {
  rule: string;
  reason: string;
  vl: number;
  maxVl: number;
  kicked?: boolean;
  timestamp: number;
  setbackPos?: { x: number; y: number; z: number };
  forcedFall?: boolean;
}

export interface KnockoutClientState {
  active: boolean;
  snapshot: KnockoutRoomSnapshot | null;
  localAngle: number;
  localPower: number;
  localLocked: boolean;
  viewPerspective: KnockoutViewPerspective;
  cameraMode: 'deck' | 'follow';
  followTargetId: string | null;
  acAlert: KnockoutAcFlagPayload | null;
  acAlertUntil: number;
  acHistory: KnockoutAcFlagPayload[];
  terraceSneaking: boolean;
  localArenaRoam: boolean;
  localFlyEnabled: boolean;
  localFlying: boolean;
  localAntiKbEnabled: boolean;
  antiKbStatus: {
    anchored: boolean;
    anchorPos: { x: number; y: number; z: number } | null;
    serverPos: { x: number; y: number; z: number } | null;
    driftMeters: number;
  };
  terraceCoords: { x: number; y: number; z: number; yaw: number; insideServerBounds: boolean };
}
