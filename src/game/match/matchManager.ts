import * as THREE from 'three';
import { MapId, MatchInfo, QueueMode, Team } from '../../types/game';
import { MatchPerformanceStats } from '../../types/ranking';
import { sounds } from '../audio/soundManager';
import { ArenaLocations } from '../world/arenaBuilder';
import { PlayerController } from '../player/playerController';
import { BotOpponent } from '../entities/botOpponent';
import { FLAT_STONE_TARGET_ROUNDS, hasBedsOnMap } from '../../shared/arenaMaps';
import type { RoundStatePayload } from '../network/networkTypes';

export const PLAYER_RESPAWN_DELAY_MS = 3000;
const ROUND_TRANSITION_MS = 1600;

export class MatchManager {
  public matchInfo: MatchInfo = {
    roomId: '', myTeam: 'red', opponentName: 'Player 2',
    redBed: true, blueBed: true, redAlive: true, blueAlive: true
  };
  public health = 20;
  public armorTier = 0; // 0: none, 1: chain (20%), 2: iron (40%), 3: diamond (60%)
  public hurtFlashUntil = 0;
  public isRespawning = false;
  public respawnUntil = 0;
  public isRoundTransition = false;
  public roundTransitionUntil = 0;
  public spawnShieldUntil = 0;
  public matchStartedAt = Date.now();
  public stats: MatchPerformanceStats = {
    durationSec: 0,
    kills: 0,
    deaths: 0,
    bedsBroken: 0,
    ownBedLost: false,
    damageDealt: 0,
    damageTaken: 0,
    blocksPlaced: 0,
    blocksBroken: 0,
    finalKill: false,
  };
  private respawnTimer: number | null = null;
  private roundTimer: number | null = null;
  private player: PlayerController;
  private getArenaLocs: () => ArenaLocations | null;
  private onGameOver: (won: boolean, reason?: string) => void;
  private onSyncUI?: () => void;
  private onPlayerRespawn?: () => void;
  private onPlayerDeath?: () => void;
  private onResetRoundLoadout?: () => void;
  private onBotRoundKill?: () => boolean;
  private isServerConnected?: () => boolean;
  private getBot?: () => BotOpponent | null;

  constructor(
    player: PlayerController,
    getArenaLocs: () => ArenaLocations | null,
    onGameOver: (won: boolean, reason?: string) => void,
    onSyncUI?: () => void,
    onPlayerRespawn?: () => void,
    onPlayerDeath?: () => void,
    options?: {
      onResetRoundLoadout?: () => void;
      onBotRoundKill?: () => boolean;
      isServerConnected?: () => boolean;
      getBot?: () => BotOpponent | null;
    }
  ) {
    this.player = player;
    this.getArenaLocs = getArenaLocs;
    this.onGameOver = onGameOver;
    this.onSyncUI = onSyncUI;
    this.onPlayerRespawn = onPlayerRespawn;
    this.onPlayerDeath = onPlayerDeath;
    this.onResetRoundLoadout = options?.onResetRoundLoadout;
    this.onBotRoundKill = options?.onBotRoundKill;
    this.isServerConnected = options?.isServerConnected;
    this.getBot = options?.getBot;
  }

  public activateSpawnShield(durationMs = 500) {
    this.spawnShieldUntil = performance.now() + durationMs;
  }

  public hasSpawnShield(): boolean {
    return performance.now() < this.spawnShieldUntil;
  }

  public clearRespawnTimer() {
    if (this.respawnTimer !== null) {
      clearTimeout(this.respawnTimer);
      this.respawnTimer = null;
    }
    if (this.roundTimer !== null) {
      clearTimeout(this.roundTimer);
      this.roundTimer = null;
    }
    this.isRespawning = false;
    this.respawnUntil = 0;
    this.isRoundTransition = false;
    this.roundTransitionUntil = 0;
    this.spawnShieldUntil = 0;
  }

