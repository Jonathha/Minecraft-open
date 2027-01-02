import { WebSocket } from 'ws';
import {
  KNOCKOUT_CONFIG,
  getKnockoutRadiusForRound,
  getTerraceSeatPosition,
  normalizeAngle,
} from '../../src/shared/knockoutConfig';
import type {
  KnockoutFighterSnapshot,
  KnockoutPhase,
  KnockoutRoomSnapshot,
  KnockoutSpectatorSnapshot,
  KnockoutStandingEntry,
} from '../../src/types/knockout';
import type { ClientSocket } from '../matchmaking';
import { send } from '../matchmaking';
import { KnockoutAntiCheat, sanitizeKnockoutName } from './knockoutAntiCheat';
import { computeBotAimDecision, pickKnockoutBotName } from './knockoutBotAI';
import {
  getKnockoutArenaDef,
  pickNextArenaId,
  type KnockoutArenaId,
} from '../../src/shared/knockoutArenas';
import {
  SimFighterBody,
  applySimultaneousLaunches,
  areAllActiveFightersSettled,
  placeFightersInSquare,
  stepKnockoutPhysics,
} from './knockoutPhysics';

interface KnockoutMember extends SimFighterBody {
  name: string;
  color: number;
  isBot: boolean;
  ws?: ClientSocket;
  lockedIn: boolean;
  botLockAt: number;
  inArenaAsSpectator: boolean;
  spectatorReason: 'waiting' | 'eliminated' | 'late_join';
  seatIndex: number;
  roundSubmittedAngle: number;
  roundSubmittedPower: number;
}

interface TerraceSpectator {
  ws: ClientSocket;
  name: string;
  seatIndex: number;
  reason: 'waiting' | 'eliminated' | 'late_join';
  x: number;
  y: number;
  z: number;
  yaw: number;
  moving: boolean;
  sneaking: boolean;
}

interface KnockoutRoom {
  id: string;
  arenaId: KnockoutArenaId;
  phase: KnockoutPhase;
  round: number;
  arenaRadius: number;
  nextArenaRadius: number;
  phaseStartedAt: number;
  phaseEndsAt: number;
  phaseTotalMs: number;
  launchApplied: boolean;
  winnerId: string | null;
  winnerName: string | null;
  roundEvent: string | null;
  members: Map<string, KnockoutMember>;
  spectatorQueue: Map<string, TerraceSpectator>;
  lastBroadcastAt: number;
  nextPlacementRank: number;
}

const rooms = new Map<string, KnockoutRoom>();
const socketToRoom = new Map<string, string>();
const antiCheat = new KnockoutAntiCheat();
let loopHandle: NodeJS.Timeout | null = null;
let lastTickAt = Date.now();

function getWaitingHumanCount(room: KnockoutRoom): number {
  let count = getHumanCount(room);
  for (const s of room.spectatorQueue.values()) {
    if (s.reason === 'waiting' && !room.members.has(s.ws.id || '')) count++;
  }
  return count;
}

function getOrCreateJoinableRoom(): KnockoutRoom {
  for (const room of rooms.values()) {
    if (
      (room.phase === 'waiting' || room.phase === 'countdown') &&
      getWaitingHumanCount(room) < KNOCKOUT_CONFIG.MAX_FIGHTERS
    ) {
      return room;
    }
  }
  // Allow joining mid-match directly into the waiting terrace!
  for (const room of rooms.values()) {
    if (room.phase !== 'ended' && room.spectatorQueue.size < 16) {
      return room;
    }
  }
  const id = `ko_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`;
  const now = Date.now();
  const room: KnockoutRoom = {
    id,
    arenaId: 'sunlit',
    phase: 'waiting',
    round: 1,
    arenaRadius: getKnockoutRadiusForRound(1),
    nextArenaRadius: getKnockoutRadiusForRound(2),
    phaseStartedAt: now,
    phaseEndsAt: now + KNOCKOUT_CONFIG.START_COUNTDOWN_MS,
    phaseTotalMs: KNOCKOUT_CONFIG.START_COUNTDOWN_MS,
    launchApplied: false,
    winnerId: null,
    winnerName: null,
    roundEvent: null,
    members: new Map(),
    spectatorQueue: new Map(),
    lastBroadcastAt: 0,
    nextPlacementRank: KNOCKOUT_CONFIG.MAX_FIGHTERS,
  };
  rooms.set(id, room);
  return room;
}

