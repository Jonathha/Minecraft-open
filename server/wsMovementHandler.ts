import { ClientSocket, send } from './matchmaking';
import { ServerAntiCheatEngine } from './anticheat/serverAntiCheat';
import { PredictionAntiCheat } from './anticheat/predictionAntiCheat';
import { handleServerViolation } from './anticheat/serverViolationHandler';
import { rollbackLastPlacedBlock } from './wsRollbackBlock';
import { broadcastMovementWithAntiEsp } from './wsAntiEspHelper';
import {
  clampOutsideWallAlongSegment,
  didSweepCrossSolidWall,
  doesPlayerOverlapSolid,
  findNearestSafeClearPos,
  getArenaBarriers,
} from './anticheat/serverWorldBlocks';
import { computeForcedFallPos } from './anticheat/airGravitySimulator';
import { findServerSupportTopY } from './anticheat/groundCheck';
import { updateMobileEdgeSafetyOnServer } from './anticheat/mobileEdgeSafety';
import { runAimbotMovementAnalysis } from './anticheat/aimbotCheckHandler';
import { recordReplayEvent } from './replayRecorder';

function recordMoveFrame(ws: ClientSocket, roomId: string, msg: any) {
  if (!ws.team || !msg.pos) return;
  recordReplayEvent(roomId, {
    type: 'move',
    team: ws.team,
    pos: { x: msg.pos.x, y: msg.pos.y, z: msg.pos.z },
    yaw: typeof msg.rot === 'number' && Number.isFinite(msg.rot) ? msg.rot : 0,
    pitch: typeof msg.pitch === 'number' && Number.isFinite(msg.pitch) ? Math.max(-1.5708, Math.min(1.5708, msg.pitch)) : 0,
    sneaking: Boolean(msg.keys?.sneak),
    heldItem: msg.heldItem && typeof msg.heldItem.id === 'string'
      ? {
          id: msg.heldItem.id,
          type: typeof msg.heldItem.type === 'string' ? msg.heldItem.type : undefined,
          blockType: typeof msg.heldItem.blockType === 'number' ? msg.heldItem.blockType : undefined,
        }
      : null,
    armorTier: typeof msg.armorTier === 'number' ? msg.armorTier : 0,
  });
}

