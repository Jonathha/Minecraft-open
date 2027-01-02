import { BlockType, MapId, QueueMode, Team } from '../../types/game';
import type { ClientReplayData } from '../../types/replay';
import type { MailboxReportItem } from '../../types/mailbox';
import type { LeaderboardEntry, MatchRankResult, PlayerRankProfile } from '../../types/ranking';
import type { KnockoutAcFlagPayload, KnockoutRoomSnapshot } from '../../types/knockout';

export interface QueueStatusPayload {
  inQueue: boolean;
  phase?: 'waiting' | 'starting';
  waitRemainingMs?: number;
  totalWaitMs?: number;
  opponentFound?: boolean;
  opponentName?: string;
  position?: number;
}

export interface OpponentMoveExtra {
  pitch?: number;
  sneaking?: boolean;
  heldItem?: { id: string; type?: string; blockType?: number } | null;
  armorTier?: number;
}

export interface RoundStatePayload {
  roundNumber: number;
  redRounds: number;
  blueRounds: number;
  targetRounds: number;
  roundWinner?: Team;
  nextRoundInMs?: number;
  redSpawn?: { x: number; y: number; z: number };
  blueSpawn?: { x: number; y: number; z: number };
  shieldDurationMs?: number;
}

export interface NetworkCallbacks {
  onQueueStatus?: (status: QueueStatusPayload) => void;
  onMatchFound?: (roomId: string, myTeam: Team, opponentName: string, mapId?: MapId, mode?: QueueMode, roundInfo?: { roundNumber?: number; redRounds?: number; blueRounds?: number; targetRounds?: number }) => void;
  onOpponentMove?: (pos?: { x: number; y: number; z: number }, rot?: number, occluded?: boolean, extra?: OpponentMoveExtra) => void;
  onOpponentSwing?: () => void;
  onOpponentDied?: (team?: Team) => void;
  onOpponentRespawned?: (pos: { x: number; y: number; z: number }, shieldDurationMs?: number) => void;
  onPlayerShield?: (durationMs: number) => void;
  onPlayerEdgeState?: (data: { active: boolean; broken: boolean; reason?: string }) => void;
  onPlayerTeleport?: (pos: { x: number; y: number; z: number }, options?: { smooth?: boolean; reason?: string }) => void;
  onRoundWon?: (data: RoundStatePayload) => void;
  onRoundStarted?: (data: RoundStatePayload) => void;
  onBlockPlaced?: (block: { x: number; y: number; z: number; type: BlockType }) => void;
  onBlockConfirmed?: (block: { x: number; y: number; z: number; type: BlockType }) => void;
  onBlockRejected?: (data: { pos: { x: number; y: number; z: number }; rule?: string; reason?: string; file?: string; error?: string; cause?: string; details?: Record<string, unknown> }) => void;
  onBlockBroken?: (pos: { x: number; y: number; z: number }) => void;
  onBlockBreakRejected?: (data: { pos: { x: number; y: number; z: number }; blockType: BlockType; rule?: string; reason?: string; error?: string; cause?: string }) => void;
  onBedBroken?: (team: Team, by: Team) => void;
  onBedBreakRejected?: (data: { team?: Team; redBed: boolean; blueBed: boolean; rule?: string; reason?: string; error?: string; cause?: string }) => void;
  onShopConfirmed?: (itemId: string) => void;
  onShopRejected?: (data: { itemId?: string; rule?: string; reason?: string; error?: string; cause?: string }) => void;
  onCombatDamage?: (targetTeam: Team, damage: number, dir: { x: number; y: number; z: number }) => void;
  onOpponentLeft?: () => void;
  onMatchEnded?: (data: { winnerTeam?: Team; reason?: string; redRounds?: number; blueRounds?: number; targetRounds?: number }) => void;
  onMatchAborted?: (data: { reason?: string; winnerTeam?: Team }) => void;
  onReportStatus?: (data: { status: string; message: string; alreadyReported?: boolean; roomId?: string; suspicionLevel?: string; suspicionDetected?: boolean }) => void;
  onReplayData?: (replay: ClientReplayData) => void;
  onReplayError?: (message: string) => void;
  onMailboxData?: (data: { items: MailboxReportItem[]; unreadCount: number }) => void;
  onMailboxNotification?: (report: MailboxReportItem) => void;
  onRankProfile?: (data: { profile: PlayerRankProfile; position: number | null }) => void;
  onRankLeaderboard?: (data: { entries: LeaderboardEntry[]; totalPlayers: number; selfPosition: number | null; selfProfile: PlayerRankProfile | null }) => void;
  onMatchRankResult?: (result: MatchRankResult) => void;
  onConnectionChange?: (connected: boolean) => void;
  onAntiCheatFlag?: (data: { rule: string; details: string; vl: number; category?: string; error?: string; file?: string; cause?: string; playerPos?: { x: number; y: number; z: number }; blockSupport?: string; ping?: number; fps?: number; rttInfo?: string; timestamp?: number }) => void;
  onAntiCheatBan?: (reason: string, vl: number) => void;
  onAntiCheatKick?: (reason: string) => void;
  onPingUpdate?: (ping: number) => void;
  onKnockoutState?: (snapshot: KnockoutRoomSnapshot) => void;
  onKnockoutImpact?: (data: { x: number; z: number; intensity: number }) => void;
  onKnockoutEliminated?: (data: { victimId: string; victimName: string; killerId: string | null; x: number; z: number }) => void;
  onKnockoutLaunch?: (data: { round: number }) => void;
  onKnockoutAcFlag?: (data: KnockoutAcFlagPayload) => void;
  onKnockoutLeft?: () => void;
}