function getHumanCount(room: KnockoutRoom): number {
  let count = 0;
  for (const m of room.members.values()) {
    if (!m.isBot) count++;
  }
  return count;
}

function getBotCount(room: KnockoutRoom): number {
  let count = 0;
  for (const m of room.members.values()) {
    if (m.isBot) count++;
  }
  return count;
}

function getActiveSeatIndex(room: KnockoutRoom): number {
  const used = new Set<number>();
  for (const s of room.spectatorQueue.values()) used.add(s.seatIndex);
  for (let i = 0; i < 16; i++) {
    if (!used.has(i)) return i;
  }
  return 0;
}

function getNextColor(room: KnockoutRoom): number {
  const used = new Set<number>();
  for (const m of room.members.values()) used.add(m.color);
  for (const c of KNOCKOUT_CONFIG.FIGHTER_COLORS) {
    if (!used.has(c)) return c;
  }
  return KNOCKOUT_CONFIG.FIGHTER_COLORS[room.members.size % KNOCKOUT_CONFIG.FIGHTER_COLORS.length];
}

function fillWithBots(room: KnockoutRoom): void {
  const usedNames = new Set<string>();
  for (const m of room.members.values()) usedNames.add(m.name);

  while (room.members.size < KNOCKOUT_CONFIG.MAX_FIGHTERS) {
    const id = `ko_bot_${Math.random().toString(36).slice(2, 8)}`;
    const name = pickKnockoutBotName(usedNames);
    usedNames.add(name);
    room.members.set(id, {
      id,
      name,
      color: getNextColor(room),
      isBot: true,
      x: 0,
      y: KNOCKOUT_CONFIG.ARENA_Y,
      z: 0,
      vx: 0,
      vy: 0,
      vz: 0,
      facingAngle: 0,
      alive: true,
      falling: false,
      lastHitBy: null,
      lastHitAt: 0,
      eliminations: 0,
      placement: null,
      aimAngle: 0,
      aimPower: KNOCKOUT_CONFIG.DEFAULT_POWER,
      lockedIn: false,
      botLockAt: 0,
      inArenaAsSpectator: false,
      spectatorReason: 'waiting',
      seatIndex: 0,
      roundSubmittedAngle: 0,
      roundSubmittedPower: KNOCKOUT_CONFIG.DEFAULT_POWER,
    });
  }
}

function setPhase(room: KnockoutRoom, phase: KnockoutPhase, durationMs: number, now: number): void {
  room.phase = phase;
  room.phaseStartedAt = now;
  room.phaseTotalMs = Math.max(100, durationMs);
  room.phaseEndsAt = now + durationMs;
}

function startAimingRound(room: KnockoutRoom, now: number): void {
  room.arenaRadius = getKnockoutRadiusForRound(room.round);
  room.nextArenaRadius = getKnockoutRadiusForRound(room.round + 1);
  room.launchApplied = false;
  room.roundEvent = null;

  const fighters = Array.from(room.members.values());
  placeFightersInSquare(fighters, room.arenaRadius, room.arenaId);

  const botViews = fighters.map((f) => ({
    id: f.id,
    x: f.x,
    z: f.z,
    alive: f.alive,
    isBot: f.isBot,
  }));

  for (const m of fighters) {
    m.lockedIn = false;
    m.vx = 0;
    m.vy = 0;
    m.vz = 0;
    m.falling = false;
    if (m.alive) {
      m.y = KNOCKOUT_CONFIG.ARENA_Y;
    }
    m.lastHitBy = null;
    m.lastHitAt = 0;
    m.roundSubmittedAngle = m.facingAngle;
    m.roundSubmittedPower = KNOCKOUT_CONFIG.DEFAULT_POWER;
    m.aimAngle = m.facingAngle;
    m.aimPower = KNOCKOUT_CONFIG.DEFAULT_POWER;
    if (!m.isBot) {
      antiCheat.resetRound(m.id);
    } else if (m.alive) {
      const decision = computeBotAimDecision(
        { id: m.id, x: m.x, z: m.z, alive: m.alive, isBot: true },
        botViews,
        room.arenaRadius,
        room.arenaId
      );
      m.aimAngle = decision.angle;
      m.aimPower = decision.power;
      m.roundSubmittedAngle = decision.angle;
      m.roundSubmittedPower = decision.power;
      m.botLockAt = now + decision.lockDelayMs;
    }
  }

  setPhase(room, 'aiming', KNOCKOUT_CONFIG.AIM_DURATION_MS, now);
  broadcastRoomSnapshot(room, now);
}

