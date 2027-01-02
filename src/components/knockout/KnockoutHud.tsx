import React, { useEffect, useRef, useState } from 'react';
import {
  Camera,
  Check,
  Eye,
  Lock,
  LogOut,
  ShieldAlert,
  Target,
  Users,
} from 'lucide-react';
import { getKnockoutArenaDef, type KnockoutArenaId } from '../../shared/knockoutArenas';
import { KNOCKOUT_CONFIG } from '../../shared/knockoutConfig';
import type { KnockoutClientState } from '../../types/knockout';
import { KnockoutSpectatorBar } from './KnockoutSpectatorBar';
import { KnockoutEndOverlay } from './KnockoutEndOverlay';
import { KnockoutAcTestPanel } from './KnockoutAcTestPanel';

interface KnockoutHudProps {
  state: KnockoutClientState;
  isMobile: boolean;
  onPowerChange: (power: number) => void;
  onLockAim: () => void;
  onTogglePerspective: () => void;
  onSetCameraMode: (mode: 'deck' | 'follow') => void;
  onCycleFollow: (dir: 1 | -1) => void;
  onSetArena: (arenaId: KnockoutArenaId) => void;
  onMobileMove: (x: number, y: number) => void;
  onMobileJumpHeld: (held: boolean) => void;
  onMobileSneak: (sneaking: boolean) => void;
  getTerracePos: () => { x: number; y: number; z: number; yaw: number };
  onSetLocalArenaRoam: (enabled: boolean) => void;
  onSetLocalFlyEnabled: (enabled: boolean) => void;
  onSetLocalAntiKbEnabled: (enabled: boolean) => void;
  onSendCurrentTerracePos: () => void;
  onResetToTerrace: () => void;
  onSendRawAcTest: (type: string, payload: Record<string, unknown>) => void;
  onClearAcHistory: () => void;
  onRematch: () => void;
  onLeave: () => void;
}

function hexToCss(hex: number): string {
  return `#${hex.toString(16).padStart(6, '0')}`;
}

function formatSeconds(ms: number): string {
  return `${Math.max(0, Math.ceil(ms / 1000))}s`;
}

function powerZoneLabel(power: number): { label: string; colorClass: string } {
  if (power < 0.45) {
    return { label: 'Curto', colorClass: 'text-sky-300' };
  }
  if (power < 0.72) {
    return { label: 'Médio', colorClass: 'text-amber-300' };
  }
  return { label: 'Máximo', colorClass: 'text-rose-400' };
}

