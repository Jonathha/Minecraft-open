import { KNOCKOUT_CONFIG, normalizeAngle } from '../../src/shared/knockoutConfig';
import type { KnockoutPhase } from '../../src/types/knockout';
import type { ServerPlayerData } from '../anticheat/types';
import {
  createBedWarsTerracePlayerData,
  fromAcSpace,
  getTunedKnockoutWeight,
  runBedWarsTerraceCheck,
  seedBedWarsTerracePlayer,
  tickBedWarsAirStall,
} from './knockoutBedWarsAcAdapter';

export interface KnockoutAcPlayerState {
  vl: number;
  lastDecayAt: number;
  aimWindowStart: number;
  aimWindowCount: number;
  lastAimUpdateAt: number;
  lastLockAttemptAt: number;
  lastAcceptedAngle: number | null;
  lastAcceptedPower: number | null;
  terraceWindowStart: number;
  terraceWindowCount: number;
  lastTerraceUpdateAt: number;
  lastTerracePos: { x: number; y: number; z: number } | null;
  bwTerraceData: ServerPlayerData | null;
  joinTimestamps: number[];
  lastFlags: Array<{ rule: string; reason: string; at: number }>;
}

export interface KnockoutAcValidationResult {
  ok: boolean;
  angle?: number;
  power?: number;
  x?: number;
  y?: number;
  z?: number;
  yaw?: number;
  moving?: boolean;
  sneaking?: boolean;
  correctedPos?: { x: number; y: number; z: number };
  forcedFall?: boolean;
  rule?: string;
  reason?: string;
  vl?: number;
  shouldKick?: boolean;
}

const ALLOWED_AIM_KEYS = new Set(['type', 'angle', 'power', 'roomId']);
const ALLOWED_JOIN_KEYS = new Set(['type', 'name', 'sessionId', 'clientId']);
const ALLOWED_TERRACE_KEYS = new Set(['type', 'x', 'y', 'z', 'yaw', 'moving', 'sneaking']);

export class KnockoutAntiCheat {
  private states = new Map<string, KnockoutAcPlayerState>();

  private ensureState(playerId: string, now: number): KnockoutAcPlayerState {
    let st = this.states.get(playerId);
    if (!st) {
      st = {
        vl: 0,
        lastDecayAt: now,
        aimWindowStart: now,
        aimWindowCount: 0,
        lastAimUpdateAt: 0,
        lastLockAttemptAt: 0,
        lastAcceptedAngle: null,
        lastAcceptedPower: null,
        terraceWindowStart: now,
        terraceWindowCount: 0,
        lastTerraceUpdateAt: 0,
        lastTerracePos: null,
        bwTerraceData: null,
        joinTimestamps: [],
        lastFlags: [],
      };
      this.states.set(playerId, st);
    }
    this.decay(st, now);
    return st;
  }

  private decay(st: KnockoutAcPlayerState, now: number): void {
    const dtSec = Math.max(0, (now - st.lastDecayAt) / 1000);
    st.lastDecayAt = now;
    if (dtSec > 0 && st.vl > 0) {
      st.vl = Math.max(0, st.vl - dtSec * KNOCKOUT_CONFIG.AC_VIOLATION_DECAY_PER_SEC);
    }
  }

  private addViolation(
    st: KnockoutAcPlayerState,
    rule: string,
    reason: string,
    weight: number,
    now: number,
    correctedPos?: { x: number; y: number; z: number },
    forcedFall?: boolean
  ): KnockoutAcValidationResult {
    st.vl = Math.min(KNOCKOUT_CONFIG.AC_MAX_VIOLATIONS_BEFORE_KICK + 2, st.vl + weight);
    st.lastFlags.push({ rule, reason, at: now });
    if (st.lastFlags.length > 20) st.lastFlags.shift();
    return {
      ok: false,
      rule,
      reason,
      vl: Number(st.vl.toFixed(2)),
      shouldKick: st.vl >= KNOCKOUT_CONFIG.AC_MAX_VIOLATIONS_BEFORE_KICK,
      correctedPos,
      forcedFall,
    };
  }

  public resetRound(playerId: string): void {
    const st = this.states.get(playerId);
    if (!st) return;
    st.lastAcceptedAngle = null;
    st.lastAcceptedPower = null;
    st.lastLockAttemptAt = 0;
  }