function startMatch(room: KnockoutRoom, now: number): void {
  room.round = 1;
  room.winnerId = null;
  room.winnerName = null;
  room.roundEvent = null;

  // Promote waiting spectators into fighters up to MAX_FIGHTERS
  for (const [specId, spec] of Array.from(room.spectatorQueue.entries())) {
    if (room.members.size >= KNOCKOUT_CONFIG.MAX_FIGHTERS) break;
    if (spec.reason !== 'waiting' && spec.reason !== 'late_join') continue;
    room.spectatorQueue.delete(specId);
    room.members.set(specId, {
      id: specId,
      name: spec.name,
      color: getNextColor(room),
      isBot: false,
      ws: spec.ws,
      x: 0,
      y: KNOCKOUT_CONFIG.ARENA_Y,
      z: 0,
      vx: 0,
      vy: 0,
      vz: 0,
      facingAngle: 0,
      alive: true,
      falling: false,
      lastHitBy: null,
      lastHitAt: 0,
      eliminations: 0,
      placement: null,
      aimAngle: 0,
      aimPower: KNOCKOUT_CONFIG.DEFAULT_POWER,
      lockedIn: false,
      botLockAt: 0,
      inArenaAsSpectator: false,
      spectatorReason: 'waiting',
      seatIndex: spec.seatIndex,
      roundSubmittedAngle: 0,
      roundSubmittedPower: KNOCKOUT_CONFIG.DEFAULT_POWER,
    });
  }

  fillWithBots(room);

  // Reset all fighters for match start
  room.nextPlacementRank = room.members.size;
  for (const m of room.members.values()) {
    m.alive = true;
    m.falling = false;
    m.eliminations = 0;
    m.placement = null;
    m.lastHitBy = null;
    m.lastHitAt = 0;
    m.inArenaAsSpectator = false;
  }

  startAimingRound(room, now);
}

function beginResolvingPhase(room: KnockoutRoom, now: number): void {
  // Lock any fighters who didn't submit in time using their latest validated aim
  for (const m of room.members.values()) {
    if (!m.alive) continue;
    m.lockedIn = true;
    m.aimAngle = normalizeAngle(m.roundSubmittedAngle);
    m.aimPower = m.roundSubmittedPower;
  }
  room.launchApplied = false;
  room.roundEvent = 'Lançamento simultâneo!';
  setPhase(room, 'resolving', KNOCKOUT_CONFIG.REVEAL_HOLD_MS + KNOCKOUT_CONFIG.RESOLVING_MAX_MS, now);
  broadcastRoomSnapshot(room, now);
}

function buildStandings(room: KnockoutRoom): KnockoutStandingEntry[] {
  const entries = Array.from(room.members.values()).map((m) => ({
    id: m.id,
    name: m.name,
    color: m.color,
    isBot: m.isBot,
    placement: m.alive ? 1 : (m.placement ?? room.members.size),
    eliminations: m.eliminations,
  }));
  entries.sort((a, b) => a.placement - b.placement || b.eliminations - a.eliminations);
  return entries;
}

function finalizeMatch(room: KnockoutRoom, now: number): void {
  const alive = Array.from(room.members.values()).filter((m) => m.alive);
  if (alive.length === 1) {
    alive[0].placement = 1;
    room.winnerId = alive[0].id;
    room.winnerName = alive[0].name;
    room.roundEvent = `${alive[0].name} venceu a arena!`;
  } else {
    // Draw / simultaneous fall: highest eliminations wins
    const sorted = Array.from(room.members.values()).sort(
      (a, b) => (a.placement ?? 99) - (b.placement ?? 99) || b.eliminations - a.eliminations
    );
    room.winnerId = sorted[0]?.id ?? null;
    room.winnerName = sorted[0]?.name ?? null;
    room.roundEvent = room.winnerName ? `Empate! ${room.winnerName} leva pelos abates.` : 'Empate na arena!';
  }
  setPhase(room, 'ended', KNOCKOUT_CONFIG.ENDED_AUTO_RESET_MS, now);
  broadcastRoomSnapshot(room, now);
}