export function handlePlayerMovement(
  ws: ClientSocket,
  roomId: string,
  match: any,
  msg: any,
  antiCheat: ServerAntiCheatEngine
) {
  if (!msg.pos) return;
  const pData = ws.id ? antiCheat.getPlayerData(ws.id) : undefined;
  if (pData?.awaitingRespawn) {
    pData.pendingSetback = undefined;
    pData.airStallSimulated = false;
    pData.airSim = undefined;
    pData.lastPosTime = Date.now();
    return;
  }
  if (pData) {
    if (typeof msg.ping === 'number') pData.lastPing = Math.round(msg.ping);
    if (typeof msg.fps === 'number') pData.lastFps = Math.round(msg.fps);
    pData.lastClientGrounded = Boolean(msg.isGrounded);
    pData.lastSneaking = Boolean(msg.keys?.sneak);
    if (typeof msg.pitch === 'number' && Number.isFinite(msg.pitch)) pData.lastPitch = Math.max(-1.5708, Math.min(1.5708, msg.pitch));
    pData.lastHeldItem = msg.heldItem && typeof msg.heldItem.id === 'string'
      ? {
          id: msg.heldItem.id,
          type: typeof msg.heldItem.type === 'string' ? msg.heldItem.type : undefined,
          blockType: typeof msg.heldItem.blockType === 'number' ? msg.heldItem.blockType : undefined,
        }
      : null;
  }
  if (msg.isTeleport && pData) {
    // Só aceita isTeleport se o servidor autorizou o teleporte previamente (ex: pérola validada ou respawn)
    if (pData.teleportBypassUntil && Date.now() < pData.teleportBypassUntil) {
      const tpNow = Date.now();
      const safeTpPos = doesPlayerOverlapSolid(msg.pos, match?.blocks, {
        recentPlacedBlocks: pData.recentPlacedBlocks,
        now: tpNow,
        mapId: match?.mapId,
      })
        ? findNearestSafeClearPos(pData.lastLegitGroundedPos || pData.lastPos, msg.pos, match?.blocks, match?.mapId, pData.recentPlacedBlocks, tpNow)
        : { ...msg.pos };
      pData.lastPos = { ...safeTpPos };
      pData.lastPosTime = tpNow;
      pData.lastLegitGroundedPos = { ...safeTpPos };
      pData.lastGroundY = safeTpPos.y;
      pData.airTicks = 0;
      pData.speedSamples = [];
      pData.speedViolationScore = 0;
      pData.posHistory = [{ pos: { ...safeTpPos }, timestamp: tpNow }];
      if (ws.id) PredictionAntiCheat.handleRespawn(ws.id, safeTpPos);
    }
  }
  const now = Date.now();
  const lastValidPos = pData && pData.lastPos ? { ...pData.lastPos } : undefined;
  const { barrierZ, barrierX } = getArenaBarriers(match?.mapId);
  if (match?.mapId === 'flat_stone' && barrierX !== null) {
    const outsidePerimeter = Math.abs(msg.pos.z) > barrierZ - 0.16 || Math.abs(msg.pos.x) > barrierX - 0.16;
    const belowLimbo = msg.pos.y < 10.35 && (!pData?.teleportBypassUntil || now >= pData.teleportBypassUntil);
    if (outsidePerimeter || belowLimbo) {
      const maxSafeX = barrierX - 0.65;
      const maxSafeZ = barrierZ - 0.65;
      const anchor = pData?.lastLegitGroundedPos || lastValidPos || { x: 0, y: 10.5, z: 0 };
      const safePos = {
        x: Math.max(-maxSafeX, Math.min(maxSafeX, anchor.x)),
        y: Math.max(10.5, anchor.y),
        z: Math.max(-maxSafeZ, Math.min(maxSafeZ, anchor.z)),
      };
      send(ws, 'player:teleport', { pos: safePos, smooth: true, reason: 'limbo_barrier' });
      if (pData) {
        const graceMs = Math.max(900, ((pData.lastPing || 200) * 2) + 450);
        pData.pendingSetback = { pos: { ...safePos }, until: now + graceMs };
        pData.lastPos = { ...safePos };
        pData.lastPosTime = now;
        if (ws.id) {
          PredictionAntiCheat.handleSetbackAck(ws.id, safePos, 0);
        }
        if (!pData.lastBarrierBypassViolationAt || now - pData.lastBarrierBypassViolationAt >= 450) {
          pData.lastBarrierBypassViolationAt = now;
          handleServerViolation(ws, pData, {
            category: 'TELEPORT',
            rule: 'Arena Barrier / Limbo Bypass',
            weight: 2.5,
            details: `Tentativa de ultrapassar a barreira invisível ou pular no limbo em 1v1 (X=${msg.pos.x.toFixed(2)}, Y=${msg.pos.y.toFixed(2)}, Z=${msg.pos.z.toFixed(2)})`,
            timestamp: now,
            file: 'server/wsMovementHandler.ts',
            error: 'ERR_ARENA_BARRIER_BYPASS',
            cause: 'A barreira invisível ao redor da arena impede saída do perímetro ou queda no limbo.',
          }, ServerAntiCheatEngine.KICK_VL_THRESHOLD);
        }
      }
      return;
    }
  } else if (Math.abs(msg.pos.z) > barrierZ || (barrierX !== null && Math.abs(msg.pos.x) > barrierX)) {
    if (lastValidPos) send(ws, 'player:teleport', { pos: lastValidPos });
    return;
  }
  if (pData && pData.airStallSimulated) {
    const stalledAboveSim = msg.pos.y > pData.lastPos.y + 0.45 && !(pData.knockbackUntil && now < pData.knockbackUntil);
    const supportTopY = stalledAboveSim
      ? findServerSupportTopY(pData.lastPos.x, pData.lastPos.y, pData.lastPos.z, match?.blocks)
      : null;
    const isLegitGroundJumpRecovery =
      supportTopY !== null &&
      pData.lastPos.y <= supportTopY + 0.08 &&
      msg.pos.y <= supportTopY + 1.78;
    pData.airStallSimulated = false;
    pData.stallSimVelX = 0;
    pData.stallSimVelZ = 0;
    if (stalledAboveSim && !isLegitGroundJumpRecovery && (!pData.teleportBypassUntil || now >= pData.teleportBypassUntil)) {
      const fallenPos = { ...pData.lastPos };
      pData.pendingSetback = { pos: fallenPos, until: now + Math.max(900, ((pData.lastPing || 200) * 2) + 450) };
      pData.lastPosTime = now;
      send(ws, 'player:teleport', { pos: fallenPos });
      if (ws.id) PredictionAntiCheat.handleSetbackAck(ws.id, fallenPos, pData.airSim?.simVelY ?? -5.0);
      handleServerViolation(ws, pData, {
        category: 'FLY',
        rule: 'Air Freeze / Mid-Air Packet Stall',
        weight: 4.5,
        details: `Tentou permanecer congelado no ar após pausa de pacotes (clienteY=${msg.pos.y.toFixed(2)}, servidorY=${fallenPos.y.toFixed(2)})`,
        timestamp: now,
        file: 'server/wsMovementHandler.ts',
        error: 'ERR_AIR_FREEZE_STALL',
        cause: 'O servidor aplicou gravidade durante a interrupção de pacotes e impediu flutuação no ar.',
      }, ServerAntiCheatEngine.KICK_VL_THRESHOLD);
      return;
    }
  }
  if (pData && pData.pendingSetback) {
    if (pData.airSim?.forcedFallActive && msg.pos.y > pData.pendingSetback.pos.y + 0.25) {
      const nextDrop = computeForcedFallPos(pData, pData.pendingSetback.pos, 0.05, match?.blocks);
      pData.pendingSetback = { pos: nextDrop, until: now + Math.max(900, ((pData.lastPing || 200) * 2) + 450) };
      pData.lastPos = { ...nextDrop };
      pData.lastPosTime = now;
      send(ws, 'player:teleport', { pos: nextDrop });
      return;
    }
    const distToSetback = Math.hypot(
      msg.pos.x - pData.pendingSetback.pos.x,
      msg.pos.y - pData.pendingSetback.pos.y,
      msg.pos.z - pData.pendingSetback.pos.z
    );
    const ackClear = !doesPlayerOverlapSolid(msg.pos, match?.blocks, {
      recentPlacedBlocks: pData.recentPlacedBlocks,
      now,
      mapId: match?.mapId,
    });
    const ackCrossedWall =
      ackClear &&
      didSweepCrossSolidWall(pData.pendingSetback.pos, msg.pos, match?.blocks, pData.recentPlacedBlocks, now, match?.mapId);
    const isNoclipSetback = pData.pendingSetback.reason === 'noclip_wall';
    const horizDistToSetback = Math.hypot(
      msg.pos.x - pData.pendingSetback.pos.x,
      msg.pos.z - pData.pendingSetback.pos.z
    );
    const isValidDownwardSlide =
      isNoclipSetback &&
      !pData.airSim?.forcedFallActive &&
      horizDistToSetback <= 0.45 &&
      msg.pos.y <= pData.pendingSetback.pos.y + 0.05 &&
      pData.pendingSetback.pos.y - msg.pos.y <= 2.5;

    if ((distToSetback <= 0.65 || isValidDownwardSlide) && ackClear && !ackCrossedWall) {
      const carryVelY = isValidDownwardSlide ? Math.min(0, pData.airSim?.simVelY ?? 0) : 0;
      pData.pendingSetback = undefined;
      if (pData.airSim?.forcedFallActive) {
        pData.airSim.forcedFallActive = false;
        pData.airSim.simY = msg.pos.y;
        pData.airSim.simVelY = 0;
        pData.airSim.airCeilingY = msg.pos.y + 0.08;
      }
      pData.lastPos = { ...msg.pos };
      pData.lastPosTime = now;
      pData.lastRot = msg.rot || 0;
      if (!isValidDownwardSlide) {
        pData.airTicks = 0;
        pData.hoverTicks = 0;
        pData.lastDY = 0;
      }
      pData.speedSamples = [];
      pData.posHistory = [{ pos: { ...msg.pos }, timestamp: now }];
      if (ws.id) {
        PredictionAntiCheat.handleSetbackAck(ws.id, msg.pos, carryVelY);
      }
      recordMoveFrame(ws, roomId, msg);
      broadcastMovementWithAntiEsp(ws, roomId, match, msg, antiCheat);
      return;
    }

    // Keep lastPosTime fresh while client is actively sending packets during setback so stall physics won't override it
    pData.lastPosTime = now;

    if (isNoclipSetback && (!ackClear || ackCrossedWall)) {
      const clampedPos = clampOutsideWallAlongSegment(
        pData.pendingSetback.pos,
        msg.pos,
        match?.blocks,
        pData.recentPlacedBlocks,
        now,
        match?.mapId
      );
      pData.pendingSetback.pos = { ...clampedPos };
      pData.lastPos = { ...clampedPos };
      pData.noclipBlockCombatUntil = now + 700;
      if (ws.id) {
        PredictionAntiCheat.handleSetbackAck(ws.id, clampedPos, Math.min(0, pData.airSim?.simVelY ?? 0));
      }
      if (!pData.pendingSetback.lastResendAt || now - pData.pendingSetback.lastResendAt >= 100) {
        pData.pendingSetback.lastResendAt = now;
        pData.pendingSetback.until = now + Math.max(900, ((pData.lastPing || 200) * 2) + 450);
        send(ws, 'player:teleport', { pos: clampedPos, reason: 'noclip_wall' });
      }
      return;
    }

    if (now < pData.pendingSetback.until) {
      return;
    }
    const retryPos = { ...pData.pendingSetback.pos };
    pData.pendingSetback.lastResendAt = now;
    pData.pendingSetback.until = now + Math.max(900, ((pData.lastPing || 200) * 2) + 450);
    send(ws, 'player:teleport', { pos: retryPos, reason: pData.pendingSetback.reason });
    return;
  }

  if (pData) {
    const edgeRes = updateMobileEdgeSafetyOnServer(
      pData,
      msg.pos,
      Boolean(msg.isMobile),
      Boolean(msg.keys?.sneak),
      Boolean(msg.keys?.jump),
      typeof msg.isGrounded === 'boolean' ? msg.isGrounded : undefined,
      now,
      match?.blocks
    );
    if (edgeRes.stateChanged || edgeRes.reason) {
      send(ws, 'player:edge_state', {
        active: edgeRes.active,
        broken: edgeRes.broken,
        reason: edgeRes.reason,
      });
    }
  }

  // Anti-Noclip autoritativo ANTES de Fly/FakeLag/TP: impede atravessar ou entrar em paredes sob knockback, lag, rajada ou bypass
  if (pData) {
    const isAuthorizedTp = Boolean(pData.teleportBypassUntil && now < pData.teleportBypassUntil);
    const overlapsWall = doesPlayerOverlapSolid(msg.pos, match?.blocks, {
      recentPlacedBlocks: pData.recentPlacedBlocks,
      now,
      mapId: match?.mapId,
    });
    const sweptThroughWall =
      !pData.isFirstPacket &&
      !isAuthorizedTp &&
      Boolean(lastValidPos) &&
      didSweepCrossSolidWall(lastValidPos!, msg.pos, match?.blocks, pData.recentPlacedBlocks, now, match?.mapId);

    if (overlapsWall || sweptThroughWall) {
      const anchor =
        lastValidPos &&
        !doesPlayerOverlapSolid(lastValidPos, match?.blocks, { recentPlacedBlocks: pData.recentPlacedBlocks, now, mapId: match?.mapId })
          ? lastValidPos
          : pData.lastLegitGroundedPos &&
              !doesPlayerOverlapSolid(pData.lastLegitGroundedPos, match?.blocks, { recentPlacedBlocks: pData.recentPlacedBlocks, now, mapId: match?.mapId })
            ? pData.lastLegitGroundedPos
            : findNearestSafeClearPos(lastValidPos || pData.lastPos, msg.pos, match?.blocks, match?.mapId, pData.recentPlacedBlocks, now);
      const safePos = clampOutsideWallAlongSegment(
        anchor,
        msg.pos,
        match?.blocks,
        pData.recentPlacedBlocks,
        now,
        match?.mapId
      );
      const graceMs = Math.max(900, ((pData.lastPing || 200) * 2) + 450);
      const carryVelY = safePos.y < anchor.y ? Math.min(0, pData.airSim?.simVelY ?? 0) : 0;

      pData.noclipBlockCombatUntil = now + 700;
      pData.pendingSetback = { pos: { ...safePos }, until: now + graceMs, reason: 'noclip_wall', lastResendAt: now };
      pData.lastPos = { ...safePos };
      pData.lastPosTime = now;
      pData.teleportBypassUntil = 0;
      pData.isFirstPacket = false;
      if (safePos.y >= anchor.y) {
        pData.airTicks = 0;
        pData.hoverTicks = 0;
        pData.lastDY = 0;
      }
      pData.speedSamples = [];
      pData.posHistory = [{ pos: { ...safePos }, timestamp: now }];
      send(ws, 'player:teleport', { pos: safePos, reason: 'noclip_wall' });
      if (ws.id) {
        PredictionAntiCheat.handleSetbackAck(ws.id, safePos, carryVelY);
      }
      if (!pData.lastNoclipViolationAt || now - pData.lastNoclipViolationAt >= 300) {
        pData.lastNoclipViolationAt = now;
        handleServerViolation(ws, pData, {
          category: 'TELEPORT',
          rule: 'Wall Clipping / Noclip',
          weight: 4.0,
          details: `Tentativa de atravessar ou entrar em bloco sólido (X=${msg.pos.x.toFixed(2)}, Y=${msg.pos.y.toFixed(2)}, Z=${msg.pos.z.toFixed(2)})`,
          timestamp: now,
          playerPos: { x: Number(msg.pos.x.toFixed(2)), y: Number(msg.pos.y.toFixed(2)), z: Number(msg.pos.z.toFixed(2)) },
          file: 'server/wsMovementHandler.ts',
          error: 'ERR_NOCLIP_WALL',
          cause: sweptThroughWall
            ? 'O servidor detectou travessia varrida através de uma parede sólida.'
            : 'O servidor detectou sobreposição horizontal com um bloco sólido (Noclip).',
        }, ServerAntiCheatEngine.KICK_VL_THRESHOLD);
      }
      return;
    }
  }

  const check = antiCheat.processMovement(ws, msg.pos, msg.rot || 0, match.blocks, msg.keys, msg.isGrounded);
  if (!check.allowed) {
    rollbackLastPlacedBlock(roomId, match, pData);
    const targetPos = check.setbackPos || (pData && pData.lastLegitGroundedPos ? pData.lastLegitGroundedPos : lastValidPos);
    if (targetPos) {
      send(ws, 'player:teleport', { pos: targetPos });
      if (pData) {
        const graceMs = Math.max(900, ((pData.lastPing || 200) * 2) + 450);
        pData.pendingSetback = { pos: { ...targetPos }, until: now + graceMs };
        pData.lastPos = { ...targetPos };
        pData.lastPosTime = now;
        pData.teleportBypassUntil = 0;
        pData.isFirstPacket = false;
        pData.airTicks = 0;
        pData.hoverTicks = 0;
        pData.hoverBuffer = 0;
        pData.fallBoostBuffer = 0;
        pData.highJumpBuffer = 0;
        pData.speedViolationScore = 0;
        pData.speedSamples = [];
        pData.lastDY = 0;
        pData.posHistory = [{ pos: { ...targetPos }, timestamp: now }];
        if (ws.id) {
          PredictionAntiCheat.handleSetbackAck(
            ws.id,
            targetPos,
            pData.airSim?.forcedFallActive ? pData.airSim.simVelY : 0
          );
        }
      }
    }
    if (pData && check.violation) {
      handleServerViolation(ws, pData, check.violation, ServerAntiCheatEngine.KICK_VL_THRESHOLD);
    }
    return;
  }

  if (pData && lastValidPos) {
    const predCheck = PredictionAntiCheat.validateMovement(pData, msg.pos, msg.rot || 0, msg.keys, msg.isGrounded, msg.dt, msg.velocity, match.blocks);
    if (!predCheck.allowed && predCheck.violation) {
      rollbackLastPlacedBlock(roomId, match, pData);
      if (predCheck.violation.error === 'ERR_NOCLIP_WALL') {
        pData.noclipBlockCombatUntil = now + 700;
      }
      const teleportPos = predCheck.setbackPos || (pData.lastLegitGroundedPos ? pData.lastLegitGroundedPos : lastValidPos);
      send(ws, 'player:teleport', { pos: teleportPos });
      const graceMs = Math.max(900, ((pData.lastPing || 200) * 2) + 450);
      pData.pendingSetback = { pos: { ...teleportPos }, until: now + graceMs };
      pData.lastPos = { ...teleportPos };
      pData.lastPosTime = now;
      pData.teleportBypassUntil = 0;
      pData.isFirstPacket = false;
      pData.airTicks = 0;
      pData.hoverTicks = 0;
      pData.hoverBuffer = 0;
      pData.fallBoostBuffer = 0;
      pData.highJumpBuffer = 0;
      pData.speedViolationScore = 0;
      pData.speedSamples = [];
      pData.lastDY = 0;
      pData.posHistory = [{ pos: { ...teleportPos }, timestamp: now }];
      if (ws.id) {
        PredictionAntiCheat.handleSetbackAck(
          ws.id,
          teleportPos,
          pData.airSim?.forcedFallActive ? pData.airSim.simVelY : 0
        );
      }
      handleServerViolation(ws, pData, predCheck.violation, ServerAntiCheatEngine.KICK_VL_THRESHOLD);
      return;
    }
  }

  if (pData) {
    const aimbotMoveCheck = runAimbotMovementAnalysis(pData, msg.rot || 0);
    if (!aimbotMoveCheck.allowed && aimbotMoveCheck.violation) {
      pData.aimbotFlags = (pData.aimbotFlags || 0) + 1;
      handleServerViolation(ws, pData, aimbotMoveCheck.violation, ServerAntiCheatEngine.KICK_VL_THRESHOLD);
    }
  }

  recordMoveFrame(ws, roomId, msg);
  broadcastMovementWithAntiEsp(ws, roomId, match, msg, antiCheat);
}
