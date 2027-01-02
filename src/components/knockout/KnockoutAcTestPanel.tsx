import React from 'react';
import { Anchor, Footprints, RotateCcw, Send, ShieldAlert, Trash2, Wind, X, Zap } from 'lucide-react';
import { KNOCKOUT_CONFIG } from '../../shared/knockoutConfig';
import type { KnockoutAcFlagPayload, KnockoutClientState, KnockoutRoomSnapshot } from '../../types/knockout';

interface KnockoutAcTestPanelProps {
  open: boolean;
  snapshot: KnockoutRoomSnapshot | null;
  history: KnockoutAcFlagPayload[];
  localArenaRoam: boolean;
  localFlyEnabled: boolean;
  localFlying: boolean;
  localAntiKbEnabled: boolean;
  antiKbStatus: KnockoutClientState['antiKbStatus'];
  terraceCoords: { x: number; y: number; z: number; yaw: number; insideServerBounds: boolean };
  getTerracePos: () => { x: number; y: number; z: number; yaw: number };
  onSetLocalArenaRoam: (enabled: boolean) => void;
  onSetLocalFlyEnabled: (enabled: boolean) => void;
  onSetLocalAntiKbEnabled: (enabled: boolean) => void;
  onSendCurrentTerracePos: () => void;
  onResetToTerrace: () => void;
  onSendRaw: (type: string, payload: Record<string, unknown>) => void;
  onClearHistory: () => void;
  onClose: () => void;
}

interface AcTestAction {
  id: string;
  label: string;
  rule: string;
  run: () => void;
}

function formatTime(ts: number): string {
  const d = new Date(ts);
  return d.toLocaleTimeString('pt-BR', { hour12: false });
}

