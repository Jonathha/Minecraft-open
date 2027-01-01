import { ServerAntiCheatEngine } from './anticheat/serverAntiCheat';
import { PredictionAntiCheat } from './anticheat/predictionAntiCheat';
import type { ServerPlayerData } from './anticheat/types';
import {
  ClientSocket,
  MatchRoom,
  broadcastMatch,
  clearMatchTimers,
  endMatchRoom,
  ensureMatchStats,
  matches,
} from './matchmaking';
import { recordReplayEvent } from './replayRecorder';
import { FLAT_STONE_TARGET_ROUNDS, getMapSpec } from '../src/shared/arenaMaps';

const FLAT_STONE_ROUND_TRANSITION_MS = 1600;

export function advanceFlatStoneRound(params: {
  roomId: string;
  match: MatchRoom;
  roundWinner: 'red' | 'blue';
  victimId: string;
  victimTeam: 'red' | 'blue';
  antiCheat: ServerAntiCheatEngine;
  excludeVictimWs?: ClientSocket;
}): void {
  const { roomId, match, roundWinner, victimId, victimTeam, antiCheat, excludeVictimWs } = params;
  if (match.ended) return;

  const now = Date.now();
  if (match.roundTransitionUntil && now < match.roundTransitionUntil) return;

  const targetRounds = match.targetRounds ?? FLAT_STONE_TARGET_ROUNDS;
  if (!match.rounds) match.rounds = { red: 0, blue: 0 };
  if (!match.roundNumber) match.roundNumber = 1;

  match.rounds[roundWinner] += 1;
  const redRounds = match.rounds.red;
  const blueRounds = match.rounds.blue;
  const completedRound = match.roundNumber;
  const matchOver = match.rounds[roundWinner] >= targetRounds;

  broadcastMatch(roomId, 'player:died', { id: victimId, team: victimTeam }, excludeVictimWs);

  if (matchOver) {
    clearMatchTimers(match);
    match.roundTransitionUntil = now + 2000;
    broadcastMatch(roomId, 'round:won', {
      roundWinner,
      roundNumber: completedRound,
      redRounds,
      blueRounds,
      targetRounds,
      matchOver: true,
    });
    if (match.isRankedBot) {
      match.ended = true;
      match.winnerTeam = roundWinner;
      return;
    }
    endMatchRoom(roomId, roundWinner, 'final_kill');
    return;
  }

  match.roundTransitionUntil = now + FLAT_STONE_ROUND_TRANSITION_MS;
  for (const player of match.players) {
    if (!player.id) continue;
    const pData = antiCheat.getPlayerData(player.id);
    if (pData) {
      pData.awaitingRespawn = true;
      pData.canRespawnOnDeath = false;
      pData.pendingSetback = undefined;
      pData.airStallSimulated = false;
      pData.airSim = undefined;
      pData.health = 0;
    }
  }
  if (match.disconnectedSessions) {
    for (const disc of match.disconnectedSessions.values()) {
      if (disc.playerData) {
        disc.playerData.awaitingRespawn = true;
        disc.playerData.canRespawnOnDeath = false;
        disc.playerData.pendingSetback = undefined;
        disc.playerData.airStallSimulated = false;
        disc.playerData.airSim = undefined;
      }
    }
  }

  broadcastMatch(roomId, 'round:won', {
    roundWinner,
    roundNumber: completedRound,
    redRounds,
    blueRounds,
    targetRounds,
    matchOver: false,
    transitionMs: FLAT_STONE_ROUND_TRANSITION_MS,
  });

  clearMatchTimers(match);
  match.roundTimer = setTimeout(() => {
    const activeMatch = matches.get(roomId);
    if (!activeMatch || activeMatch !== match || activeMatch.ended) return;

    activeMatch.roundTimer = undefined;
    activeMatch.roundTransitionUntil = undefined;
    activeMatch.roundNumber = (activeMatch.roundNumber || 1) + 1;

    const spec = getMapSpec(activeMatch.mapId);
    const resetAt = Date.now();
    for (const player of activeMatch.players) {
      const team = player.team === 'blue' ? 'blue' : 'red';
      const spawnPos = team === 'blue' ? { ...spec.blueSpawn } : { ...spec.redSpawn };
      if (player.id) {
        antiCheat.resetPlayerRespawnState(player.id, spawnPos, activeMatch.mapId);
        PredictionAntiCheat.handleRespawn(player.id, spawnPos);
        const pd = antiCheat.getPlayerData(player.id);
        if (pd) {
          pd.awaitingRespawn = false;
          pd.canRespawnOnDeath = false;
          pd.deathTime = undefined;
          pd.spawnAnchor = { ...spawnPos };
          pd.spawnProtectionUntil = resetAt + 500;
          pd.teleportBypassUntil = resetAt + 750;
          pd.pendingSetback = undefined;
        }
      }
      if (activeMatch.lastDamagedBy) {
        delete activeMatch.lastDamagedBy[team];
      }
    }
    if (activeMatch.disconnectedSessions) {
      for (const disc of activeMatch.disconnectedSessions.values()) {
        const spawnPos = disc.team === 'blue' ? { ...spec.blueSpawn } : { ...spec.redSpawn };
        if (disc.playerData) {
          disc.playerData.lastPos = { ...spawnPos };
          disc.playerData.lastLegitGroundedPos = { ...spawnPos };
          disc.playerData.lastGroundY = spawnPos.y;
          disc.playerData.health = 20;
          disc.playerData.awaitingRespawn = false;
          disc.playerData.canRespawnOnDeath = false;
          disc.playerData.pendingSetback = undefined;
          disc.playerData.airSim = undefined;
          disc.playerData.airStallSimulated = false;
        }
      }
    }

    broadcastMatch(roomId, 'round:started', {
      roundNumber: activeMatch.roundNumber,
      redRounds: activeMatch.rounds?.red ?? 0,
      blueRounds: activeMatch.rounds?.blue ?? 0,
      targetRounds: activeMatch.targetRounds ?? FLAT_STONE_TARGET_ROUNDS,
      redSpawn: spec.redSpawn,
      blueSpawn: spec.blueSpawn,
    });
  }, FLAT_STONE_ROUND_TRANSITION_MS);
}