  public seedTerracePosition(playerId: string, x: number, y: number, z: number, now: number = Date.now()): void {
    const st = this.ensureState(playerId, now);
    st.lastTerracePos = { x, y, z };
    st.lastTerraceUpdateAt = now;
    if (!st.bwTerraceData) {
      st.bwTerraceData = createBedWarsTerracePlayerData(playerId, { x, y, z }, now);
    } else {
      seedBedWarsTerracePlayer(st.bwTerraceData, { x, y, z }, now);
    }
  }

  public removePlayer(playerId: string): void {
    this.states.delete(playerId);
  }

  public tickTerraceAirStall(playerId: string, now: number = Date.now()): { x: number; y: number; z: number } | null {
    const st = this.states.get(playerId);
    if (!st?.bwTerraceData) return null;
    const fallen = tickBedWarsAirStall(st.bwTerraceData, now);
    if (fallen) {
      st.lastTerracePos = { ...fallen };
    }
    return fallen;
  }

  public getViolationLevel(playerId: string): number {
    const st = this.states.get(playerId);
    return st ? Number(st.vl.toFixed(2)) : 0;
  }

  public validateJoin(
    playerId: string,
    msg: Record<string, unknown>,
    now: number = Date.now()
  ): KnockoutAcValidationResult {
    const st = this.ensureState(playerId, now);
    for (const key of Object.keys(msg)) {
      if (!ALLOWED_JOIN_KEYS.has(key)) {
        return this.addViolation(
          st,
          'KO_SPOOFED_PAYLOAD',
          `Campo não autorizado no pacote de entrada: ${key}.`,
          1.2,
          now
        );
      }
    }

    st.joinTimestamps = st.joinTimestamps.filter((t) => now - t < 10_000);
    st.joinTimestamps.push(now);
    if (st.joinTimestamps.length > KNOCKOUT_CONFIG.AC_MAX_JOIN_CHURN_PER_10S) {
      return this.addViolation(
        st,
        'KO_JOIN_FLOOD',
        'Excesso de tentativas de entrar na sala.',
        1.5,
        now
      );
    }
    return { ok: true };
  }

  public validateAimSubmission(params: {
    playerId: string;
    phase: KnockoutPhase;
    isAliveFighter: boolean;
    alreadyLocked: boolean;
    isLockAction: boolean;
    msg: Record<string, unknown>;
    now?: number;
  }): KnockoutAcValidationResult {
    const now = params.now ?? Date.now();
    const st = this.ensureState(params.playerId, now);

    for (const key of Object.keys(params.msg)) {
      if (!ALLOWED_AIM_KEYS.has(key)) {
        return this.addViolation(
          st,
          'KO_AUTHORITY_SPOOF',
          `Tentativa de enviar dado controlado pelo servidor (${key}).`,
          2.0,
          now
        );
      }
    }

    if (!params.isAliveFighter) {
      return this.addViolation(
        st,
        'KO_SPECTATOR_ACT',
        'Apenas jogadores ativos na arena podem mirar ou lançar.',
        1.5,
        now
      );
    }

    if (params.phase !== 'aiming') {
      return this.addViolation(
        st,
        'KO_PHASE_VIOLATION',
        `Envio de mira fora da fase de mira (fase atual: ${params.phase}).`,
        1.25,
        now
      );
    }

    if (params.alreadyLocked) {
      return this.addViolation(
        st,
        'KO_LOCK_TAMPER',
        'Tentativa de alterar mira ou força após já ter travado a jogada.',
        1.5,
        now
      );
    }

    if (params.isLockAction) {
      if (st.lastLockAttemptAt > 0 && now - st.lastLockAttemptAt < KNOCKOUT_CONFIG.AC_MIN_LOCK_INTERVAL_MS) {
        return this.addViolation(
          st,
          'KO_LOCK_SPAM',
          'Muitas tentativas de travar a mira em curto intervalo.',
          1.0,
          now
        );
      }
      st.lastLockAttemptAt = now;
    } else {
      if (now - st.aimWindowStart > 1000) {
        st.aimWindowStart = now;
        st.aimWindowCount = 0;
      }
      st.aimWindowCount += 1;
      if (
        st.aimWindowCount > KNOCKOUT_CONFIG.AC_MAX_AIM_UPDATES_PER_SEC ||
        (st.lastAimUpdateAt > 0 && now - st.lastAimUpdateAt < KNOCKOUT_CONFIG.AC_MIN_AIM_INTERVAL_MS)
      ) {
        return {
          ok: false,
          rule: 'KO_AIM_RATE_LIMIT',
          reason: 'Atualização de mira acima do limite permitido.',
          vl: Number(st.vl.toFixed(2)),
          shouldKick: false,
        };
      }
      st.lastAimUpdateAt = now;
    }

    const rawAngle = params.msg.angle;
    const rawPower = params.msg.power;

    if (typeof rawAngle !== 'number' || !Number.isFinite(rawAngle)) {
      return this.addViolation(
        st,
        'KO_INVALID_ANGLE',
        'Ângulo de mira inválido ou não numérico.',
        1.6,
        now
      );
    }

    if (Math.abs(rawAngle) > Math.PI * 100) {
      return this.addViolation(
        st,
        'KO_ANGLE_OVERFLOW',
        'Valor de ângulo fora da faixa física aceita.',
        1.8,
        now
      );
    }

    if (typeof rawPower !== 'number' || !Number.isFinite(rawPower)) {
      return this.addViolation(
        st,
        'KO_INVALID_POWER',
        'Nível de força inválido ou não numérico.',
        1.6,
        now
      );
    }

    if (rawPower < KNOCKOUT_CONFIG.MIN_POWER - 0.001 || rawPower > KNOCKOUT_CONFIG.MAX_POWER + 0.001) {
      return this.addViolation(
        st,
        'KO_POWER_HACK',
        `Força fora do limite (${rawPower.toFixed(2)}; aceito ${KNOCKOUT_CONFIG.MIN_POWER}–${KNOCKOUT_CONFIG.MAX_POWER}).`,
        2.5,
        now
      );
    }

    const angle = normalizeAngle(rawAngle);
    const power = Math.max(KNOCKOUT_CONFIG.MIN_POWER, Math.min(KNOCKOUT_CONFIG.MAX_POWER, rawPower));

    st.lastAcceptedAngle = angle;
    st.lastAcceptedPower = power;

    return { ok: true, angle, power };
  }