function sendSnapshotToRecipient(
  room: KnockoutRoom,
  recipientId: string,
  ws: ClientSocket | undefined,
  now: number
): void {
  if (!ws || ws.readyState !== WebSocket.OPEN) return;

  const revealArrows = room.phase === 'resolving' || room.phase === 'round_end';
  const selfMember = room.members.get(recipientId);
  const selfRole = selfMember && !selfMember.inArenaAsSpectator ? 'fighter' : 'spectator';

  // SECURITY / SECRECY GUARANTEE:
  // Never include opponent aimAngle or power during 'aiming' (or countdown/waiting).
  const fighters: KnockoutFighterSnapshot[] = Array.from(room.members.values()).map((m) => {
    const snap: KnockoutFighterSnapshot = {
      id: m.id,
      name: m.name,
      color: m.color,
      isBot: m.isBot,
      isSelf: m.id === recipientId,
      x: Number(m.x.toFixed(3)),
      y: Number(m.y.toFixed(3)),
      z: Number(m.z.toFixed(3)),
      vx: Number(m.vx.toFixed(3)),
      vy: Number(m.vy.toFixed(3)),
      vz: Number(m.vz.toFixed(3)),
      facingAngle: Number(m.facingAngle.toFixed(3)),
      alive: m.alive,
      falling: m.falling,
      lockedIn: m.lockedIn,
      eliminations: m.eliminations,
      placement: m.placement,
    };
    if (revealArrows && (m.alive || m.falling || room.phase === 'round_end')) {
      snap.revealedAngle = Number(m.aimAngle.toFixed(3));
      snap.revealedPower = Number(m.aimPower.toFixed(3));
    }
    return snap;
  });

  const spectators: KnockoutSpectatorSnapshot[] = Array.from(room.spectatorQueue.entries()).map(
    ([id, s]) => ({
      id,
      name: s.name,
      seatIndex: s.seatIndex,
      reason: s.reason,
      x: Number(s.x.toFixed(2)),
      y: Number(s.y.toFixed(2)),
      z: Number(s.z.toFixed(2)),
      yaw: Number(s.yaw.toFixed(3)),
      moving: s.moving,
      sneaking: s.sneaking,
    })
  );

  let lockedCount = 0;
  let aliveCount = 0;
  for (const m of room.members.values()) {
    if (m.alive) {
      aliveCount++;
      if (m.lockedIn) lockedCount++;
    }
  }

  const payload: KnockoutRoomSnapshot = {
    roomId: room.id,
    arenaId: room.arenaId,
    phase: room.phase,
    round: room.round,
    arenaRadius: Number(room.arenaRadius.toFixed(2)),
    nextArenaRadius: Number(room.nextArenaRadius.toFixed(2)),
    phaseRemainingMs: Math.max(0, Math.round(room.phaseEndsAt - now)),
    phaseTotalMs: room.phaseTotalMs,
    selfId: recipientId,
    selfRole,
    selfAlive: Boolean(selfMember?.alive),
    selfEliminations: selfMember?.eliminations ?? 0,
    selfAim: selfMember
      ? {
          angle: Number(selfMember.roundSubmittedAngle.toFixed(3)),
          power: Number(selfMember.roundSubmittedPower.toFixed(3)),
          lockedIn: selfMember.lockedIn,
        }
      : null,
    lockedCount,
    aliveCount,
    totalFighters: room.members.size,
    winnerId: room.winnerId,
    winnerName: room.winnerName,
    roundEvent: room.roundEvent,
    fighters,
    spectators,
    standings: room.phase === 'ended' ? buildStandings(room) : [],
  };

  send(ws, 'knockout:state', { snapshot: payload });
}

function broadcastRoomSnapshot(room: KnockoutRoom, now: number): void {
  room.lastBroadcastAt = now;
  const sentIds = new Set<string>();
  for (const m of room.members.values()) {
    if (!m.isBot && m.ws) {
      sentIds.add(m.id);
      sendSnapshotToRecipient(room, m.id, m.ws, now);
    }
  }
  for (const [specId, spec] of room.spectatorQueue.entries()) {
    if (!sentIds.has(specId)) {
      sendSnapshotToRecipient(room, specId, spec.ws, now);
    }
  }
}

function broadcastRoomEvent(room: KnockoutRoom, type: string, data: Record<string, unknown>): void {
  const sent = new Set<ClientSocket>();
  for (const m of room.members.values()) {
    if (!m.isBot && m.ws && m.ws.readyState === WebSocket.OPEN) {
      sent.add(m.ws);
      send(m.ws, type, data);
    }
  }
  for (const spec of room.spectatorQueue.values()) {
    if (spec.ws && !sent.has(spec.ws) && spec.ws.readyState === WebSocket.OPEN) {
      send(spec.ws, type, data);
    }
  }
}

