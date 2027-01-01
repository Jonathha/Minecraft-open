import React, { lazy, Suspense, useState } from 'react';
import { createRoot, hydrateRoot } from 'react-dom/client';
import { OpenWorldModal } from './components/OpenWorldModal';
import type { StartOpenWorldOptions } from './game/openworld/manager/owTypes';
import { requestGameFullscreen } from './utils/fullscreen';
import './index.css';

const Game = lazy(() => import('./App'));

class LaunchBoundary extends React.Component<React.PropsWithChildren, { error?: Error }> {
  state: { error?: Error } = {};
  static getDerivedStateFromError(error: Error) { return { error }; }
  render() {
    const { error } = this.state;
    if (!error) return this.props.children;
    const graphics = /webgl|graphics context/i.test(error.message);
    return (
      <main className="fixed inset-0 bg-slate-950 text-white grid place-items-center p-6">
        <section role="alert" className="max-w-md rounded-xl border border-white/15 bg-slate-900 p-6">
          <h1 className="text-xl font-bold mb-3">Não foi possível abrir o jogo</h1>
          <p>{graphics ? 'O navegador não iniciou o WebGL 2. Abra este link diretamente no Chrome com a aceleração gráfica ativada.' : 'Recarregue a página para tentar de novo.'}</p>
          <p className="mt-3 break-words text-sm text-slate-300">{error.message}</p>
          <button className="mt-5 px-4 py-3 rounded bg-emerald-700 font-bold" onClick={() => location.reload()}>Voltar ao menu</button>
        </section>
      </main>
    );
  }
}

function Launcher() {
  const [world, setWorld] = useState<StartOpenWorldOptions>();
  function enter(options: StartOpenWorldOptions) {
    if (navigator.maxTouchPoints > 0) requestGameFullscreen();
    setWorld(options);
  }
  if (!world) return <OpenWorldModal standalone isOpen onClose={() => {}} onCreateWorld={enter} onLoadWorld={saved => enter({saved})} />;
  return <Suspense fallback={<div className="fixed inset-0 grid place-items-center bg-slate-950 text-white">Carregando o jogo 3D…</div>}>
    <Game initialWorld={world} />
  </Suspense>;
}

const root = document.getElementById('root')!;
const direct = /^\/jogar\/?$/.test(location.pathname);
const app = <LaunchBoundary>{direct ? <Launcher /> : (
  <Suspense fallback={<div className="grid min-h-screen place-items-center text-white">Carregando o jogo…</div>}>
    <Game />
  </Suspense>
)}</LaunchBoundary>;
if (direct && root.hasChildNodes()) hydrateRoot(root, app);
else createRoot(root).render(app);