  public validateTerraceMove(params: {
    playerId: string;
    isSpectator: boolean;
    msg: Record<string, unknown>;
    fallbackPos: { x: number; y: number; z: number };
    now?: number;
  }): KnockoutAcValidationResult {
    const now = params.now ?? Date.now();
    const st = this.ensureState(params.playerId, now);

    for (const key of Object.keys(params.msg)) {
      if (!ALLOWED_TERRACE_KEYS.has(key)) {
        return this.addViolation(
          st,
          'KO_TERRACE_SPOOF',
          `Campo não autorizado no movimento do terraço (${key}).`,
          1.5,
          now,
          st.lastTerracePos ?? params.fallbackPos
        );
      }
    }

    if (!params.isSpectator) {
      return this.addViolation(
        st,
        'KO_TERRACE_ROLE',
        'Apenas jogadores no terraço podem enviar posição de espera.',
        1.2,
        now
      );
    }

    if (now - st.terraceWindowStart > 1000) {
      st.terraceWindowStart = now;
      st.terraceWindowCount = 0;
    }
    st.terraceWindowCount += 1;
    if (
      st.terraceWindowCount > KNOCKOUT_CONFIG.AC_MAX_TERRACE_UPDATES_PER_SEC ||
      (st.lastTerraceUpdateAt > 0 && now - st.lastTerraceUpdateAt < KNOCKOUT_CONFIG.AC_MIN_TERRACE_INTERVAL_MS)
    ) {
      return {
        ok: false,
        rule: 'KO_TERRACE_RATE',
        reason: 'Atualizações de posição no terraço acima do limite.',
        vl: Number(st.vl.toFixed(2)),
        shouldKick: false,
      };
    }

    const { x, y, z, yaw, moving, sneaking } = params.msg;
    if (
      typeof x !== 'number' || !Number.isFinite(x) ||
      typeof y !== 'number' || !Number.isFinite(y) ||
      typeof z !== 'number' || !Number.isFinite(z) ||
      typeof yaw !== 'number' || !Number.isFinite(yaw)
    ) {
      return this.addViolation(
        st,
        'KO_TERRACE_NAN',
        'Coordenadas inválidas no terraço.',
        1.6,
        now,
        st.lastTerracePos ?? params.fallbackPos
      );
    }

    const minX = KNOCKOUT_CONFIG.TERRACE_WALK_MIN_X - 0.15;
    const maxX = KNOCKOUT_CONFIG.TERRACE_WALK_MAX_X + 0.15;
    const minZ = KNOCKOUT_CONFIG.TERRACE_WALK_MIN_Z - 0.15;
    const maxZ = KNOCKOUT_CONFIG.TERRACE_WALK_MAX_Z + 0.15;

    // Crossing the front panoramic glass railing toward the arena (Z < minZ)
    if (z < minZ) {
      return this.addViolation(
        st,
        'KO_TERRACE_BREACH',
        'Tentativa de ultrapassar o parapeito frontal em direção à arena.',
        2.0,
        now,
        st.lastTerracePos ?? params.fallbackPos
      );
    }

    if (x < minX || x > maxX || z > maxZ) {
      return this.addViolation(
        st,
        'KO_TERRACE_OOB',
        'Posição fora dos limites do terraço quadrado.',
        1.4,
        now,
        st.lastTerracePos ?? params.fallbackPos
      );
    }

    const prev = st.lastTerracePos ?? params.fallbackPos;
    if (!st.bwTerraceData) {
      st.bwTerraceData = createBedWarsTerracePlayerData(params.playerId, prev, now - 65);
    }

    const cleanYaw = normalizeAngle(yaw);
    const isSneaking = Boolean(sneaking);

    // Run the exact BedWars movement anti-cheat pipeline adapted to the terrace floor:
    // FakeLagDetector -> FlyDetector (sneakSpeed, speedHack, yFly, highJump, airGravity, fallBoost, repeatedSetback, hoverFly) -> TeleportDetector
    const bwRes = runBedWarsTerraceCheck(
      st.bwTerraceData,
      { x, y, z },
      cleanYaw,
      isSneaking,
      now
    );

    if (!bwRes.allowed) {
      const correctedPos = bwRes.setbackPos ? fromAcSpace(bwRes.setbackPos) : prev;
      const forcedFall = Boolean(st.bwTerraceData.airSim?.forcedFallActive);
      if (forcedFall) {
        st.lastTerracePos = { ...correctedPos };
      }
      if (!bwRes.violation) {
        // Pending setback ack suppression (no extra violation spam while client drops)
        return {
          ok: false,
          rule: 'KO_SETBACK_WAIT',
          reason: 'Aguardando retorno da posição corrigida pelo servidor.',
          vl: Number(st.vl.toFixed(2)),
          shouldKick: false,
          correctedPos,
          forcedFall,
        };
      }
      const { category, rule, details } = bwRes.violation;
      const weight = getTunedKnockoutWeight(category, rule);
      if (weight <= 0) {
        return {
          ok: false,
          rule,
          reason: details,
          vl: Number(st.vl.toFixed(2)),
          shouldKick: false,
          correctedPos,
          forcedFall,
        };
      }
      return this.addViolation(st, rule, details, weight, now, correctedPos, forcedFall);
    }

    const minY = KNOCKOUT_CONFIG.SPECTATOR_DECK_Y - 0.2;
    const maxY = KNOCKOUT_CONFIG.SPECTATOR_DECK_Y + KNOCKOUT_CONFIG.TERRACE_MAX_JUMP_HEIGHT;
    if (y < minY || y > maxY) {
      return this.addViolation(
        st,
        'KO_TERRACE_FLY',
        'Altura inválida detectada no terraço.',
        2.0,
        now,
        prev
      );
    }

    const cleanX = Math.max(KNOCKOUT_CONFIG.TERRACE_WALK_MIN_X, Math.min(KNOCKOUT_CONFIG.TERRACE_WALK_MAX_X, x));
    const cleanZ = Math.max(KNOCKOUT_CONFIG.TERRACE_WALK_MIN_Z, Math.min(KNOCKOUT_CONFIG.TERRACE_WALK_MAX_Z, z));
    const cleanY = Math.max(KNOCKOUT_CONFIG.SPECTATOR_DECK_Y, Math.min(maxY, y));

    st.lastTerraceUpdateAt = now;
    st.lastTerracePos = { x: cleanX, y: cleanY, z: cleanZ };

    return {
      ok: true,
      x: cleanX,
      y: cleanY,
      z: cleanZ,
      yaw: cleanYaw,
      moving: Boolean(moving),
      sneaking: isSneaking,
    };
  }
}

export function sanitizeKnockoutName(raw: unknown): string {
  if (typeof raw !== 'string') return 'Jogador';
  const cleaned = raw.replace(/[\x00-\x1f\x7f<>]/g, '').trim();
  if (!cleaned) return 'Jogador';
  return cleaned.slice(0, KNOCKOUT_CONFIG.AC_MAX_NAME_LENGTH);
}