function emitAcFlag(
  ws: ClientSocket,
  rule: string,
  reason: string,
  vl: number,
  kicked = false,
  setbackPos?: { x: number; y: number; z: number },
  forcedFall?: boolean
): void {
  send(ws, 'knockout:ac_flag', {
    rule,
    reason,
    vl,
    maxVl: KNOCKOUT_CONFIG.AC_MAX_VIOLATIONS_BEFORE_KICK,
    kicked,
    timestamp: Date.now(),
    ...(setbackPos
      ? {
          setbackPos: {
            x: Number(setbackPos.x.toFixed(2)),
            y: Number(setbackPos.y.toFixed(2)),
            z: Number(setbackPos.z.toFixed(2)),
          },
        }
      : {}),
    ...(forcedFall ? { forcedFall: true } : {}),
  });
}

export function startKnockoutLoop(): void {
  if (loopHandle) return;
  lastTickAt = Date.now();
  const intervalMs = Math.round(1000 / KNOCKOUT_CONFIG.SIM_HZ);
  loopHandle = setInterval(() => {
    const now = Date.now();
    const dt = Math.min(0.05, Math.max(0.005, (now - lastTickAt) / 1000));
    lastTickAt = now;
    tickAllRooms(dt, now);
  }, intervalMs);
}

function tickAllRooms(dt: number, now: number): void {
  for (const [roomId, room] of Array.from(rooms.entries())) {
    const humanMembers = getHumanCount(room);
    if (humanMembers === 0 && room.spectatorQueue.size === 0) {
      rooms.delete(roomId);
      continue;
    }

    // Apply BedWars-parity gravity simulation when an airborne terrace spectator stops sending packets
    for (const [specId, spec] of room.spectatorQueue.entries()) {
      const fallen = antiCheat.tickTerraceAirStall(specId, now);
      if (fallen) {
        spec.x = fallen.x;
        spec.y = fallen.y;
        spec.z = fallen.z;
      }
    }

    if (room.phase === 'countdown') {
      if (now >= room.phaseEndsAt) {
        startMatch(room, now);
      } else if (now - room.lastBroadcastAt >= 200) {
        broadcastRoomSnapshot(room, now);
      }
    } else if (room.phase === 'aiming') {
      let allLocked = true;
      let changed = false;
      for (const m of room.members.values()) {
        if (!m.alive) continue;
        if (m.isBot && !m.lockedIn && now >= m.botLockAt) {
          m.lockedIn = true;
          changed = true;
        }
        if (!m.lockedIn) allLocked = false;
      }

      if (allLocked || now >= room.phaseEndsAt) {
        beginResolvingPhase(room, now);
      } else if (changed || now - room.lastBroadcastAt >= 200) {
        broadcastRoomSnapshot(room, now);
      }
    } else if (room.phase === 'resolving') {
      const elapsed = now - room.phaseStartedAt;
      if (elapsed >= KNOCKOUT_CONFIG.REVEAL_HOLD_MS) {
        const fighters = Array.from(room.members.values());
        if (!room.launchApplied) {
          room.launchApplied = true;
          applySimultaneousLaunches(fighters);
          broadcastRoomEvent(room, 'knockout:launch', { round: room.round });
        }

        const events = stepKnockoutPhysics(fighters, room.arenaRadius, dt, now, room.arenaId);

        for (const col of events.collisions) {
          broadcastRoomEvent(room, 'knockout:impact', {
            x: Number(col.x.toFixed(2)),
            z: Number(col.z.toFixed(2)),
            intensity: Number(col.intensity.toFixed(2)),
          });
        }

        for (const elim of events.eliminations) {
          const victim = room.members.get(elim.victimId);
          if (!victim) continue;
          victim.placement = room.nextPlacementRank;
          room.nextPlacementRank = Math.max(1, room.nextPlacementRank - 1);
          if (elim.killerId) {
            const killer = room.members.get(elim.killerId);
            if (killer) {
              killer.eliminations += 1;
              room.roundEvent = `${killer.name} derrubou ${victim.name}!`;
            }
          } else {
            room.roundEvent = `${victim.name} caiu da arena!`;
          }
          // Move eliminated human fighter onto the walkable spectator terrace!
          if (!victim.isBot && victim.ws) {
            victim.inArenaAsSpectator = true;
            const seatIndex = getActiveSeatIndex(room);
            const seatPos = getTerraceSeatPosition(seatIndex);
            room.spectatorQueue.set(victim.id, {
              ws: victim.ws,
              name: victim.name,
              seatIndex,
              reason: 'eliminated',
              x: seatPos.x,
              y: seatPos.y,
              z: seatPos.z,
              yaw: seatPos.yaw,
              moving: false,
              sneaking: false,
            });
            antiCheat.seedTerracePosition(victim.id, seatPos.x, seatPos.y, seatPos.z, now);
          }
          broadcastRoomEvent(room, 'knockout:eliminated', {
            victimId: victim.id,
            victimName: victim.name,
            killerId: elim.killerId,
            x: Number(victim.x.toFixed(2)),
            z: Number(victim.z.toFixed(2)),
          });
        }

        const aliveCount = fighters.filter((f) => f.alive).length;
        const settled = areAllActiveFightersSettled(fighters);

        if (aliveCount <= 1 || settled || now >= room.phaseEndsAt) {
          if (aliveCount <= 1) {
            finalizeMatch(room, now);
          } else {
            room.roundEvent =
              room.nextArenaRadius < room.arenaRadius
                ? `Arena encolhendo para ${room.nextArenaRadius.toFixed(1)}m!`
                : 'Próxima rodada!';
            setPhase(room, 'round_end', KNOCKOUT_CONFIG.ROUND_END_MS, now);
            broadcastRoomSnapshot(room, now);
          }
          continue;
        }
      }

      if (now - room.lastBroadcastAt >= 45) {
        broadcastRoomSnapshot(room, now);
      }
    } else if (room.phase === 'round_end') {
      if (now >= room.phaseEndsAt) {
        room.round += 1;
        startAimingRound(room, now);
      } else if (now - room.lastBroadcastAt >= 200) {
        broadcastRoomSnapshot(room, now);
      }
    } else if (room.phase === 'ended') {
      if (now >= room.phaseEndsAt) {
        // Auto-start a fresh countdown with everyone still connected
        resetRoomForCountdown(room, now);
      } else if (now - room.lastBroadcastAt >= 400) {
        broadcastRoomSnapshot(room, now);
      }
    }
  }
}