  public initMatch(
    roomId: string,
    myTeam: Team,
    opponentName: string,
    mapId: MapId = 'classic',
    mode: QueueMode = 'classic',
    roundInfo?: { roundNumber?: number; redRounds?: number; blueRounds?: number; targetRounds?: number }
  ) {
    this.clearRespawnTimer();
    const hasBeds = hasBedsOnMap(mapId);
    const isRoundMode = mapId === 'flat_stone';
    this.matchInfo = {
      roomId, myTeam, opponentName,
      redBed: hasBeds, blueBed: hasBeds, redAlive: true, blueAlive: true,
      mapId, mode,
      roundNumber: isRoundMode ? (roundInfo?.roundNumber ?? 1) : undefined,
      redRounds: isRoundMode ? (roundInfo?.redRounds ?? 0) : undefined,
      blueRounds: isRoundMode ? (roundInfo?.blueRounds ?? 0) : undefined,
      targetRounds: isRoundMode ? (roundInfo?.targetRounds ?? FLAT_STONE_TARGET_ROUNDS) : undefined,
      roundWinner: undefined,
    };
    this.health = 20;
    this.armorTier = mapId === 'flat_stone' ? 3 : 0;
    this.hurtFlashUntil = 0;
    this.spawnShieldUntil = 0;
    this.matchStartedAt = Date.now();
    this.stats = {
      durationSec: 0,
      kills: 0,
      deaths: 0,
      bedsBroken: 0,
      ownBedLost: false,
      damageDealt: 0,
      damageTaken: 0,
      blocksPlaced: 0,
      blocksBroken: 0,
      finalKill: false,
    };
  }

  public recordBlockPlaced() {
    this.stats.blocksPlaced += 1;
  }

  public recordBlockBroken() {
    this.stats.blocksBroken += 1;
  }

  public recordDamageDealt(amount: number) {
    this.stats.damageDealt += Math.max(0, Math.round(amount));
  }

  public getFinalStatsSnapshot(): MatchPerformanceStats {
    const durationSec = Math.max(1, Math.round((Date.now() - this.matchStartedAt) / 1000));
    const ownBedAlive = this.matchInfo.myTeam === 'red' ? this.matchInfo.redBed : this.matchInfo.blueBed;
    return {
      ...this.stats,
      durationSec,
      ownBedLost: this.matchInfo.mapId === 'flat_stone' ? false : (this.stats.ownBedLost || !ownBedAlive),
    };
  }

  public takeDamage(amount: number, dir: THREE.Vector3) {
    if (this.isRespawning || this.isRoundTransition || this.health <= 0 || this.hasSpawnShield()) return;
    sounds.playHit();
    this.player.breakMobileEdgeSafety(1000);
    const reduction = this.armorTier === 3 ? 0.6 : this.armorTier === 2 ? 0.4 : this.armorTier === 1 ? 0.2 : 0;
    const finalDamage = Math.max(1, Math.round(amount * (1 - reduction)));
    this.stats.damageTaken += finalDamage;
    this.health = Math.max(0, this.health - finalDamage);
    this.hurtFlashUntil = performance.now() + 260;
    this.player.applyKnockback(dir, 7.2);
    this.onSyncUI?.();
    if (this.health <= 0) this.handlePlayerDeath();
  }

  private scheduleLocalRoundReset(bot: BotOpponent | null) {
    if (this.roundTimer !== null) {
      clearTimeout(this.roundTimer);
      this.roundTimer = null;
    }
    this.isRoundTransition = true;
    this.roundTransitionUntil = performance.now() + ROUND_TRANSITION_MS;
    this.roundTimer = window.setTimeout(() => {
      this.roundTimer = null;
      this.isRoundTransition = false;
      this.roundTransitionUntil = 0;
      this.matchInfo.roundNumber = (this.matchInfo.roundNumber ?? 1) + 1;
      this.matchInfo.roundWinner = undefined;
      const locs = this.getArenaLocs();
      const myTeam = this.matchInfo.myTeam;
      if (locs) {
        const mySpawn = myTeam === 'red' ? locs.redSpawn : locs.blueSpawn;
        const oppSpawn = myTeam === 'red' ? locs.blueSpawn : locs.redSpawn;
        this.player.teleport(mySpawn, myTeam === 'red' ? 0 : Math.PI);
        this.health = 20;
        this.hurtFlashUntil = 0;
        this.activateSpawnShield(500);
        this.onResetRoundLoadout?.();
        if (bot) bot.respawn(oppSpawn);
      }
      this.onSyncUI?.();
    }, ROUND_TRANSITION_MS);
  }