export const KnockoutAcTestPanel: React.FC<KnockoutAcTestPanelProps> = ({
  open,
  snapshot,
  history,
  localArenaRoam,
  localFlyEnabled,
  localFlying,
  localAntiKbEnabled,
  antiKbStatus,
  terraceCoords,
  getTerracePos,
  onSetLocalArenaRoam,
  onSetLocalFlyEnabled,
  onSetLocalAntiKbEnabled,
  onSendCurrentTerracePos,
  onResetToTerrace,
  onSendRaw,
  onClearHistory,
  onClose,
}) => {
  if (!open) return null;

  const combatTests: AcTestAction[] = [
    {
      id: 'ac-power-high',
      label: 'Força hack (2.5)',
      rule: 'KO_POWER_HACK',
      run: () => onSendRaw('knockout:aim_update', { angle: 0.4, power: 2.5 }),
    },
    {
      id: 'ac-power-low',
      label: 'Força baixa (0.01)',
      rule: 'KO_POWER_HACK',
      run: () => onSendRaw('knockout:aim_update', { angle: 0.4, power: 0.01 }),
    },
    {
      id: 'ac-angle-overflow',
      label: 'Ângulo overflow',
      rule: 'KO_ANGLE_OVERFLOW',
      run: () => onSendRaw('knockout:aim_update', { angle: 9999, power: 0.6 }),
    },
    {
      id: 'ac-authority-spoof',
      label: 'Spoof (x, kill)',
      rule: 'KO_AUTHORITY_SPOOF',
      run: () =>
        onSendRaw('knockout:aim_update', {
          angle: 0.5,
          power: 0.6,
          x: 0,
          killAll: true,
        }),
    },
    {
      id: 'ac-lock-tamper',
      label: 'Alterar após trava',
      rule: 'KO_LOCK_TAMPER',
      run: () => onSendRaw('knockout:aim_update', { angle: 1.2, power: 0.8 }),
    },
    {
      id: 'ac-aim-flood',
      label: 'Flood de mira (32x)',
      rule: 'KO_AIM_RATE_LIMIT',
      run: () => {
        for (let i = 0; i < 32; i++) {
          onSendRaw('knockout:aim_update', { angle: 0.1 * i, power: 0.6 });
        }
      },
    },
    {
      id: 'ac-lock-spam',
      label: 'Spam de trava (5x)',
      rule: 'KO_LOCK_SPAM',
      run: () => {
        for (let i = 0; i < 5; i++) {
          onSendRaw('knockout:lock_aim', { angle: 0.5, power: 0.6 });
        }
      },
    },
    {
      id: 'ac-join-spoof',
      label: 'Payload falso join',
      rule: 'KO_SPOOFED_PAYLOAD',
      run: () => onSendRaw('knockout:join', { name: 'Tester', admin: true }),
    },
  ];

  const terraceTests: AcTestAction[] = [
    {
      id: 'ac-terrace-breach',
      label: 'Invadir arena',
      rule: 'KO_TERRACE_BREACH',
      run: () =>
        onSendRaw('knockout:terrace_move', {
          x: 0,
          y: KNOCKOUT_CONFIG.SPECTATOR_DECK_Y,
          z: 8,
          yaw: 0,
          moving: true,
          sneaking: false,
        }),
    },
    {
      id: 'ac-terrace-oob',
      label: 'Sair do limite ext.',
      rule: 'KO_TERRACE_OOB',
      run: () =>
        onSendRaw('knockout:terrace_move', {
          x: 0,
          y: KNOCKOUT_CONFIG.SPECTATOR_DECK_Y,
          z: 46,
          yaw: 0,
          moving: true,
          sneaking: false,
        }),
    },
    {
      id: 'ac-terrace-fly',
      label: 'Fly no terraço (+5m)',
      rule: 'KO_TERRACE_FLY',
      run: () => {
        const p = getTerracePos();
        onSendRaw('knockout:terrace_move', {
          x: Number(p.x.toFixed(2)),
          y: KNOCKOUT_CONFIG.SPECTATOR_DECK_Y + 5,
          z: Number(p.z.toFixed(2)),
          yaw: Number(p.yaw.toFixed(2)),
          moving: false,
          sneaking: false,
        });
      },
    },
    {
      id: 'ac-terrace-tp',
      label: 'Teleporte oposto',
      rule: 'KO_TERRACE_TELEPORT',
      run: () => {
        const p = getTerracePos();
        onSendRaw('knockout:terrace_move', {
          x: Number((-p.x).toFixed(2)),
          y: KNOCKOUT_CONFIG.SPECTATOR_DECK_Y,
          z: Number((p.z + 10).toFixed(2)),
          yaw: Number(p.yaw.toFixed(2)),
          moving: true,
          sneaking: false,
        });
      },
    },
    {
      id: 'ac-terrace-spoof',
      label: 'Spoof de role',
      rule: 'KO_TERRACE_SPOOF',
      run: () => {
        const p = getTerracePos();
        onSendRaw('knockout:terrace_move', {
          x: Number(p.x.toFixed(2)),
          y: Number(p.y.toFixed(2)),
          z: Number(p.z.toFixed(2)),
          yaw: Number(p.yaw.toFixed(2)),
          moving: false,
          role: 'fighter',
        });
      },
    },
    {
      id: 'ac-terrace-flood',
      label: 'Flood terraço (32x)',
      rule: 'KO_TERRACE_RATE',
      run: () => {
        const p = getTerracePos();
        for (let i = 0; i < 32; i++) {
          onSendRaw('knockout:terrace_move', {
            x: Number(p.x.toFixed(2)),
            y: Number(p.y.toFixed(2)),
            z: Number(p.z.toFixed(2)),
            yaw: Number((p.yaw + i * 0.01).toFixed(2)),
            moving: true,
            sneaking: false,
          });
        }
      },
    },
  ];

  const latestVl = history[0]?.vl ?? 0;
  const maxVl = history[0]?.maxVl ?? KNOCKOUT_CONFIG.AC_MAX_VIOLATIONS_BEFORE_KICK;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-3 pointer-events-auto bg-black/45">
      <div
        id="ko-ac-test-panel"
        className="w-full max-w-[700px] max-h-[88vh] flex flex-col bg-[#081526] border border-amber-300/45 rounded-xl shadow-2xl overflow-hidden font-sans text-white"
      >
        {/* Header */}
        <div className="px-4 py-3 border-b border-white/12 flex items-center justify-between gap-2 bg-[#0c203a]">
          <div className="flex items-center gap-2 min-w-0">
            <ShieldAlert className="w-4 h-4 text-amber-300 shrink-0" />
            <div className="min-w-0">
              <div className="text-sm font-extrabold tracking-tight truncate">
                Teste Anti-Cheat · Arena de Impacto
              </div>
              <div className="text-[11px] text-sky-200/80 tabular-nums">
                Tecla P para abrir/fechar · Papel: {snapshot?.selfRole ?? '—'} · Fase: {snapshot?.phase ?? '—'} · VL: {latestVl.toFixed(1)}/{maxVl}
              </div>
            </div>
          </div>
          <button
            id="btn-ko-ac-close"
            type="button"
            onClick={onClose}
            aria-label="Fechar painel"
            className="min-h-[34px] min-w-[34px] rounded-lg bg-white/8 hover:bg-white/16 border border-white/15 flex items-center justify-center cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto p-4 space-y-4">
          {/* Local Arena Roam (Disconnected from Server) */}
          <div className="rounded-lg bg-[#0d223d] border border-cyan-300/30 p-3 space-y-2.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider text-cyan-200">
                <Footprints className="w-3.5 h-3.5" />
                <span>Andar na Arena (Local · Sem Servidor)</span>
              </div>
              <span
                className={`text-[10px] font-mono font-bold px-2 py-0.5 rounded border ${
                  terraceCoords.insideServerBounds
                    ? 'bg-emerald-950/80 text-emerald-300 border-emerald-400/35'
                    : 'bg-rose-950/85 text-rose-300 border-rose-400/45'
                }`}
              >
                {terraceCoords.insideServerBounds ? 'Dentro dos limites' : 'Fora do terraço / Na arena'}
              </span>
            </div>

            <p className="text-[11px] text-sky-100/78 leading-snug">
              Ative para remover apenas o bloqueio local do terraço e caminhar/cair dentro da arena sem enviar movimento ao servidor. Use o botão abaixo para enviar sua posição atual e ver a resposta real do anti-cheat.
            </p>

            <div className="text-[11px] font-mono text-sky-200/90 tabular-nums bg-[#061120] border border-white/10 rounded px-2.5 py-1.5">
              X: {terraceCoords.x.toFixed(2)} · Y: {terraceCoords.y.toFixed(2)} · Z: {terraceCoords.z.toFixed(2)}
              {localArenaRoam ? ' · Rede pausada (local)' : ' · Rede ativa'}
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <button
                id="btn-ko-local-roam-toggle"
                type="button"
                onClick={() => onSetLocalArenaRoam(!localArenaRoam)}
                className={`min-h-[34px] px-3 rounded-lg text-[11px] font-bold border transition-colors cursor-pointer ${
                  localArenaRoam
                    ? 'bg-cyan-300 text-[#041b26] border-cyan-100'
                    : 'bg-[#102642] hover:bg-[#17365d] text-white border-white/15'
                }`}
              >
                {localArenaRoam ? 'Desativar modo local' : 'Liberar arena (local)'}
              </button>
              <button
                id="btn-ko-send-current-pos"
                type="button"
                onClick={onSendCurrentTerracePos}
                className="min-h-[34px] px-3 rounded-lg text-[11px] font-bold border border-amber-300/45 bg-amber-500/20 hover:bg-amber-500/32 text-amber-200 flex items-center gap-1.5 cursor-pointer"
              >
                <Send className="w-3.5 h-3.5" />
                <span>Enviar posição atual ao servidor</span>
              </button>
              <button
                id="btn-ko-reset-terrace"
                type="button"
                onClick={onResetToTerrace}
                className="min-h-[34px] px-3 rounded-lg text-[11px] font-bold border border-white/15 bg-white/8 hover:bg-white/16 text-sky-100 flex items-center gap-1.5 cursor-pointer"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                <span>Voltar ao terraço</span>
              </button>
            </div>
          </div>

          {/* Local-only Fly (hold L) & Anti-KB (stay rooted on hit) */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            {/* Local Fly (Hold L) */}
            <div className="rounded-lg bg-[#0d223d] border border-sky-300/30 p-3 flex flex-col justify-between gap-2.5">
              <div className="space-y-2">
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider text-sky-200">
                    <Wind className="w-3.5 h-3.5 shrink-0" />
                    <span>Fly Local [L]</span>
                  </div>
                  <span
                    className={`text-[10px] font-mono font-bold px-1.5 py-0.5 rounded border shrink-0 ${
                      localFlying
                        ? 'bg-sky-300 text-[#06182c] border-sky-100'
                        : localFlyEnabled
                          ? 'bg-amber-950/85 text-amber-300 border-amber-400/45'
                          : 'bg-[#061120] text-slate-400 border-white/12'
                    }`}
                  >
                    {localFlying ? 'VOANDO' : localFlyEnabled ? 'SEGURE L' : 'DESLIGADO'}
                  </span>
                </div>

                <p className="text-[11px] text-sky-100/78 leading-snug">
                  Segure <span className="font-mono font-bold text-white">L</span> para testar o Fly contra o anti-fly do servidor (puxa com gravidade igual ao BedWars). Com <span className="font-semibold text-cyan-200">Liberar arena (local)</span> ativo, fica offline.
                </p>

                <div className="text-[11px] font-mono text-sky-200/90 tabular-nums bg-[#061120] border border-white/10 rounded px-2.5 py-1.5">
                  Y: {terraceCoords.y.toFixed(2)} m · {localFlyEnabled ? (localFlying ? (localArenaRoam ? 'Voando (offline)' : 'Voando (testando AC)') : 'Pronto [L]') : 'Inativo'}
                </div>
              </div>

              <button
                id="btn-ko-local-fly-toggle"
                type="button"
                onClick={() => onSetLocalFlyEnabled(!localFlyEnabled)}
                className={`min-h-[34px] w-full px-3 rounded-lg text-[11px] font-bold border transition-colors cursor-pointer ${
                  localFlyEnabled
                    ? 'bg-sky-300 text-[#051829] border-sky-100'
                    : 'bg-[#102642] hover:bg-[#17365d] text-white border-white/15'
                }`}
              >
                {localFlyEnabled ? 'Desativar Fly [L]' : 'Ativar Fly [L]'}
              </button>
            </div>

            {/* Local Anti-KB (Stay Rooted on Hit) */}
            <div className="rounded-lg bg-[#0d223d] border border-rose-300/30 p-3 flex flex-col justify-between gap-2.5">
              <div className="space-y-2">
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider text-rose-200">
                    <Anchor className="w-3.5 h-3.5 shrink-0" />
                    <span>Anti-KB (Local)</span>
                  </div>
                  <span
                    className={`text-[10px] font-mono font-bold px-1.5 py-0.5 rounded border shrink-0 ${
                      localAntiKbEnabled
                        ? 'bg-rose-950/90 text-rose-200 border-rose-400/50'
                        : 'bg-[#061120] text-slate-400 border-white/12'
                    }`}
                  >
                    {localAntiKbEnabled ? 'TRAVADO' : 'DESLIGADO'}
                  </span>
                </div>

                <p className="text-[11px] text-sky-100/78 leading-snug">
                  Mantém seu boneco parado localmente mesmo ao levar impacto. Um marcador vermelho mostra onde o servidor realmente te colocou, sem alterar o anti-cheat.
                </p>

                <div className="text-[10px] font-mono text-sky-200/90 tabular-nums bg-[#061120] border border-white/10 rounded px-2.5 py-1.5 space-y-0.5">
                  <div>
                    Local:{' '}
                    {antiKbStatus.anchorPos
                      ? `${antiKbStatus.anchorPos.x.toFixed(1)}, ${antiKbStatus.anchorPos.y.toFixed(1)}, ${antiKbStatus.anchorPos.z.toFixed(1)}`
                      : '—'}
                  </div>
                  <div>
                    Servidor:{' '}
                    {antiKbStatus.serverPos
                      ? `${antiKbStatus.serverPos.x.toFixed(1)}, ${antiKbStatus.serverPos.y.toFixed(1)}, ${antiKbStatus.serverPos.z.toFixed(1)}`
                      : '—'}
                  </div>
                  <div className={antiKbStatus.driftMeters > 0.35 ? 'text-rose-300 font-bold' : 'text-slate-300'}>
                    Desvio bloqueado: {antiKbStatus.driftMeters.toFixed(2)} m
                  </div>
                </div>
              </div>

              <button
                id="btn-ko-local-antikb-toggle"
                type="button"
                onClick={() => onSetLocalAntiKbEnabled(!localAntiKbEnabled)}
                className={`min-h-[34px] w-full px-3 rounded-lg text-[11px] font-bold border transition-colors cursor-pointer ${
                  localAntiKbEnabled
                    ? 'bg-rose-400 text-[#22070c] border-rose-200'
                    : 'bg-[#102642] hover:bg-[#17365d] text-white border-white/15'
                }`}
              >
                {localAntiKbEnabled ? 'Desativar Anti-KB' : 'Ativar Anti-KB local'}
              </button>
            </div>
          </div>

          <p className="text-[11px] text-sky-100/75 leading-relaxed">
            Cada opção abaixo envia um pacote real ao servidor para validar o bloqueio autoritativo. Atingir{' '}
            <span className="font-bold text-amber-300">VL {maxVl}</span> expulsa o cliente da sala.
          </p>

          {/* Combat / Authority tests */}
          <div className="space-y-2">
            <div className="text-[11px] font-bold uppercase tracking-wider text-amber-300 flex items-center gap-1.5">
              <Zap className="w-3.5 h-3.5" />
              <span>Mira e Autoridade (Combate)</span>
            </div>
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
              {combatTests.map((t) => (
                <button
                  key={t.id}
                  id={t.id}
                  type="button"
                  onClick={t.run}
                  className="text-left px-2.5 py-2 rounded-lg bg-[#102642] hover:bg-[#17365d] active:scale-[0.98] border border-white/12 transition-colors cursor-pointer"
                >
                  <div className="text-[11px] font-bold text-white leading-tight">{t.label}</div>
                  <div className="text-[9px] text-sky-300/80 font-mono mt-0.5 truncate">{t.rule}</div>
                </button>
              ))}
            </div>
          </div>

          {/* Terrace tests */}
          <div className="space-y-2">
            <div className="text-[11px] font-bold uppercase tracking-wider text-emerald-300 flex items-center gap-1.5">
              <Zap className="w-3.5 h-3.5" />
              <span>Movimento e Limites (Terraço)</span>
            </div>
            <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
              {terraceTests.map((t) => (
                <button
                  key={t.id}
                  id={t.id}
                  type="button"
                  onClick={t.run}
                  className="text-left px-2.5 py-2 rounded-lg bg-[#102642] hover:bg-[#17365d] active:scale-[0.98] border border-white/12 transition-colors cursor-pointer"
                >
                  <div className="text-[11px] font-bold text-white leading-tight">{t.label}</div>
                  <div className="text-[9px] text-emerald-300/85 font-mono mt-0.5 truncate">{t.rule}</div>
                </button>
              ))}
            </div>
          </div>

          {/* Live Server Response Log */}
          <div className="space-y-2">
            <div className="flex items-center justify-between">
              <span className="text-[11px] font-bold uppercase tracking-wider text-rose-300">
                Respostas do Servidor ({history.length})
              </span>
              {history.length > 0 && (
                <button
                  id="btn-ko-ac-clear"
                  type="button"
                  onClick={onClearHistory}
                  className="text-[11px] text-sky-200 hover:text-white flex items-center gap-1 cursor-pointer"
                >
                  <Trash2 className="w-3 h-3" />
                  <span>Limpar</span>
                </button>
              )}
            </div>

            {history.length === 0 ? (
              <div className="rounded-lg bg-[#050e1a] border border-white/10 px-3 py-4 text-center text-xs text-slate-400">
                Nenhuma flag recebida ainda. Acione um teste acima.
              </div>
            ) : (
              <div className="rounded-lg bg-[#050e1a] border border-white/10 divide-y divide-white/8 max-h-[190px] overflow-y-auto">
                {history.map((item, idx) => (
                  <div key={`${item.timestamp}_${idx}`} className="px-3 py-2 text-[11px] space-y-0.5">
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-mono font-bold text-rose-300">
                        {item.rule}
                        {item.kicked ? ' · EXPULSO' : ''}
                      </span>
                      <span className="text-[10px] text-slate-400 tabular-nums">
                        VL {item.vl.toFixed(2)}/{item.maxVl} · {formatTime(item.timestamp)}
                      </span>
                    </div>
                    <div className="text-sky-100/85 leading-snug">{item.reason}</div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