function resetRoomForCountdown(room: KnockoutRoom, now: number): void {
  const retainedHumans: Array<{ id: string; ws: ClientSocket; name: string }> = [];
  for (const m of room.members.values()) {
    if (!m.isBot && m.ws && m.ws.readyState === WebSocket.OPEN) {
      retainedHumans.push({ id: m.id, ws: m.ws, name: m.name });
    }
  }
  for (const [specId, spec] of room.spectatorQueue.entries()) {
    if (spec.ws && spec.ws.readyState === WebSocket.OPEN && !retainedHumans.some((h) => h.id === specId)) {
      retainedHumans.push({ id: specId, ws: spec.ws, name: spec.name });
    }
  }

  room.members.clear();
  room.spectatorQueue.clear();
  room.arenaId = pickNextArenaId(room.arenaId);
  room.round = 1;
  room.arenaRadius = getKnockoutRadiusForRound(1);
  room.nextArenaRadius = getKnockoutRadiusForRound(2);
  room.winnerId = null;
  room.winnerName = null;
  room.roundEvent = `Próxima arena: ${getKnockoutArenaDef(room.arenaId).name}`;

  // Place all returning humans UP ON THE SQUARE WAITING TERRACE during countdown!
  for (const h of retainedHumans) {
    const seatIndex = getActiveSeatIndex(room);
    const seatPos = getTerraceSeatPosition(seatIndex);
    room.spectatorQueue.set(h.id, {
      ws: h.ws,
      name: h.name,
      seatIndex,
      reason: 'waiting',
      x: seatPos.x,
      y: seatPos.y,
      z: seatPos.z,
      yaw: seatPos.yaw,
      moving: false,
      sneaking: false,
    });
    antiCheat.seedTerracePosition(h.id, seatPos.x, seatPos.y, seatPos.z, now);
  }
  const duration =
    retainedHumans.length >= KNOCKOUT_CONFIG.MIN_HUMAN_PLAYERS_FOR_FAST_START
      ? KNOCKOUT_CONFIG.FAST_START_COUNTDOWN_MS
      : KNOCKOUT_CONFIG.START_COUNTDOWN_MS;
  setPhase(room, 'countdown', duration, now);
  broadcastRoomSnapshot(room, now);
}