  public applyServerRoundWon(data: RoundStatePayload) {
    this.matchInfo.roundNumber = data.roundNumber;
    this.matchInfo.redRounds = data.redRounds;
    this.matchInfo.blueRounds = data.blueRounds;
    this.matchInfo.targetRounds = data.targetRounds;
    this.matchInfo.roundWinner = data.roundWinner;
    this.isRoundTransition = true;
    this.roundTransitionUntil = performance.now() + (data.nextRoundInMs ?? ROUND_TRANSITION_MS);
    this.player.setFreeCam(false);
    this.player.clearInputs();
    if (data.roundWinner === this.matchInfo.myTeam) {
      sounds.playClick();
    } else {
      sounds.playHit();
    }
    if (data.shieldDurationMs === 0 && this.matchInfo.roomId.startsWith('rankedbot_')) {
      if (data.roundWinner === this.matchInfo.myTeam) {
        this.handleOpponentWin('final_kill');
      } else {
        this.clearRespawnTimer();
        this.matchInfo.winner = data.roundWinner;
        this.onGameOver(false, 'final_kill');
        this.onSyncUI?.();
      }
      return;
    }
    this.onSyncUI?.();
  }

  public applyServerRoundStarted(
    data: RoundStatePayload,
    bot: BotOpponent | null,
    onResetOpponent?: (pos: THREE.Vector3, shieldDurationMs: number) => void
  ) {
    if (this.roundTimer !== null) {
      clearTimeout(this.roundTimer);
      this.roundTimer = null;
    }
    this.isRoundTransition = false;
    this.roundTransitionUntil = 0;
    this.matchInfo.roundNumber = data.roundNumber;
    this.matchInfo.redRounds = data.redRounds;
    this.matchInfo.blueRounds = data.blueRounds;
    this.matchInfo.targetRounds = data.targetRounds;
    this.matchInfo.roundWinner = undefined;
    const locs = this.getArenaLocs();
    const myTeam = this.matchInfo.myTeam;
    const mySpawn = myTeam === 'red'
      ? (data.redSpawn ? new THREE.Vector3(data.redSpawn.x, data.redSpawn.y, data.redSpawn.z) : locs?.redSpawn)
      : (data.blueSpawn ? new THREE.Vector3(data.blueSpawn.x, data.blueSpawn.y, data.blueSpawn.z) : locs?.blueSpawn);
    const oppSpawn = myTeam === 'red'
      ? (data.blueSpawn ? new THREE.Vector3(data.blueSpawn.x, data.blueSpawn.y, data.blueSpawn.z) : locs?.blueSpawn)
      : (data.redSpawn ? new THREE.Vector3(data.redSpawn.x, data.redSpawn.y, data.redSpawn.z) : locs?.redSpawn);
    if (mySpawn) {
      this.player.teleport(mySpawn, myTeam === 'red' ? 0 : Math.PI);
    }
    this.health = 20;
    this.hurtFlashUntil = 0;
    this.activateSpawnShield(data.shieldDurationMs ?? 500);
    this.onResetRoundLoadout?.();
    if (bot && oppSpawn) {
      bot.respawn(oppSpawn);
    } else if (oppSpawn) {
      onResetOpponent?.(oppSpawn, data.shieldDurationMs ?? 500);
    }
    this.onSyncUI?.();
  }

