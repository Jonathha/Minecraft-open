import React, { useEffect, useState } from 'react';
import {
  Check,
  Copy,
  Download,
  Globe,
  Mountain,
  Play,
  Plus,
  Shuffle,
  Trash2,
  Waves,
  X,
} from 'lucide-react';
import { PRESET_SEEDS, type OpenWorldConfig } from '../game/openworld/seedRng';
import {
  SavedOpenWorld,
  deleteWorldFromDB,
  downloadWorld,
  importWorld,
  listSavedWorlds,
} from '../game/openworld/worldStorage';
import { sounds } from '../game/audio/soundManager';

interface OpenWorldModalProps {
  standalone?: boolean;
  isOpen: boolean;
  onClose: () => void;
  onCreateWorld: (opts: {
    room?: string;
    name: string;
    seedInput: string;
    mode: 'survival' | 'creative';
    worldType: OpenWorldConfig['worldType'];
    renderDistance: number;
  }) => void;
  onLoadWorld: (saved: SavedOpenWorld) => void;
}

export const OpenWorldModal: React.FC<OpenWorldModalProps> = ({
  standalone = false,
  isOpen,
  onClose,
  onCreateWorld,
  onLoadWorld,
}) => {
  const [tab, setTab] = useState<'create' | 'saved'>('create');
  const [name, setName] = useState('Meu Mundo');
  const [seedInput, setSeedInput] = useState('');
  const [mode, setMode] = useState<'survival' | 'creative'>('survival');
  const [worldType, setWorldType] = useState<OpenWorldConfig['worldType']>('normal');
  const [renderDistance, setRenderDistance] = useState(standalone || (typeof navigator !== 'undefined' && navigator.maxTouchPoints > 0) ? 3 : 5);
  const [savedWorlds, setSavedWorlds] = useState<SavedOpenWorld[]>([]);
  const [room, setRoom] = useState('');
  const [importError, setImportError] = useState('');
  const [loading, setLoading] = useState(false);
  const [copiedId, setCopiedId] = useState<string | null>(null);

  useEffect(() => {
    if (!isOpen || tab !== 'saved') return;
    let active = true;
    setLoading(true);
    listSavedWorlds()
      .then((list) => {
        if (active) setSavedWorlds(list);
      })
      .finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, [isOpen, tab]);

  if (!isOpen) return null;

  const handleRandomSeed = () => {
    sounds.playClick();
    const num = Math.floor((Math.random() - 0.5) * 9_000_000_000_000);
    setSeedInput(String(num));
  };

  const handleCreate = () => {
    sounds.playClick();
    onCreateWorld({
      name: name.trim() || 'Meu Mundo',
      room: mode === 'creative' && room ? room : undefined,
      seedInput: mode === 'creative' && room ? 'sala-' + room : seedInput.trim(),
      mode,
      worldType: mode === 'creative' && room ? 'normal' : worldType,
      renderDistance,
    });
  };

  const handleDelete = async (id: string) => {
    sounds.playClick();
    await deleteWorldFromDB(id);
    setSavedWorlds((prev) => prev.filter((w) => w.id !== id));
  };

  const handleCopySeed = (id: string, seedText: string) => {
    sounds.playClick();
    navigator.clipboard?.writeText(seedText).catch(() => {});
    setCopiedId(id);
    window.setTimeout(() => setCopiedId((prev) => (prev === id ? null : prev)), 1500);
  };

  return (
    <div
      className={standalone ? 'world-start' : 'fixed inset-0 z-50 flex items-center justify-center bg-slate-950/75 p-4 font-sans'}
      onClick={(e) => {
        if (!standalone && e.target === e.currentTarget) {
          sounds.playClick();
          onClose();
        }
      }}
    >
      <div className="w-full max-w-[540px] max-h-[90vh] flex flex-col rounded-xl bg-[#0e2138] border border-white/18 shadow-2xl overflow-hidden text-white">
        {/* Header */}
        <div className="flex items-center justify-between px-5 py-4 border-b border-white/12">
          <div className="flex items-center gap-2.5">
            <Globe className="w-5 h-5 text-emerald-300 shrink-0" />
            <h2 className="font-display text-xl font-extrabold tracking-tight text-white">
              Mundo Aberto
            </h2>
          </div>
          {!standalone && <button
            type="button"
            onClick={() => {
              sounds.playClick();
              onClose();
            }}
            aria-label="Fechar"
            className="w-9 h-9 rounded-lg hover:bg-white/10 flex items-center justify-center text-sky-100/80 hover:text-white cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>}
        </div>

        {/* Segmented Tabs */}
        <div className="px-5 pt-4">
          <div className="flex items-center gap-1 p-1 bg-[#081526] rounded-lg border border-white/10">
            <button
              type="button"
              onClick={() => {
                sounds.playClick();
                setTab('create');
              }}
              className={`flex-1 py-2 text-xs font-semibold rounded-md transition-colors cursor-pointer whitespace-nowrap flex items-center justify-center gap-1.5 ${
                tab === 'create'
                  ? 'bg-emerald-400 text-[#05231b]'
                  : 'text-sky-100/75 hover:text-white'
              }`}
            >
              <Plus className="w-3.5 h-3.5" />
              <span>Criar Novo Mundo</span>
            </button>
            <button
              type="button"
              onClick={() => {
                sounds.playClick();
                setTab('saved');
              }}
              className={`flex-1 py-2 text-xs font-semibold rounded-md transition-colors cursor-pointer whitespace-nowrap ${
                tab === 'saved'
                  ? 'bg-emerald-400 text-[#05231b]'
                  : 'text-sky-100/75 hover:text-white'
              }`}
            >
              Mundos Salvos{tab === 'saved' && !loading ? ' (' + savedWorlds.length + ')' : ''}
            </button>
          </div>
        </div>

        {/* Body */}
        <div className="p-5 overflow-y-auto space-y-4">
          {tab === 'saved' && (
            <div className="flex flex-wrap items-center gap-2 text-xs">
              <label className="cursor-pointer rounded-md bg-white/10 px-3 py-2 text-white">
                Importar uma cópia
                <input type="file" className="sr-only" accept=".json" onChange={async (event) => {
                  const file = event.target.files?.[0];
                  event.target.value = '';
                  if (!file) return;
                  setImportError('');
                  try {
                    const world = await importWorld(file);
                    setSavedWorlds(prev => [world, ...prev]);
                  } catch (error) {
                    setImportError(error instanceof Error && error.message.startsWith('Falha ao salvar') ? error.message : 'Arquivo de mundo inválido ou incompatível.');
                  }
                }} />
              </label>
              {importError && <span role="alert" className="text-rose-300">{importError}</span>}
            </div>
          )}
          {tab === 'create' ? (
            <>
              <div>
                <label htmlFor="ow-world-name" className="block text-xs font-semibold text-sky-100/85 mb-1.5">
                  Nome do Mundo
                </label>
                <input
                  id="ow-world-name"
                  type="text"
                  value={name}
                  maxLength={32}
                  onChange={(e) => setName(e.target.value)}
                  className="w-full h-11 px-3 rounded-lg bg-[#081526] border border-white/15 focus:border-emerald-300 text-sm text-white placeholder:text-sky-100/40 focus:outline-none"
                  placeholder="Ex.: Minha Aventura"
                />
              </div>

              <div>
                <div className="flex items-center justify-between mb-1.5">
                  <label htmlFor="ow-seed-input" className="text-xs font-semibold text-sky-100/85">
                    Seed do Mundo (texto ou número)
                  </label>
                  <button
                    type="button"
                    onClick={handleRandomSeed}
                    className="inline-flex items-center gap-1 text-xs font-semibold text-emerald-300 hover:text-emerald-200 cursor-pointer"
                  >
                    <Shuffle className="w-3.5 h-3.5" />
                    <span>Aleatória</span>
                  </button>
                </div>
                <input
                  id="ow-seed-input"
                  type="text"
                  value={seedInput}
                  maxLength={40}
                  onChange={(e) => setSeedInput(e.target.value)}
                  className="w-full h-11 px-3 rounded-lg bg-[#081526] border border-white/15 focus:border-emerald-300 text-sm font-mono text-white placeholder:text-sky-100/40 focus:outline-none"
                  placeholder="Deixe vazio para gerar aleatoriamente"
                />
                {/* Quick Preset Seeds */}
                <div className="mt-2 grid grid-cols-2 gap-1.5">
                  {PRESET_SEEDS.map((preset) => (
                    <button
                      key={preset.id}
                      type="button"
                      onClick={() => {
                        sounds.playClick();
                        setSeedInput(preset.seed);
                        setWorldType(preset.worldType);
                      }}
                      className={`text-left px-2.5 py-2 rounded-lg border text-xs transition-colors cursor-pointer ${
                        seedInput === preset.seed
                          ? 'bg-emerald-400/18 border-emerald-300/60 text-white'
                          : 'bg-[#081526]/70 border-white/10 text-sky-100/80 hover:border-white/25 hover:text-white'
                      }`}
                    >
                      <div className="font-semibold truncate">{preset.label}</div>
                      <div className="text-[11px] font-mono text-sky-200/60 truncate">
                        {preset.seed}
                      </div>
                    </button>
                  ))}
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <div className="text-xs font-semibold text-sky-100/85 mb-1.5">Modo de Jogo</div>
                  <div className="flex gap-1 p-1 bg-[#081526] rounded-lg border border-white/10">
                    <button
                      type="button"
                      onClick={() => {
                        sounds.playClick();
                        setMode('survival');
                      }}
                      className={`flex-1 py-2 text-xs font-semibold rounded-md cursor-pointer ${
                        mode === 'survival' ? 'bg-amber-400 text-[#1e1203]' : 'text-sky-100/75 hover:text-white'
                      }`}
                    >
                      Sobrevivência
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        sounds.playClick();
                        setMode('creative');
                      }}
                      className={`flex-1 py-2 text-xs font-semibold rounded-md cursor-pointer ${
                        mode === 'creative' ? 'bg-sky-400 text-[#051a2e]' : 'text-sky-100/75 hover:text-white'
                      }`}
                    >
                      Criativo
                    </button>
                  </div>
                </div>

                <div>
                  <div className="text-xs font-semibold text-sky-100/85 mb-1.5">Tipo de Relevo</div>
                  <div className="flex gap-1 p-1 bg-[#081526] rounded-lg border border-white/10">
                    <button
                      type="button"
                      onClick={() => {
                        sounds.playClick();
                        setWorldType('normal');
                      }}
                      className={`flex-1 py-2 text-xs font-semibold rounded-md cursor-pointer inline-flex items-center justify-center gap-1 ${
                        worldType === 'normal' ? 'bg-white/20 text-white' : 'text-sky-100/70 hover:text-white'
                      }`}
                    >
                      <Globe className="w-3.5 h-3.5" />
                      <span>Normal</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        sounds.playClick();
                        setWorldType('mountains');
                      }}
                      className={`flex-1 py-2 text-xs font-semibold rounded-md cursor-pointer inline-flex items-center justify-center gap-1 ${
                        worldType === 'mountains' ? 'bg-white/20 text-white' : 'text-sky-100/70 hover:text-white'
                      }`}
                    >
                      <Mountain className="w-3.5 h-3.5" />
                      <span>Picos</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        sounds.playClick();
                        setWorldType('islands');
                      }}
                      className={`flex-1 py-2 text-xs font-semibold rounded-md cursor-pointer inline-flex items-center justify-center gap-1 ${
                        worldType === 'islands' ? 'bg-white/20 text-white' : 'text-sky-100/70 hover:text-white'
                      }`}
                    >
                      <Waves className="w-3.5 h-3.5" />
                      <span>Ilhas</span>
                    </button>
                  </div>
                </div>
              </div>

              <div>
                <div className="flex items-center justify-between text-xs mb-1.5">
                  <label htmlFor="ow-render-dist" className="font-semibold text-sky-100/85">
                    Distância de Visão
                  </label>
                  <span className="font-mono tabular-nums text-emerald-300 font-semibold">
                    {renderDistance} chunks
                  </span>
                </div>
                <input
                  id="ow-render-dist"
                  type="range"
                  min={3}
                  max={8}
                  step={1}
                  value={renderDistance}
                  onChange={(e) => setRenderDistance(Number(e.target.value))}
                  className="w-full bw-slider"
                />
              </div>

              {mode === 'creative' && (
                <label className="block text-xs text-sky-100">
                  Sala de construção opcional · até 8 pessoas
                  <input value={room} maxLength={16} placeholder="Código de 6 a 16 letras ou números"
                    className="w-full p-2 bg-black/30 text-white mt-1 rounded" onChange={e => setRoom(e.target.value.toUpperCase().replace(/[^A-Z0-9]/g,''))} />
                  {room && <span>O código define a seed e o terreno normal. A sala termina quando todos saem. Cada jogador mantém uma cópia local.</span>}
                </label>
              )}
              <button
                disabled={mode === 'creative' && room.length > 0 && room.length < 6}
                id="btn-ow-create-start"
                type="button"
                onClick={handleCreate}
                className="w-full min-h-[50px] rounded-lg bg-emerald-400 hover:bg-emerald-300 text-[#05231b] border-b-4 border-b-emerald-700 active:border-b-0 active:translate-y-[3px] font-extrabold text-sm cursor-pointer flex items-center justify-center gap-2 transition-all"
              >
                <Play className="w-4 h-4 fill-current" />
                <span>{room && mode === 'creative' ? 'Entrar na sala' : 'Criar e Entrar no Mundo'}</span>
              </button>
            </>
          ) : loading ? (
            <div className="py-10 text-center text-sm text-sky-100/70">Carregando mundos salvos...</div>
          ) : savedWorlds.length === 0 ? (
            <div className="py-10 text-center space-y-2">
              <div className="text-sm font-semibold text-white">Nenhum mundo salvo ainda</div>
              <p className="text-xs text-sky-100/65">
                Crie um mundo na aba anterior — o progresso é salvo automaticamente neste navegador.
              </p>
            </div>
          ) : (
            <div className="space-y-2">
              {savedWorlds.map((w) => (
                <div
                  key={w.id}
                  className="flex flex-wrap items-center justify-between gap-3 p-3 rounded-lg bg-[#081526] border border-white/12"
                >
                  <div className="min-w-0">
                    <div className="text-sm font-bold text-white truncate">{w.name}</div>
                    <div className="text-xs text-sky-100/65 flex items-center flex-wrap gap-x-2 tabular-nums">
                      <span>{w.mode === 'creative' ? 'Criativo' : 'Sobrevivência'}</span>
                      <span aria-hidden="true">·</span>
                      <span className="font-mono truncate max-w-[160px]">Seed: {w.seedInput}</span>
                      <span aria-hidden="true">·</span>
                      <span>{w.deltas?.length ?? 0} alterações</span>
                    </div>
                  </div>
                  <div className="flex items-center gap-1.5 shrink-0">
                    <button
                      type="button"
                      onClick={() => downloadWorld(w)}
                      aria-label="Exportar mundo"
                      title="Exportar mundo"
                      className="w-9 h-9 rounded-md bg-white/8 hover:bg-white/16 flex items-center justify-center text-sky-100 cursor-pointer"
                    >
                      <Download className="w-4 h-4" />
                    </button>
                    <button
                      type="button"
                      onClick={() => handleCopySeed(w.id, w.seedInput)}
                      title="Copiar Seed"
                      className="w-9 h-9 rounded-md bg-white/8 hover:bg-white/16 flex items-center justify-center text-sky-100 cursor-pointer"
                    >
                      {copiedId === w.id ? <Check className="w-4 h-4 text-emerald-300" /> : <Copy className="w-4 h-4" />}
                    </button>
                    <button
                      type="button"
                      onClick={() => handleDelete(w.id)}
                      title="Excluir mundo"
                      className="w-9 h-9 rounded-md bg-rose-500/15 hover:bg-rose-500/30 flex items-center justify-center text-rose-300 cursor-pointer"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        sounds.playClick();
                        onLoadWorld(w);
                      }}
                      className="h-9 px-3 rounded-md bg-emerald-400 hover:bg-emerald-300 text-[#05231b] text-xs font-extrabold cursor-pointer flex items-center gap-1"
                    >
                      <Play className="w-3.5 h-3.5 fill-current" />
                      <span>Jogar</span>
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