export function handleKnockoutJoin(ws: ClientSocket, msg: Record<string, unknown>): void {
  const playerId = ws.id;
  if (!playerId) return;

  const check = antiCheat.validateJoin(playerId, msg);
  if (!check.ok) {
    emitAcFlag(ws, check.rule || 'KO_JOIN_INVALID', check.reason || 'Entrada rejeitada.', check.vl ?? 1, check.shouldKick);
    return;
  }

  // Leave any previous knockout room cleanly
  handleKnockoutLeave(ws, false);

  const name = sanitizeKnockoutName(msg.name || ws.name);
  ws.name = name;
  const now = Date.now();
  const room = getOrCreateJoinableRoom();
  socketToRoom.set(playerId, room.id);

  if (room.phase === 'waiting' || room.phase === 'countdown') {
    // Spawn joining players UP ON THE SQUARE WAITING TERRACE while waiting to start!
    const seatIndex = getActiveSeatIndex(room);
    const seatPos = getTerraceSeatPosition(seatIndex);
    room.spectatorQueue.set(playerId, {
      ws,
      name,
      seatIndex,
      reason: 'waiting',
      x: seatPos.x,
      y: seatPos.y,
      z: seatPos.z,
      yaw: seatPos.yaw,
      moving: false,
      sneaking: false,
    });
    antiCheat.seedTerracePosition(playerId, seatPos.x, seatPos.y, seatPos.z, now);

    const humans = getWaitingHumanCount(room);
    if (room.phase === 'waiting') {
      const duration =
        humans >= KNOCKOUT_CONFIG.MIN_HUMAN_PLAYERS_FOR_FAST_START
          ? KNOCKOUT_CONFIG.FAST_START_COUNTDOWN_MS
          : KNOCKOUT_CONFIG.START_COUNTDOWN_MS;
      setPhase(room, 'countdown', duration, now);
    } else if (
      humans >= KNOCKOUT_CONFIG.MIN_HUMAN_PLAYERS_FOR_FAST_START &&
      room.phaseEndsAt - now > KNOCKOUT_CONFIG.FAST_START_COUNTDOWN_MS
    ) {
      room.phaseEndsAt = now + KNOCKOUT_CONFIG.FAST_START_COUNTDOWN_MS;
      room.phaseTotalMs = KNOCKOUT_CONFIG.FAST_START_COUNTDOWN_MS;
    }
  } else {
    // Match already in progress: place player directly onto the square waiting terrace!
    const seatIndex = getActiveSeatIndex(room);
    const seatPos = getTerraceSeatPosition(seatIndex);
    room.spectatorQueue.set(playerId, {
      ws,
      name,
      seatIndex,
      reason: 'late_join',
      x: seatPos.x,
      y: seatPos.y,
      z: seatPos.z,
      yaw: seatPos.yaw,
      moving: false,
      sneaking: false,
    });
    antiCheat.seedTerracePosition(playerId, seatPos.x, seatPos.y, seatPos.z, now);
  }

  broadcastRoomSnapshot(room, now);
}

export function handleKnockoutLeave(ws: ClientSocket, notifyClient = true): void {
  const playerId = ws.id;
  if (!playerId) return;
  const roomId = socketToRoom.get(playerId);
  socketToRoom.delete(playerId);
  if (!roomId) return;

  const room = rooms.get(roomId);
  if (!room) return;

  const member = room.members.get(playerId);
  room.spectatorQueue.delete(playerId);
  if (member) {
    if (room.phase === 'waiting' || room.phase === 'countdown' || room.phase === 'ended') {
      room.members.delete(playerId);
    } else {
      // Mid-match disconnect: eliminate fighter and keep snapshot clean
      if (member.alive) {
        member.alive = false;
        member.falling = false;
        member.placement = room.nextPlacementRank;
        room.nextPlacementRank = Math.max(1, room.nextPlacementRank - 1);
      }
      member.ws = undefined;
      member.inArenaAsSpectator = true;
    }
  }

  antiCheat.removePlayer(playerId);
  if (notifyClient) {
    send(ws, 'knockout:left', {});
  }

  if (getHumanCount(room) === 0 && room.spectatorQueue.size === 0) {
    rooms.delete(roomId);
  } else {
    broadcastRoomSnapshot(room, Date.now());
  }
}