export const KnockoutHud: React.FC<KnockoutHudProps> = ({
  state,
  isMobile,
  onPowerChange,
  onLockAim,
  onTogglePerspective,
  onSetCameraMode,
  onCycleFollow,
  onSetArena,
  onMobileMove,
  onMobileJumpHeld,
  onMobileSneak,
  getTerracePos,
  onSetLocalArenaRoam,
  onSetLocalFlyEnabled,
  onSetLocalAntiKbEnabled,
  onSendCurrentTerracePos,
  onResetToTerrace,
  onSendRawAcTest,
  onClearAcHistory,
  onRematch,
  onLeave,
}) => {
  const snap = state.snapshot;
  const showAcAlert = Boolean(state.acAlert) && performance.now() < state.acAlertUntil;
  const [acPanelOpen, setAcPanelOpen] = useState(false);

  // Exclusive P-key shortcut for the Knockout Anti-Cheat Test Panel (no on-screen button!)
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      if (target && (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA' || target.isContentEditable)) {
        return;
      }
      if (!e.repeat && (e.code === 'KeyP' || e.key === 'p' || e.key === 'P')) {
        e.preventDefault();
        setAcPanelOpen((prev) => !prev);
      } else if (e.code === 'Escape' && acPanelOpen) {
        e.preventDefault();
        setAcPanelOpen(false);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [acPanelOpen]);

  // Lightweight virtual joystick state for mobile terrace walking
  const joyRef = useRef<HTMLDivElement | null>(null);
  const joyActiveId = useRef<number | null>(null);
  const [knobOffset, setKnobOffset] = useState<{ x: number; y: number }>({ x: 0, y: 0 });

  const updateJoystick = (clientX: number, clientY: number) => {
    const el = joyRef.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    const cx = rect.left + rect.width * 0.5;
    const cy = rect.top + rect.height * 0.5;
    const maxR = Math.max(24, rect.width * 0.36);
    let dx = clientX - cx;
    let dy = clientY - cy;
    const dist = Math.hypot(dx, dy);
    if (dist > maxR) {
      dx = (dx / dist) * maxR;
      dy = (dy / dist) * maxR;
    }
    setKnobOffset({ x: dx, y: dy });
    // Invert dy because screen Y down means backward
    onMobileMove(dx / maxR, -dy / maxR);
  };

  const resetJoystick = () => {
    joyActiveId.current = null;
    setKnobOffset({ x: 0, y: 0 });
    onMobileMove(0, 0);
  };

  if (!snap) {
    return (
      <div className="fixed inset-0 pointer-events-none select-none z-30 flex flex-col justify-between p-3 sm:p-4 font-sans">
        <div className="w-full flex items-center justify-between gap-2">
          <div className="bg-[#0b1b30]/94 border border-white/18 rounded-lg px-3.5 py-2 shadow-xl">
            <div className="text-xs sm:text-sm font-bold text-white">Arena de Impacto</div>
            <div className="text-[11px] text-sky-200/80">Conectando ao estádio solar…</div>
          </div>
          <button
            id="btn-ko-leave-loading"
            type="button"
            onClick={onLeave}
            className="pointer-events-auto min-h-[40px] px-3 py-1.5 rounded-lg bg-[#0b1b30]/94 hover:bg-[#132c4d] border border-white/18 text-sky-100 text-xs font-semibold flex items-center gap-1.5 cursor-pointer"
          >
            <LogOut className="w-3.5 h-3.5" />
            <span>Sair</span>
          </button>
        </div>
      </div>
    );
  }

  const isAiming = snap.phase === 'aiming' && snap.selfRole === 'fighter' && snap.selfAlive;
  const isSpectating = snap.selfRole === 'spectator' || (!snap.selfAlive && snap.phase !== 'ended');
  const isWalkingTerraceMobile = isMobile && isSpectating && state.cameraMode === 'deck';
  const progressPct = Math.max(0, Math.min(100, (snap.phaseRemainingMs / Math.max(1, snap.phaseTotalMs)) * 100));
  const powerPct = Math.round(
    ((state.localPower - KNOCKOUT_CONFIG.MIN_POWER) /
      (KNOCKOUT_CONFIG.MAX_POWER - KNOCKOUT_CONFIG.MIN_POWER)) *
      100
  );
  const powerMeta = powerZoneLabel(state.localPower);

  const phaseLabel =
    snap.phase === 'waiting'
      ? 'Aguardando jogadores'
      : snap.phase === 'countdown'
        ? 'Iniciando partida'
        : snap.phase === 'aiming'
          ? 'Mira Secreta'
          : snap.phase === 'resolving'
            ? 'Impacto!'
            : snap.phase === 'round_end'
              ? 'Fim da rodada'
              : 'Partida encerrada';

  const phaseAccent =
    snap.phase === 'aiming'
      ? 'text-amber-300'
      : snap.phase === 'resolving'
        ? 'text-rose-300'
        : snap.phase === 'countdown'
          ? 'text-emerald-300'
          : 'text-sky-200';

  const barFill =
    snap.phase === 'aiming'
      ? 'bg-amber-400'
      : snap.phase === 'resolving'
        ? 'bg-rose-400'
        : 'bg-emerald-400';

  return (
    <div className="fixed inset-0 pointer-events-none select-none z-30 flex flex-col justify-between p-2.5 sm:p-4 font-sans">
      {/* Top Bar */}
      <div className="w-full flex items-start justify-between gap-2">
        {/* Left: Compact Match Info */}
        <div className="bg-[#0b1b30]/94 border border-white/18 rounded-lg px-3 py-1.5 sm:px-3.5 sm:py-2 shadow-xl shrink-0">
          <div className="flex items-center gap-2 text-[11px] sm:text-xs font-bold text-white tabular-nums">
            <span className="text-amber-300">R{snap.round}</span>
            <span className="text-white/30">·</span>
            <span className="inline-flex items-center gap-1">
              <Users className="w-3.5 h-3.5 text-sky-300" />
              {snap.aliveCount}/{snap.totalFighters}
            </span>
            <span className="hidden sm:inline text-white/30">·</span>
            <span className="hidden sm:inline text-sky-200/80">
              {(snap.arenaRadius * 2).toFixed(0)}m
            </span>
          </div>
          <div className="text-[10px] text-sky-200/85 flex items-center gap-1.5 mt-0.5 tabular-nums">
            <span className="font-semibold text-amber-200/90">
              {getKnockoutArenaDef(snap.arenaId).name}
            </span>
            {snap.spectators.length > 0 && (
              <>
                <span className="text-white/25">·</span>
                <span className="inline-flex items-center gap-1">
                  <Eye className="w-3 h-3" />
                  {snap.spectators.length}
                </span>
              </>
            )}
          </div>
        </div>

        {/* Center: Phase & Timer Bar */}
        <div className="flex-1 max-w-[300px] mx-auto bg-[#0b1b30]/94 border border-white/20 rounded-lg overflow-hidden shadow-xl">
          <div className="px-3 py-1.5 flex items-center justify-between gap-2">
            <span className={`text-[11px] sm:text-xs font-extrabold uppercase tracking-wide truncate ${phaseAccent}`}>
              {phaseLabel}
            </span>
            <span className="font-display text-base sm:text-lg font-extrabold text-white tabular-nums leading-none">
              {formatSeconds(snap.phaseRemainingMs)}
            </span>
          </div>
          <div className="h-1.5 w-full bg-[#060f1c]">
            <div
              className={`h-full transition-[width] duration-100 ${barFill}`}
              style={{ width: `${progressPct}%` }}
            />
          </div>
        </div>

        {/* Right: Camera Toggle + Leave Button */}
        <div className="flex items-center gap-1.5 shrink-0">
          {!isSpectating && snap.phase !== 'ended' && (
            <button
              id="btn-ko-toggle-persp"
              type="button"
              onClick={onTogglePerspective}
              title="Alternar 1ª / 3ª pessoa (C)"
              className="pointer-events-auto min-h-[38px] sm:min-h-[40px] px-2.5 sm:px-3 py-1.5 rounded-lg bg-[#0b1b30]/94 hover:bg-[#152d4f] active:scale-95 border border-white/18 text-sky-100 text-xs font-semibold flex items-center gap-1.5 shadow-xl cursor-pointer"
            >
              <Camera className="w-3.5 h-3.5 text-amber-300" />
              <span className="hidden sm:inline">{state.viewPerspective === 'third' ? '3ª' : '1ª'}</span>
            </button>
          )}
          <button
            id="btn-ko-leave"
            type="button"
            onClick={onLeave}
            aria-label="Sair da arena"
            className="pointer-events-auto min-h-[38px] sm:min-h-[40px] px-2.5 sm:px-3 py-1.5 rounded-lg bg-[#0b1b30]/94 hover:bg-[#152d4f] active:scale-95 border border-white/18 text-sky-100 text-xs font-semibold flex items-center gap-1.5 shadow-xl cursor-pointer"
          >
            <LogOut className="w-3.5 h-3.5" />
            <span className="hidden sm:inline">Sair</span>
          </button>
        </div>
      </div>

      {/* Middle Area: Roster Strip, Crosshair (1st-person) & Event Callout */}
      <div className="relative flex-1 flex flex-col justify-start pt-2 sm:pt-3 gap-2">
        <div className="flex items-start justify-between gap-2">
          {/* Fighter Roster (shows locked state ONLY — never opponent aim/power!) */}
          <div className="hidden sm:flex flex-col gap-1 max-w-[186px]">
            {snap.fighters.map((f) => (
              <div
                key={f.id}
                className={`flex items-center justify-between gap-2 px-2.5 py-1 rounded-md border text-[11px] font-semibold ${
                  f.alive
                    ? f.isSelf
                      ? 'bg-[#10294a]/94 border-amber-300/70 text-white'
                      : 'bg-[#0b1b30]/90 border-white/15 text-sky-50'
                    : 'bg-[#0b1b30]/65 border-white/10 text-slate-300 line-through'
                }`}
              >
                <span className="flex items-center gap-1.5 min-w-0">
                  <span
                    className="w-2.5 h-2.5 rounded-xs shrink-0"
                    style={{ backgroundColor: hexToCss(f.color) }}
                  />
                  <span className="truncate">{f.isSelf ? `${f.name} (Você)` : f.name}</span>
                </span>
                {f.alive && snap.phase === 'aiming' && (
                  <span
                    className={`shrink-0 ${f.lockedIn ? 'text-emerald-300' : 'text-slate-400'}`}
                    title={f.lockedIn ? 'Mira travada' : 'Mirando'}
                  >
                    {f.lockedIn ? <Check className="w-3.5 h-3.5" /> : <Target className="w-3 h-3" />}
                  </span>
                )}
              </div>
            ))}
          </div>

          {/* Center Event Banner */}
          {snap.roundEvent && snap.phase !== 'ended' && (
            <div className="mx-auto bg-[#0b1b30]/94 border border-amber-300/55 rounded-lg px-3.5 py-1.5 text-center shadow-xl">
              <div className="text-xs sm:text-sm font-extrabold text-amber-200">
                {snap.roundEvent}
              </div>
            </div>
          )}

          {/* Spacer to keep banner centered */}
          <div className="hidden sm:block w-[186px]" />
        </div>

        {/* Dedicated Anti-Cheat Flag Alert (shown only when server rejects an action) */}
        {showAcAlert && state.acAlert && (
          <div className="mx-auto bg-rose-950/94 border border-rose-400/75 rounded-lg px-3.5 py-2 shadow-xl flex items-center gap-2 max-w-[92vw] sm:max-w-[420px]">
            <ShieldAlert className="w-4 h-4 text-rose-300 shrink-0" />
            <div className="text-[11px] sm:text-xs text-rose-100 leading-tight">
              <span className="font-bold text-rose-200">Anti-Cheat: </span>
              {state.acAlert.reason}
            </div>
          </div>
        )}

        {/* Minimal aiming reticle only in 1st-person aiming view */}
        {isAiming && state.viewPerspective === 'first' && !state.localLocked && (
          <div className="pointer-events-none absolute inset-0 flex items-center justify-center">
            <div className="relative w-5 h-5">
              <div className="absolute left-1/2 top-0 bottom-0 w-[2px] -translate-x-1/2 bg-white/85" />
              <div className="absolute top-1/2 left-0 right-0 h-[2px] -translate-y-1/2 bg-white/85" />
            </div>
          </div>
        )}

        {/* Mobile Walkable Terrace Controls */}
        {isWalkingTerraceMobile && (
          <div className="mt-auto w-full flex items-end justify-between pb-2 px-1">
            <div
              ref={joyRef}
              onTouchStart={(e) => {
                e.stopPropagation();
                const t = e.changedTouches[0];
                if (!t) return;
                joyActiveId.current = t.identifier;
                updateJoystick(t.clientX, t.clientY);
              }}
              onTouchMove={(e) => {
                e.stopPropagation();
                if (joyActiveId.current === null) return;
                const t = Array.from(e.touches).find((item) => item.identifier === joyActiveId.current);
                if (t) updateJoystick(t.clientX, t.clientY);
              }}
              onTouchEnd={(e) => {
                e.stopPropagation();
                resetJoystick();
              }}
              onTouchCancel={(e) => {
                e.stopPropagation();
                resetJoystick();
              }}
              className="pointer-events-auto relative w-24 h-24 rounded-full bg-[#0b1b30]/72 border-2 border-white/25 flex items-center justify-center touch-none"
            >
              <div
                className="w-10 h-10 rounded-full bg-white/85 shadow-lg"
                style={{ transform: `translate(${knobOffset.x}px, ${knobOffset.y}px)` }}
              />
            </div>

            <div className="flex items-end gap-2.5">
              <button
                id="btn-ko-mobile-sneak"
                type="button"
                onTouchStart={(e) => {
                  e.stopPropagation();
                  onMobileSneak(true);
                }}
                onTouchEnd={(e) => {
                  e.stopPropagation();
                  onMobileSneak(false);
                }}
                onTouchCancel={(e) => {
                  e.stopPropagation();
                  onMobileSneak(false);
                }}
                className={`pointer-events-auto w-14 h-14 rounded-full border-2 text-[10px] font-extrabold uppercase active:scale-95 shadow-xl touch-none ${
                  state.terraceSneaking
                    ? 'bg-amber-400 text-[#1c1304] border-amber-200'
                    : 'bg-[#0b1b30]/82 text-white border-white/30'
                }`}
              >
                Shift
              </button>
              <button
                id="btn-ko-mobile-jump"
                type="button"
                onTouchStart={(e) => {
                  e.stopPropagation();
                  onMobileJumpHeld(true);
                }}
                onTouchEnd={(e) => {
                  e.stopPropagation();
                  onMobileJumpHeld(false);
                }}
                onTouchCancel={(e) => {
                  e.stopPropagation();
                  onMobileJumpHeld(false);
                }}
                className="pointer-events-auto w-16 h-16 rounded-full bg-[#0b1b30]/82 border-2 border-white/30 text-white text-xs font-extrabold uppercase active:scale-95 shadow-xl touch-none"
              >
                Pular
              </button>
            </div>
          </div>
        )}
      </div>

      {/* Bottom Controls */}
      {snap.phase === 'ended' ? (
        <KnockoutEndOverlay
          snapshot={snap}
          onRematch={onRematch}
          onLeave={onLeave}
        />
      ) : isSpectating ? (
        <KnockoutSpectatorBar
          snapshot={snap}
          cameraMode={state.cameraMode}
          viewPerspective={state.viewPerspective}
          isMobile={isMobile}
          followTargetId={state.followTargetId}
          onSetCameraMode={onSetCameraMode}
          onTogglePerspective={onTogglePerspective}
          onCycleFollow={onCycleFollow}
          onSetArena={onSetArena}
          onLeave={onLeave}
        />
      ) : isAiming ? (
        <div className="w-full max-w-[480px] mx-auto pointer-events-auto">
          <div className="bg-[#0b1b30]/94 border border-white/20 rounded-xl p-3 sm:p-3.5 shadow-2xl space-y-2.5">
            {/* Compact header */}
            <div className="flex items-center justify-between gap-2 text-xs">
              <span className="inline-flex items-center gap-1.5 font-bold text-white">
                {state.localLocked ? (
                  <>
                    <Lock className="w-3.5 h-3.5 text-emerald-300" />
                    <span className="text-emerald-300">Mira travada (oculta)</span>
                  </>
                ) : (
                  <>
                    <Target className="w-3.5 h-3.5 text-amber-300" />
                    <span>Mira secreta</span>
                  </>
                )}
              </span>
              <span className="text-[11px] text-sky-200/85 tabular-nums">
                {snap.lockedCount}/{snap.aliveCount} prontos
              </span>
            </div>

            {/* Power Meter / Slider */}
            <div className="space-y-1">
              <div className="flex items-center justify-between text-[11px] font-semibold tabular-nums">
                <span className="text-sky-100/85">
                  Força · <span className={powerMeta.colorClass}>{powerMeta.label}</span>
                </span>
                <span className={`font-display text-base font-extrabold leading-none ${powerMeta.colorClass}`}>
                  {powerPct}%
                </span>
              </div>

              <div className="relative flex items-center">
                <input
                  id="slider-ko-power"
                  type="range"
                  min={KNOCKOUT_CONFIG.MIN_POWER}
                  max={KNOCKOUT_CONFIG.MAX_POWER}
                  step={0.01}
                  value={state.localPower}
                  disabled={state.localLocked}
                  onChange={(e) => onPowerChange(Number(e.target.value))}
                  aria-label="Nível de força"
                  className="w-full h-3 rounded-full appearance-none cursor-pointer disabled:opacity-50 bg-[#061120] border border-white/15 accent-amber-400"
                />
              </div>

              {/* Segmented visual guide bar */}
              <div className="grid grid-cols-3 gap-1 h-1">
                <div className={`rounded-full ${powerPct >= 1 ? 'bg-sky-400' : 'bg-white/10'}`} />
                <div className={`rounded-full ${powerPct >= 38 ? 'bg-amber-400' : 'bg-white/10'}`} />
                <div className={`rounded-full ${powerPct >= 72 ? 'bg-rose-500' : 'bg-white/10'}`} />
              </div>
            </div>

            {/* Action row */}
            <div className="flex items-center gap-2 pt-0.5">
              <button
                id="btn-ko-lock"
                type="button"
                disabled={state.localLocked}
                onClick={onLockAim}
                className={`flex-1 min-h-[46px] px-4 py-2 rounded-lg font-extrabold text-sm tracking-wide uppercase transition-all flex items-center justify-center gap-2 ${
                  state.localLocked
                    ? 'bg-emerald-950/92 text-emerald-300 border border-emerald-400/50 cursor-default'
                    : 'bg-emerald-400 hover:bg-emerald-300 active:scale-[0.99] text-[#05231b] border-b-[3px] border-b-emerald-700 cursor-pointer shadow-lg'
                }`}
              >
                {state.localLocked ? (
                  <>
                    <Check className="w-4 h-4" />
                    <span>Aguardando lançamento</span>
                  </>
                ) : (
                  <>
                    <Lock className="w-4 h-4" />
                    <span>Travar Mira</span>
                  </>
                )}
              </button>
            </div>

            {!state.localLocked && (
              <div className="text-center text-[10px] sm:text-[11px] text-sky-100/75">
                {isMobile
                  ? 'Arraste para girar a câmera/mira · ajuste a força e toque em Travar Mira'
                  : 'Arraste ou A/D para girar mira · Scroll ou W/S força · C muda 1ª/3ª · Espaço trava'}
              </div>
            )}
          </div>
        </div>
      ) : (
        <div className="w-full max-w-[340px] mx-auto bg-[#0b1b30]/92 border border-white/18 rounded-lg px-3.5 py-2 text-center shadow-lg">
          <div className="text-xs font-semibold text-sky-100">
            {snap.phase === 'countdown'
              ? 'Partida começando — bots completam as vagas livres'
              : snap.phase === 'resolving'
                ? 'Direções reveladas!'
                : 'Preparando próxima rodada…'}
          </div>
        </div>
      )}
      <KnockoutAcTestPanel
        open={acPanelOpen}
        snapshot={snap}
        history={state.acHistory}
        localArenaRoam={state.localArenaRoam}
        localFlyEnabled={state.localFlyEnabled}
        localFlying={state.localFlying}
        localAntiKbEnabled={state.localAntiKbEnabled}
        antiKbStatus={state.antiKbStatus}
        terraceCoords={state.terraceCoords}
        getTerracePos={getTerracePos}
        onSetLocalArenaRoam={onSetLocalArenaRoam}
        onSetLocalFlyEnabled={onSetLocalFlyEnabled}
        onSetLocalAntiKbEnabled={onSetLocalAntiKbEnabled}
        onSendCurrentTerracePos={onSendCurrentTerracePos}
        onResetToTerrace={onResetToTerrace}
        onSendRaw={onSendRawAcTest}
        onClearHistory={onClearAcHistory}
        onClose={() => setAcPanelOpen(false)}
      />
    </div>
  );
};