export function resolveAuthoritativePlayerDeath(params: {
  roomId: string;
  match: MatchRoom;
  victimId: string;
  victimTeam: 'red' | 'blue';
  victimData: ServerPlayerData;
  victimWs?: ClientSocket;
  antiCheat: ServerAntiCheatEngine;
  excludeVictimBroadcast?: boolean;
}): void {
  const {
    roomId,
    match,
    victimId,
    victimTeam,
    victimData,
    victimWs,
    antiCheat,
    excludeVictimBroadcast,
  } = params;

  if (match.ended || victimData.awaitingRespawn) return;
  if (match.roundTransitionUntil && Date.now() < match.roundTransitionUntil) return;

  const ownBedAlive = victimTeam === 'blue' ? match.blueBed : match.redBed;
  const oppTeam: 'red' | 'blue' = victimTeam === 'red' ? 'blue' : 'red';
  const isRoundMatch = match.mapId === 'flat_stone' && (match.targetRounds ?? 1) > 1;
  const stats = ensureMatchStats(match);
  stats[victimTeam].deaths += 1;
  const recentHit = match.lastDamagedBy?.[victimTeam];
  if (recentHit && recentHit.by === oppTeam && Date.now() - recentHit.at <= 9000) {
    stats[oppTeam].kills += 1;
    if (!ownBedAlive && !isRoundMatch) stats[oppTeam].finalKill = true;
    delete match.lastDamagedBy?.[victimTeam];
  }

  antiCheat.resetPlayerDeathState(victimId);
  victimData.blockInventory.clear();
  victimData.resources = match.mapId === 'flat_stone'
    ? { iron: 0, gold: 0, diamond: 0, emerald: 0 }
    : { iron: 18, gold: 4, diamond: 0, emerald: 0 };
  victimData.lastResourceSyncTime = Date.now();
  victimData.health = 0;
  victimData.airSim = undefined;
  victimData.airStallSimulated = false;
  victimData.stallSimVelX = 0;
  victimData.stallSimVelZ = 0;

  recordReplayEvent(roomId, { type: 'death', team: victimTeam });

  const exclude = excludeVictimBroadcast ? victimWs : undefined;

  if (isRoundMatch) {
    advanceFlatStoneRound({
      roomId,
      match,
      roundWinner: oppTeam,
      victimId,
      victimTeam,
      antiCheat,
      excludeVictimWs: exclude,
    });
    return;
  }

  if (!ownBedAlive) {
    victimData.awaitingRespawn = false;
    victimData.canRespawnOnDeath = false;
    broadcastMatch(roomId, 'player:died', { id: victimId, team: victimTeam }, exclude);
    endMatchRoom(roomId, oppTeam, 'final_kill');
    return;
  }

  victimData.awaitingRespawn = true;
  victimData.canRespawnOnDeath = true;
  victimData.deathTime = Date.now();
  victimData.spawnProtectionUntil = 0;
  broadcastMatch(roomId, 'player:died', { id: victimId, team: victimTeam }, exclude);
}