export function handleKnockoutAimPacket(
  ws: ClientSocket,
  msg: Record<string, unknown>,
  isLockAction: boolean
): void {
  const playerId = ws.id;
  if (!playerId) return;
  const roomId = socketToRoom.get(playerId);
  if (!roomId) return;
  const room = rooms.get(roomId);
  if (!room) return;

  const member = room.members.get(playerId);
  const check = antiCheat.validateAimSubmission({
    playerId,
    phase: room.phase,
    isAliveFighter: Boolean(member && member.alive && !member.inArenaAsSpectator),
    alreadyLocked: Boolean(member?.lockedIn),
    isLockAction,
    msg,
  });

  if (!check.ok) {
    emitAcFlag(
      ws,
      check.rule || 'KO_INVALID_AIM',
      check.reason || 'Ação de mira rejeitada pelo anti-cheat.',
      check.vl ?? 0,
      check.shouldKick
    );
    if (check.shouldKick) {
      handleKnockoutLeave(ws, true);
    }
    return;
  }

  if (!member || check.angle === undefined || check.power === undefined) return;

  // Kept STRICTLY server-side (never broadcast to opponents during 'aiming'!)
  member.roundSubmittedAngle = check.angle;
  member.roundSubmittedPower = check.power;
  member.aimAngle = check.angle;
  member.aimPower = check.power;

  if (isLockAction) {
    member.lockedIn = true;
    broadcastRoomSnapshot(room, Date.now());
  }
}

export function handleKnockoutRematch(ws: ClientSocket): void {
  const playerId = ws.id;
  if (!playerId) return;
  const roomId = socketToRoom.get(playerId);
  if (!roomId) {
    handleKnockoutJoin(ws, { name: ws.name });
    return;
  }
  const room = rooms.get(roomId);
  if (!room) {
    handleKnockoutJoin(ws, { name: ws.name });
    return;
  }
  if (room.phase === 'ended') {
    resetRoomForCountdown(room, Date.now());
  }
}

export function handleKnockoutTerraceMove(
  ws: ClientSocket,
  msg: Record<string, unknown>
): void {
  const playerId = ws.id;
  if (!playerId) return;
  const roomId = socketToRoom.get(playerId);
  if (!roomId) return;
  const room = rooms.get(roomId);
  if (!room) return;

  const spec = room.spectatorQueue.get(playerId);
  const member = room.members.get(playerId);
  const isSpectator = Boolean(spec) && (!member || member.inArenaAsSpectator || !member.alive);
  const fallbackPos = spec
    ? { x: spec.x, y: spec.y, z: spec.z }
    : getTerraceSeatPosition(0);

  const check = antiCheat.validateTerraceMove({
    playerId,
    isSpectator,
    msg,
    fallbackPos,
  });

  if (!check.ok) {
    if (check.forcedFall && spec && check.correctedPos) {
      spec.x = check.correctedPos.x;
      spec.y = check.correctedPos.y;
      spec.z = check.correctedPos.z;
    }
    if (check.rule === 'KO_SETBACK_WAIT') {
      if (check.correctedPos) {
        emitAcFlag(
          ws,
          check.rule,
          check.reason || 'Aguardando setback.',
          check.vl ?? 0,
          false,
          check.correctedPos,
          check.forcedFall
        );
      }
      return;
    }
    if (check.rule !== 'KO_TERRACE_RATE') {
      emitAcFlag(
        ws,
        check.rule || 'KO_TERRACE_INVALID',
        check.reason || 'Movimento no terraço rejeitado pelo anti-cheat.',
        check.vl ?? 0,
        check.shouldKick,
        check.correctedPos,
        check.forcedFall
      );
      if (check.shouldKick) {
        handleKnockoutLeave(ws, true);
      }
    }
    return;
  }

  if (!spec || check.x === undefined || check.y === undefined || check.z === undefined || check.yaw === undefined) {
    return;
  }

  spec.x = check.x;
  spec.y = check.y;
  spec.z = check.z;
  spec.yaw = check.yaw;
  spec.moving = Boolean(check.moving);
  spec.sneaking = Boolean(check.sneaking);
}

export function handleKnockoutSetArena(
  ws: ClientSocket,
  msg: Record<string, unknown>
): void {
  const playerId = ws.id;
  if (!playerId) return;
  const roomId = socketToRoom.get(playerId);
  if (!roomId) return;
  const room = rooms.get(roomId);
  if (!room) return;
  if (room.phase !== 'waiting' && room.phase !== 'countdown' && room.phase !== 'ended') {
    return;
  }
  const raw = msg.arenaId;
  if (raw !== 'sunlit' && raw !== 'lava' && raw !== 'ice') return;
  room.arenaId = raw;
  room.roundEvent = `Arena: ${getKnockoutArenaDef(raw).name}`;
  broadcastRoomSnapshot(room, Date.now());
}

export function handleKnockoutDisconnect(ws: ClientSocket): void {
  handleKnockoutLeave(ws, false);
}
