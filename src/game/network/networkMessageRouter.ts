import { BlockType, MapId, QueueMode, Team } from '../../types/game';
import { NetworkCallbacks } from './networkClient';

export function routeIncomingNetworkMessage(
  msg: Record<string, unknown>,
  callbacks: NetworkCallbacks,
  onClearQueueTimer?: () => void
) {
  if (msg.type === 'queue:status') {
    callbacks.onQueueStatus?.({
      inQueue: !!msg.inQueue,
      phase: msg.phase === 'starting' ? 'starting' : 'waiting',
      waitRemainingMs: typeof msg.waitRemainingMs === 'number' ? msg.waitRemainingMs : undefined,
      totalWaitMs: typeof msg.totalWaitMs === 'number' ? msg.totalWaitMs : undefined,
      opponentFound: typeof msg.opponentFound === 'boolean' ? msg.opponentFound : undefined,
      opponentName: typeof msg.opponentName === 'string' ? msg.opponentName : undefined,
      position: typeof msg.position === 'number' ? msg.position : undefined,
    });
  } else if (msg.type === 'match:found') {
    onClearQueueTimer?.();
    callbacks.onQueueStatus?.({ inQueue: false });
    callbacks.onMatchFound?.(
      msg.roomId as string,
      msg.team as Team,
      (msg.opponentName as string) || 'Player 2',
      msg.mapId as MapId | undefined,
      msg.mode as QueueMode | undefined,
      {
        roundNumber: typeof msg.roundNumber === 'number' ? msg.roundNumber : undefined,
        redRounds: typeof msg.redRounds === 'number' ? msg.redRounds : undefined,
        blueRounds: typeof msg.blueRounds === 'number' ? msg.blueRounds : undefined,
        targetRounds: typeof msg.targetRounds === 'number' ? msg.targetRounds : undefined,
      }
    );
  } else if (msg.type === 'player:moved') {
    callbacks.onOpponentMove?.(
      msg.pos as { x: number; y: number; z: number } | undefined,
      typeof msg.rot === 'number' ? msg.rot : 0,
      typeof msg.occluded === 'boolean' ? msg.occluded : undefined,
      {
        pitch: typeof msg.pitch === 'number' ? msg.pitch : undefined,
        sneaking: typeof msg.sneaking === 'boolean' ? msg.sneaking : undefined,
        heldItem: msg.heldItem === null
          ? null
          : (msg.heldItem && typeof msg.heldItem === 'object' ? (msg.heldItem as { id: string; type?: string; blockType?: number }) : undefined),
        armorTier: typeof msg.armorTier === 'number' ? msg.armorTier : undefined,
      }
    );
  } else if (msg.type === 'player:swung') {
    callbacks.onOpponentSwing?.();
  } else if (msg.type === 'player:died') {
    callbacks.onOpponentDied?.(msg.team as Team | undefined);
  } else if (msg.type === 'player:respawned') {
    if (msg.pos) {
      callbacks.onOpponentRespawned?.(
        msg.pos as { x: number; y: number; z: number },
        typeof msg.shieldDurationMs === 'number' ? msg.shieldDurationMs : 500
      );
    }
  } else if (msg.type === 'player:shield') {
    if (msg.active && typeof msg.durationMs === 'number') {
      callbacks.onPlayerShield?.(msg.durationMs);
    }
  } else if (msg.type === 'player:edge_state') {
    callbacks.onPlayerEdgeState?.({
      active: Boolean(msg.active),
      broken: Boolean(msg.broken),
      reason: typeof msg.reason === 'string' ? msg.reason : undefined,
    });
  } else if (msg.type === 'player:teleport') {
    callbacks.onPlayerTeleport?.(msg.pos as { x: number; y: number; z: number }, {
      smooth: Boolean(msg.smooth),
      reason: typeof msg.reason === 'string' ? msg.reason : undefined,
    });
  } else if (msg.type === 'round:won') {
    callbacks.onRoundWon?.({
      roundNumber: typeof msg.roundNumber === 'number' ? msg.roundNumber : 1,
      redRounds: typeof msg.redRounds === 'number' ? msg.redRounds : 0,
      blueRounds: typeof msg.blueRounds === 'number' ? msg.blueRounds : 0,
      targetRounds: typeof msg.targetRounds === 'number' ? msg.targetRounds : 4,
      roundWinner: msg.roundWinner === 'red' || msg.roundWinner === 'blue' ? msg.roundWinner : undefined,
      nextRoundInMs: typeof msg.transitionMs === 'number' ? msg.transitionMs : (typeof msg.nextRoundInMs === 'number' ? msg.nextRoundInMs : 1600),
      shieldDurationMs: msg.matchOver ? 0 : undefined,
    });
  } else if (msg.type === 'round:started') {
    callbacks.onRoundStarted?.({
      roundNumber: typeof msg.roundNumber === 'number' ? msg.roundNumber : 1,
      redRounds: typeof msg.redRounds === 'number' ? msg.redRounds : 0,
      blueRounds: typeof msg.blueRounds === 'number' ? msg.blueRounds : 0,
      targetRounds: typeof msg.targetRounds === 'number' ? msg.targetRounds : 4,
      redSpawn: msg.redSpawn as { x: number; y: number; z: number } | undefined,
      blueSpawn: msg.blueSpawn as { x: number; y: number; z: number } | undefined,
      shieldDurationMs: typeof msg.shieldDurationMs === 'number' ? msg.shieldDurationMs : 500,
    });
  } else if (msg.type === 'block:placed') {
    callbacks.onBlockPlaced?.(msg.block as { x: number; y: number; z: number; type: BlockType });
  } else if (msg.type === 'block:confirmed') {
    callbacks.onBlockConfirmed?.(msg.block as { x: number; y: number; z: number; type: BlockType });
  } else if (msg.type === 'block:rejected') {
    callbacks.onBlockRejected?.({
      pos: msg.pos as { x: number; y: number; z: number },
      rule: msg.rule as string | undefined,
      reason: msg.reason as string | undefined,
      file: msg.file as string | undefined,
      error: msg.error as string | undefined,
      cause: msg.cause as string | undefined,
      details: msg.details as Record<string, unknown> | undefined,
    });
  } else if (msg.type === 'block:broken') {
    callbacks.onBlockBroken?.(msg.pos as { x: number; y: number; z: number });
  } else if (msg.type === 'block:break_rejected') {
    callbacks.onBlockBreakRejected?.({
      pos: msg.pos as { x: number; y: number; z: number },
      blockType: typeof msg.blockType === 'number' ? (msg.blockType as BlockType) : BlockType.AIR,
      rule: msg.rule as string | undefined,
      reason: msg.reason as string | undefined,
      error: msg.error as string | undefined,
      cause: msg.cause as string | undefined,
    });
  } else if (msg.type === 'bed:broken') {
    callbacks.onBedBroken?.(msg.team as Team, msg.by as Team);
  } else if (msg.type === 'bed:break_rejected') {
    callbacks.onBedBreakRejected?.({
      team: msg.team === 'red' || msg.team === 'blue' ? msg.team : undefined,
      redBed: typeof msg.redBed === 'boolean' ? msg.redBed : true,
      blueBed: typeof msg.blueBed === 'boolean' ? msg.blueBed : true,
      rule: msg.rule as string | undefined,
      reason: msg.reason as string | undefined,
      error: msg.error as string | undefined,
      cause: msg.cause as string | undefined,
    });
  } else if (msg.type === 'shop:confirmed') {
    callbacks.onShopConfirmed?.(typeof msg.itemId === 'string' ? msg.itemId : '');
  } else if (msg.type === 'shop:rejected') {
    callbacks.onShopRejected?.({
      itemId: typeof msg.itemId === 'string' ? msg.itemId : undefined,
      rule: msg.rule as string | undefined,
      reason: msg.reason as string | undefined,
      error: msg.error as string | undefined,
      cause: msg.cause as string | undefined,
    });
  } else if (msg.type === 'combat:damage') {
    callbacks.onCombatDamage?.(
      msg.targetTeam as Team,
      msg.damage as number,
      msg.dir as { x: number; y: number; z: number }
    );
  } else if (msg.type === 'anticheat:flag') {
    callbacks.onAntiCheatFlag?.(msg as any);
  } else if (msg.type === 'anticheat:ban') {
    callbacks.onAntiCheatBan?.((msg.reason as string) || 'Banido pelo Anti-Cheat', typeof msg.vl === 'number' ? msg.vl : 10);
  } else if (msg.type === 'anticheat:kick') {
    callbacks.onAntiCheatKick?.((msg.reason as string) || 'Expulso pelo Anti-Cheat');
  } else if (msg.type === 'ping:reply') {
    if (typeof msg.clientTime === 'number') {
      const ping = Math.round(performance.now() - msg.clientTime);
      callbacks.onPingUpdate?.(ping);
    }
  } else if (msg.type === 'opponent:left') {
    callbacks.onOpponentLeft?.();
  } else if (msg.type === 'match:ended') {
    callbacks.onMatchEnded?.({
      winnerTeam: msg.winnerTeam === 'red' || msg.winnerTeam === 'blue' ? msg.winnerTeam : undefined,
      reason: typeof msg.reason === 'string' ? msg.reason : undefined,
      redRounds: typeof msg.redRounds === 'number' ? msg.redRounds : undefined,
      blueRounds: typeof msg.blueRounds === 'number' ? msg.blueRounds : undefined,
      targetRounds: typeof msg.targetRounds === 'number' ? msg.targetRounds : undefined,
    });
  } else if (msg.type === 'match:aborted') {
    callbacks.onMatchAborted?.({
      reason: typeof msg.reason === 'string' ? msg.reason : undefined,
      winnerTeam: msg.winnerTeam === 'red' || msg.winnerTeam === 'blue' ? msg.winnerTeam : undefined,
    });
  } else if (msg.type === 'report:status') {
    callbacks.onReportStatus?.({
      status: typeof msg.status === 'string' ? msg.status : 'monitoring',
      message: typeof msg.message === 'string' ? msg.message : '',
      alreadyReported: Boolean(msg.alreadyReported),
      roomId: typeof msg.roomId === 'string' ? msg.roomId : undefined,
      suspicionLevel: typeof msg.suspicionLevel === 'string' ? msg.suspicionLevel : undefined,
      suspicionDetected: Boolean(msg.suspicionDetected),
    });
  } else if (msg.type === 'replay:data') {
    if (msg.replay && typeof msg.replay === 'object') {
      callbacks.onReplayData?.(msg.replay as any);
    }
  } else if (msg.type === 'replay:error') {
    callbacks.onReplayError?.(typeof msg.message === 'string' ? msg.message : 'Replay indisponível.');
  } else if (msg.type === 'mailbox:data') {
    const items = Array.isArray(msg.items) ? (msg.items as any[]) : [];
    const unreadCount = typeof msg.unreadCount === 'number' ? msg.unreadCount : 0;
    callbacks.onMailboxData?.({ items, unreadCount });
  } else if (msg.type === 'mailbox:notification') {
    if (msg.report && typeof msg.report === 'object') {
      callbacks.onMailboxNotification?.(msg.report as any);
    }
  } else if (msg.type === 'rank:profile') {
    if (msg.profile && typeof msg.profile === 'object') {
      callbacks.onRankProfile?.({
        profile: msg.profile as any,
        position: typeof msg.position === 'number' ? msg.position : null,
      });
    }
  } else if (msg.type === 'rank:leaderboard') {
    callbacks.onRankLeaderboard?.({
      entries: Array.isArray(msg.entries) ? (msg.entries as any[]) : [],
      totalPlayers: typeof msg.totalPlayers === 'number' ? msg.totalPlayers : 0,
      selfPosition: typeof msg.selfPosition === 'number' ? msg.selfPosition : null,
      selfProfile: msg.selfProfile && typeof msg.selfProfile === 'object' ? (msg.selfProfile as any) : null,
    });
  } else if (msg.type === 'rank:match_result') {
    if (msg.result && typeof msg.result === 'object') {
      callbacks.onMatchRankResult?.(msg.result as any);
    }
  } else if (msg.type === 'knockout:state') {
    if (msg.snapshot && typeof msg.snapshot === 'object') {
      callbacks.onKnockoutState?.(msg.snapshot as any);
    }
  } else if (msg.type === 'knockout:impact') {
    callbacks.onKnockoutImpact?.({
      x: typeof msg.x === 'number' ? msg.x : 0,
      z: typeof msg.z === 'number' ? msg.z : 0,
      intensity: typeof msg.intensity === 'number' ? msg.intensity : 0.5,
    });
  } else if (msg.type === 'knockout:eliminated') {
    callbacks.onKnockoutEliminated?.({
      victimId: typeof msg.victimId === 'string' ? msg.victimId : '',
      victimName: typeof msg.victimName === 'string' ? msg.victimName : 'Jogador',
      killerId: typeof msg.killerId === 'string' ? msg.killerId : null,
      x: typeof msg.x === 'number' ? msg.x : 0,
      z: typeof msg.z === 'number' ? msg.z : 0,
    });
  } else if (msg.type === 'knockout:launch') {
    callbacks.onKnockoutLaunch?.({
      round: typeof msg.round === 'number' ? msg.round : 1,
    });
  } else if (msg.type === 'knockout:ac_flag') {
    callbacks.onKnockoutAcFlag?.({
      rule: typeof msg.rule === 'string' ? msg.rule : 'KO_AC',
      reason: typeof msg.reason === 'string' ? msg.reason : 'Ação rejeitada pelo anti-cheat.',
      vl: typeof msg.vl === 'number' ? msg.vl : 0,
      maxVl: typeof msg.maxVl === 'number' ? msg.maxVl : 8,
      kicked: Boolean(msg.kicked),
      timestamp: typeof msg.timestamp === 'number' ? msg.timestamp : Date.now(),
    });
  } else if (msg.type === 'knockout:left') {
    callbacks.onKnockoutLeft?.();
  }
}