  public handlePlayerDeath() {
    if (this.isRespawning || this.isRoundTransition) return;
    sounds.playHit();
    this.stats.deaths += 1;
    this.spawnShieldUntil = 0;
    this.player.setFreeCam(false);
    this.player.clearInputs();
    this.onPlayerDeath?.();
    const myTeam = this.matchInfo.myTeam;

    if (this.matchInfo.mapId === 'flat_stone') {
      const oppTeam: Team = myTeam === 'red' ? 'blue' : 'red';
      if (this.isServerConnected?.()) {
        this.isRoundTransition = true;
        this.roundTransitionUntil = performance.now() + ROUND_TRANSITION_MS;
        this.onSyncUI?.();
        return;
      }
      const nextRed = (this.matchInfo.redRounds ?? 0) + (oppTeam === 'red' ? 1 : 0);
      const nextBlue = (this.matchInfo.blueRounds ?? 0) + (oppTeam === 'blue' ? 1 : 0);
      const targetRounds = this.matchInfo.targetRounds ?? FLAT_STONE_TARGET_ROUNDS;
      this.matchInfo.redRounds = nextRed;
      this.matchInfo.blueRounds = nextBlue;
      this.matchInfo.roundWinner = oppTeam;
      if ((oppTeam === 'red' ? nextRed : nextBlue) >= targetRounds) {
        this.matchInfo.winner = oppTeam;
        this.onGameOver(false, 'final_kill');
        this.onSyncUI?.();
      } else {
        this.scheduleLocalRoundReset(this.getBot?.() ?? null);
        this.onSyncUI?.();
      }
      return;
    }

    const bedIntact = myTeam === 'red' ? this.matchInfo.redBed : this.matchInfo.blueBed;

    if (bedIntact) {
      if (this.player.position.y < 8) {
        this.player.position.y = 12;
      }
      this.isRespawning = true;
      this.respawnUntil = performance.now() + PLAYER_RESPAWN_DELAY_MS;
      this.onSyncUI?.();
      this.respawnTimer = window.setTimeout(() => {
        this.respawnTimer = null;
        this.isRespawning = false;
        this.respawnUntil = 0;
        const locs = this.getArenaLocs();
        if (locs) {
          const spawn = myTeam === 'red' ? locs.redSpawn : locs.blueSpawn;
          this.player.teleport(spawn, myTeam === 'red' ? 0 : Math.PI);
          this.health = 20;
          this.onPlayerRespawn?.();
          this.onSyncUI?.();
        }
      }, PLAYER_RESPAWN_DELAY_MS);
    } else {
      if (myTeam === 'red') this.matchInfo.redAlive = false;
      else this.matchInfo.blueAlive = false;
      this.matchInfo.winner = myTeam === 'red' ? 'blue' : 'red';
      sounds.playBedBreak();
      this.onGameOver(false, 'final_kill');
      this.onSyncUI?.();
    }
  }

  public handleOpponentDeath(bot: BotOpponent | null) {
    if (this.isRoundTransition) return;
    this.stats.kills += 1;
    const oppTeam: Team = this.matchInfo.myTeam === 'red' ? 'blue' : 'red';

    if (this.matchInfo.mapId === 'flat_stone') {
      if (this.onBotRoundKill?.()) {
        this.isRoundTransition = true;
        this.roundTransitionUntil = performance.now() + ROUND_TRANSITION_MS;
        this.onSyncUI?.();
        return;
      }
      const myTeam = this.matchInfo.myTeam;
      const nextRed = (this.matchInfo.redRounds ?? 0) + (myTeam === 'red' ? 1 : 0);
      const nextBlue = (this.matchInfo.blueRounds ?? 0) + (myTeam === 'blue' ? 1 : 0);
      const targetRounds = this.matchInfo.targetRounds ?? FLAT_STONE_TARGET_ROUNDS;
      this.matchInfo.redRounds = nextRed;
      this.matchInfo.blueRounds = nextBlue;
      this.matchInfo.roundWinner = myTeam;
      if ((myTeam === 'red' ? nextRed : nextBlue) >= targetRounds) {
        this.stats.finalKill = true;
        this.handleOpponentWin('final_kill');
      } else {
        this.scheduleLocalRoundReset(bot);
        this.onSyncUI?.();
      }
      return;
    }

    const bedIntact = oppTeam === 'red' ? this.matchInfo.redBed : this.matchInfo.blueBed;

    if (bedIntact) {
      if (bot) {
        const locs = this.getArenaLocs();
        if (locs) {
          setTimeout(() => bot.respawn(oppTeam === 'red' ? locs.redSpawn : locs.blueSpawn), 3000);
        }
      }
    } else {
      this.stats.finalKill = true;
      if (oppTeam === 'red') this.matchInfo.redAlive = false;
      else this.matchInfo.blueAlive = false;
      this.handleOpponentWin('final_kill');
    }
  }

  public handleBedDestroyed(team: Team, by?: Team) {
    sounds.playBedBreak();
    if (team === 'red') this.matchInfo.redBed = false;
    if (team === 'blue') this.matchInfo.blueBed = false;
    if (team === this.matchInfo.myTeam) {
      this.stats.ownBedLost = true;
    } else if (!by || by === this.matchInfo.myTeam) {
      this.stats.bedsBroken += 1;
    }
    this.onSyncUI?.();
  }

  public handleOpponentWin(reason = 'final_kill') {
    this.clearRespawnTimer();
    this.matchInfo.winner = this.matchInfo.myTeam;
    sounds.playVictory();
    this.onGameOver(true, reason);
    this.onSyncUI?.();
  }
}
