import React, { useEffect, useState } from 'react';
import { Check, Copy, Settings2, X, Globe2, Monitor, Gamepad2, Volume2 } from 'lucide-react';
import type { OpenWorldSnapshot } from '../../game/openworld/openWorldManager';
import { sounds } from '../../game/audio/soundManager';
import { OWPauseActions } from './OWPauseActions';
import { useOWDialog } from './useOWDialog';
import { type CloudQuality } from './owOverlayTypes';

interface OWPauseModalProps {
  snapshot: OpenWorldSnapshot;
  onTogglePause: (open: boolean) => void;
  onSetMode: (mode: 'survival' | 'creative') => void;
  onSetTime: (preset: 'morning' | 'noon' | 'sunset' | 'night') => void;
  onSetRenderDistance: (rd: number) => void;
  cloudQuality: CloudQuality;
  onSetCloudQuality: (quality: CloudQuality) => void;
  mouseSensitivity: number;
  onSetMouseSensitivity: (value: number) => void;
  effectVolume: number;
  onSetEffectVolume: (value: number) => void;
  onSave: () => void;
  onTravel?: (region: 'home' | 'frost' | 'geode') => void;
  onTeleportSpawn: () => void;
  onExitToMenu: () => void;
}

const TIME_PRESETS = [
  ['morning', 'Manhã'],
  ['noon', 'Dia'],
  ['sunset', 'Tarde'],
  ['night', 'Noite'],
] as const;

const SETTINGS_TABS = [
  ['world', 'Mundo', Globe2],
  ['graphics', 'Vídeo', Monitor],
  ['controls', 'Controles', Gamepad2],
  ['audio', 'Áudio', Volume2],
] as const;

const CLOUD_PRESETS: Array<[CloudQuality, string]> = [['off', 'Desligadas'], ['fast', 'Rápidas'], ['fancy', 'Detalhadas']];
const blockClass = 'ow-settings-group w-full min-w-0 p-3';
const choiceClass = 'ow-game-button min-w-0 flex-1 min-h-9 text-xs font-semibold cursor-pointer px-1.5';

export const OWPauseModal: React.FC<OWPauseModalProps> = ({
  snapshot,
  onTogglePause,
  onSetMode,
  onSetTime,
  onSetRenderDistance,
  cloudQuality,
  onSetCloudQuality,
  mouseSensitivity,
  onSetMouseSensitivity,
  effectVolume,
  onSetEffectVolume,
  onSave,
  onTravel,
  onTeleportSpawn,
  onExitToMenu,
}) => {
  const { dialogRef, trapTab } = useOWDialog();
  const [copied, setCopied] = useState(false);
  const [copyFailed, setCopyFailed] = useState(false);
  const [tab, setTab] = useState<(typeof SETTINGS_TABS)[number][0]>('world');
  const showSaved = snapshot.savedToastAt > 0 && performance.now() - snapshot.savedToastAt < 2200;

  useEffect(() => {
    if (!copied && !copyFailed) return;
    const timer = window.setTimeout(() => { setCopied(false); setCopyFailed(false); }, 1800);
    return () => window.clearTimeout(timer);
  }, [copied, copyFailed]);

  const handleCopySeed = async () => {
    try {
      if (!navigator.clipboard) throw new Error('Clipboard unavailable');
      await navigator.clipboard.writeText(snapshot.seedInput);
      setCopied(true);
      setCopyFailed(false);
    } catch {
      setCopied(false);
      setCopyFailed(true);
    }
  };

  return (
    <div className="fixed inset-0 z-40 flex items-center justify-center bg-black/65 pointer-events-auto p-2 sm:p-4"
      onKeyDown={(e) => {
        if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); onTogglePause(false); }
        else trapTab(e);
      }}>
      <section ref={dialogRef} tabIndex={-1} role="dialog" aria-modal="true" aria-label="Configurações"
        className="w-full max-w-[520px] max-h-[calc(100dvh-1rem)] sm:max-h-[90dvh] flex flex-col ow-game-panel overflow-hidden outline-none">
        <header className="ow-game-header shrink-0 flex items-center justify-between px-3 sm:px-5 py-3 gap-3">
          <div className="min-w-0">
            <h2 className="ow-game-title flex gap-2 items-center font-display text-2xl font-extrabold leading-none"><Settings2 className="w-5 h-5 text-white/60" />Configurações</h2>
            <p className="mt-1 text-xs truncate text-white/60">{snapshot.worldName}</p>
          </div>
          <button type="button" onClick={() => onTogglePause(false)} aria-label="Fechar configurações" className="ow-game-button w-9 h-9 flex items-center justify-center cursor-pointer">
            <X className="w-5 h-5" />
          </button>
        </header>

        <div className="ow-game-tabs shrink-0 grid grid-cols-4">
          {SETTINGS_TABS.map(([id, label, Icon]) => (
            <button key={id} type="button" aria-pressed={tab === id} onClick={() => setTab(id)}
              className="ow-game-button flex items-center justify-center gap-1 px-1 py-2.5 text-xs sm:text-sm font-bold cursor-pointer">
              <Icon aria-hidden="true" className="hidden min-[375px]:block w-4 h-4 shrink-0" />
              {label}
            </button>
          ))}
        </div>

        <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain p-3 sm:p-5 space-y-3">
          {tab === 'world' && (
            <>
              <div className={blockClass}>
                <p className="text-xs font-semibold text-white/70 mb-2">{snapshot.room ?? 'Modo de jogo'}</p>
                <div className="flex gap-1.5">
                  <button type="button" disabled={!!snapshot.room} onClick={() => { sounds.playClick(); onSetMode('survival'); }} aria-pressed={snapshot.mode === 'survival'} className={choiceClass}>Sobrevivência</button>
                  <button type="button" onClick={() => { sounds.playClick(); onSetMode('creative'); }} aria-pressed={snapshot.mode === 'creative'} className={choiceClass}>Criativo</button>
                </div>
              </div>
              <div className={blockClass}>
                {!snapshot.room && onTravel && (
                  <div className="mb-4">
                    <p className="text-xs font-semibold text-white/70 mb-2">Viajar com o inventário</p>
                    <div className="flex gap-1">
                      {([['home','Origem'],['frost','Ilhas de Gelo'],['geode','Geodo']] as const).map(([id, label]) =>
                        <button type="button" key={id} className={choiceClass} aria-pressed={snapshot.region === id}
                          disabled={snapshot.region === id} onClick={() => onTravel(id)}>{label}</button>)}
                    </div>
                  </div>
                )}
                <p className="text-xs font-semibold text-white/70 mb-2">Horário do mundo</p>
                <div className="grid grid-cols-4 gap-1">
                  {TIME_PRESETS.map(([key, label]) => (
                    <button key={key} type="button" onClick={() => { sounds.playClick(); onSetTime(key); }} className={choiceClass}>{label}</button>
                  ))}
                </div>
              </div>
              <div className={`${blockClass} flex items-center justify-between gap-2`}>
                <div className="min-w-0">
                  <p className="text-xs font-semibold text-white/70 mb-1">Seed</p>
                  <p className="font-mono text-xs select-text break-all">{snapshot.seedInput}</p>
                </div>
                <button type="button" onClick={() => void handleCopySeed()} aria-label="Copiar seed"
                  className="ow-game-button shrink-0 min-h-9 px-2 text-xs flex items-center gap-1.5 cursor-pointer">
                  {copied ? <Check className="w-4 h-4" /> : <Copy className="w-4 h-4" />}
                  {copied ? 'Copiada' : copyFailed ? 'Falhou' : 'Copiar'}
                </button>
              </div>
            </>
          )}
          {tab === 'graphics' && (
            <>
              <div className={blockClass}>
                <div className="flex items-center justify-between text-xs mb-3 gap-2">
                  <label htmlFor="ow-render-distance" className="font-semibold text-white/75">Distância de visão</label>
                  <span className="font-mono tabular-nums text-[#f7db87]">{snapshot.renderDistance} chunks</span>
                </div>
                <input id="ow-render-distance" type="range" min={3} max={8} step={1}
                  value={snapshot.renderDistance} onChange={(e) => onSetRenderDistance(Number(e.target.value))} className="w-full ow-game-slider" />
                <div className="flex justify-between text-[11px] text-white/50 mt-1"><span>Desempenho</span><span>Distância</span></div>
              </div>
              <div className={blockClass}>
                <p className="text-xs font-semibold text-white/70 mb-2">Nuvens</p>
                <div className="grid grid-cols-3 gap-1">
                  {CLOUD_PRESETS.map(([quality, label]) => (
                    <button key={quality} type="button" aria-pressed={cloudQuality === quality} className={choiceClass}
                      onClick={() => { sounds.playClick(); onSetCloudQuality(quality); }}>{label}</button>
                  ))}
                </div>
              </div>
            </>
          )}
          {tab === 'controls' && (
            <>
              <div className={blockClass}>
                <div className="flex items-center justify-between text-xs mb-3 gap-2">
                  <label htmlFor="ow-sensitivity" className="font-semibold text-white/75">Sensibilidade da câmera</label>
                  <span className="font-mono tabular-nums text-[#f7db87]">{Math.round(mouseSensitivity * 100)}%</span>
                </div>
                <input id="ow-sensitivity" type="range" min={0.3} max={3} step={0.05}
                  value={mouseSensitivity} onChange={(e) => onSetMouseSensitivity(Number(e.target.value))} className="w-full ow-game-slider" />
                <div className="flex justify-between text-[11px] text-white/50 mt-1"><span>Menor</span><span>Maior</span></div>
              </div>
              <div className={blockClass}>
                <p className="text-xs font-semibold text-white/70 mb-2">Teclado e mouse</p>
                <dl className="text-xs space-y-2">
                  {[
                    ['Mover', 'W A S D / setas'], ['Pular', 'Espaço'], ['Agachar', 'Shift'], ['Correr', 'Ctrl'],
                    ['Quebrar / colocar bloco', 'Mouse esquerdo / direito'], ['Barra rápida', '1 a 9 / rolagem'], ['Inventário', 'E'], ['Voar no criativo', 'F / espaço 2×'],
                    ['Configurações', 'Esc'], ['Diagnóstico', 'F3'],
                  ].map(([action, key]) => (
                    <div className="flex justify-between gap-2" key={action}><dt className="text-white/65">{action}</dt><dd className="text-right font-mono font-semibold">{key}</dd></div>
                  ))}
                </dl>
              </div>
            </>
          )}
          {tab === 'audio' && (
            <div className={blockClass}>
              <div className="flex items-center justify-between text-xs mb-3 gap-2">
                <label htmlFor="ow-effect-volume" className="font-semibold text-white/75">Volume dos efeitos</label>
                <span className="font-mono tabular-nums text-[#f7db87]">{Math.round(effectVolume * 100)}%</span>
              </div>
              <input id="ow-effect-volume" type="range" min={0} max={1} step={0.05}
                value={effectVolume} onChange={(e) => onSetEffectVolume(Number(e.target.value))} className="w-full ow-game-slider" />
              <div className="flex justify-between text-[11px] text-white/50 mt-1"><span>Silêncio</span><span>100%</span></div>
            </div>
          )}
          <OWPauseActions onTogglePause={onTogglePause} onSave={onSave} onTeleportSpawn={onTeleportSpawn} onExitToMenu={onExitToMenu} showSaved={showSaved} />
        </div>
      </section>
    </div>
  );
};
