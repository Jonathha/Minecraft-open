import React, { useEffect, useRef, useState } from 'react';
import { GameEngine } from './game/gameEngine';
import type { StartOpenWorldOptions } from './game/openworld/manager/owTypes';
import { MainMenu } from './components/MainMenu';
import { GameHud } from './components/GameHud';
import { MobileControls } from './components/MobileControls';
import { GameModalsAndOverlays } from './components/GameModalsAndOverlays';
import { useGameInput } from './hooks/useGameInput';
import { useGameStateSync } from './hooks/useGameStateSync';
import { useRejectionLogsListener } from './hooks/useRejectionLogsListener';
import { requestGameFullscreen } from './utils/fullscreen';
import { OpenWorldModal } from './components/OpenWorldModal';
import { OpenWorldOverlay } from './components/OpenWorldOverlay';
import { OW_CRAFT_RECIPES } from './game/openworld/blocks';
import { KnockoutHud } from './components/knockout/KnockoutHud';

type OWPreferences = { mouseSensitivity: number; effectVolume: number; cloudQuality: 'off' | 'fast' | 'fancy' };
const OW_PREFERENCES_KEY = 'ow_preferences_v1';
const DEFAULT_OW_PREFERENCES: OWPreferences = { mouseSensitivity: 1, effectVolume: 1, cloudQuality: 'fancy' };
function readOWPreferences(): OWPreferences {
  try {
    const value = JSON.parse(localStorage.getItem(OW_PREFERENCES_KEY) ?? '{}');
    const legacySensitivity = Number(localStorage.getItem('bw_sensitivity'));
    const defaultSensitivity = Number.isFinite(legacySensitivity) && legacySensitivity >= 0.3 && legacySensitivity <= 3 ? legacySensitivity : 1;
    return {
      mouseSensitivity: Number.isFinite(value.mouseSensitivity) ? Math.max(0.3, Math.min(3, value.mouseSensitivity)) : defaultSensitivity,
      effectVolume: Number.isFinite(value.effectVolume) ? Math.max(0, Math.min(1, value.effectVolume)) : 1,
      cloudQuality: value.cloudQuality === 'off' || value.cloudQuality === 'fast' ? value.cloudQuality : 'fancy',
    };
  } catch { return DEFAULT_OW_PREFERENCES; }
}

export default function App({ initialWorld }: { initialWorld?: StartOpenWorldOptions }) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const engineRef = useRef<GameEngine | null>(null);
  const prevActiveShopRef = useRef<'item_shop' | 'upgrade_shop' | null>(null);
  const needsResumeAfterShopRef = useRef(false);
  const skipCanvasActionRef = useRef(false);
  const owPointerLockUnavailable = useRef(false);
  const koPointerActiveRef = useRef(false);
  const koLastPointerXRef = useRef(0);
  const koLastPointerYRef = useRef(0);

  const [activeShop, setActiveShop] = useState<'item_shop' | 'upgrade_shop' | null>(null);
  const [banModalOpen, setBanModalOpen] = useState(false);
  const [banReason, setBanReason] = useState('Scaffold / Rotação impossível detectada');
  const [banVL, setBanVL] = useState(8.0);
  const [logsModalOpen, setLogsModalOpen] = useState(false);
  const [mobileSneaking, setMobileSneaking] = useState(false);
  const [reportModalOpen, setReportModalOpen] = useState(false);
  const [reportFeedback, setReportFeedback] = useState<{ status: string; message: string; alreadyReported?: boolean; suspicionDetected?: boolean; suspicionLevel?: string } | null>(null);
  const [mailboxOpen, setMailboxOpen] = useState(false);
  const [rankingOpen, setRankingOpen] = useState(false);
  const [rankingTab, setRankingTab] = useState<'ranks' | 'leaderboard'>('ranks');
  const [owModalOpen, setOwModalOpen] = useState(false);
  const [owInventoryOpen, setOwInventoryOpen] = useState(false);
  const [owPauseOpen, setOwPauseOpen] = useState(false);
  const [owDebugOpen, setOwDebugOpen] = useState(false);
  const [owPreferences, setOwPreferences] = useState<OWPreferences>(readOWPreferences);

  const {
    gameState,
    health,
    resources,
    matchInfo,
    hotbar,
    selectedSlot,
    setSelectedSlot,
    inQueue,
    queueStatus,
    isMobile,
    freeCamEnabled,
    hurtActive,
    shieldActive,
    isRespawning,
    respawnRemainingMs,
    replayState,
    replayWatchedOnce,
    replayLoading,
    setReplayLoading,
    replayError,
    setReplayError,
    hasReportedMatch,
    mailboxItems,
    mailboxUnreadCount,
    rankProfile,
    leaderboardEntries,
    leaderboardTotalPlayers,
    leaderboardSelfPosition,
    lastMatchResult,
    knockoutState,
    openWorldState,
  } = useGameStateSync({
    canvasRef,
    engineRef,
    setActiveShop,
    setReportModalOpen,
    setReportFeedback,
    setBanReason,
    setBanVL,
    setBanModalOpen,
  });

  useEffect(() => {
    if (initialWorld) engineRef.current?.startOpenWorld(initialWorld);
  }, [initialWorld]);

  useEffect(() => {
    if (gameState === 'openworld') {
      try { localStorage.setItem(OW_PREFERENCES_KEY, JSON.stringify(owPreferences)); } catch { /* storage unavailable */ }
      const ow = engineRef.current?.openWorld;
      if (ow) {
        ow.mouseSensitivity = owPreferences.mouseSensitivity;
        ow.setEffectVolume(owPreferences.effectVolume);
        ow.setCloudMode(owPreferences.cloudQuality);
      }
    }
  }, [gameState, owPreferences]);

  useEffect(() => {
    if (gameState === 'openworld' && !owInventoryOpen && !owPauseOpen && !owModalOpen) {
      canvasRef.current?.focus({ preventScroll: true });
    }
  }, [gameState, owInventoryOpen, owPauseOpen, owModalOpen]);

  const owDead = gameState === 'openworld' && openWorldState?.health === 0;
  useEffect(() => {
    if (!owDead) return;
    document.exitPointerLock?.();
    setOwInventoryOpen(false);
    setOwPauseOpen(false);
  }, [owDead]);

  const { rejectionCount } = useRejectionLogsListener(
    setLogsModalOpen,
    gameState !== 'openworld' && gameState !== 'knockout'
  );
  useGameInput({
    engineRef,
    canvasRef,
    activeShop,
    setActiveShop,
    setSelectedSlot,
    modalOpen: owDead || reportModalOpen || banModalOpen || logsModalOpen || mailboxOpen || rankingOpen || owModalOpen || owInventoryOpen || owPauseOpen,
    skipCanvasActionRef,
  });

  useEffect(() => {
    const onPointerLockChange = () => {
      if (document.pointerLockElement === canvasRef.current) {
        needsResumeAfterShopRef.current = false;
        skipCanvasActionRef.current = false;
      }
    };
    document.addEventListener('pointerlockchange', onPointerLockChange);
    return () => document.removeEventListener('pointerlockchange', onPointerLockChange);
  }, []);

  useEffect(() => {
    if (prevActiveShopRef.current && !activeShop) {
      needsResumeAfterShopRef.current = true;
    }
    if (activeShop) {
      needsResumeAfterShopRef.current = false;
      skipCanvasActionRef.current = false;
    }
    prevActiveShopRef.current = activeShop;
  }, [activeShop]);

  useEffect(() => {
    if (isRespawning || gameState === 'menu' || gameState === 'ended' || gameState === 'replay') {
      setMobileSneaking(false);
      engineRef.current?.player.setSneak(false);
    }
    if (gameState !== 'menu' && gameState !== 'lobby') {
      setMailboxOpen(false);
    }
    if (gameState === 'match') {
      setRankingOpen(false);
    }
    if (gameState !== 'openworld') {
      setOwInventoryOpen(false);
      setOwPauseOpen(false);
    } else {
      setLogsModalOpen(false);
      setBanModalOpen(false);
    }
    if (gameState === 'openworld' && engineRef.current) engineRef.current.openWorld.paused = owPauseOpen;
    if (owInventoryOpen || owPauseOpen || owModalOpen) {
      engineRef.current?.openWorld.clearInputs();
    }
    if (activeShop || banModalOpen || logsModalOpen || reportModalOpen || mailboxOpen || rankingOpen || isRespawning || gameState === 'menu' || gameState === 'ended' || gameState === 'replay') {
      engineRef.current?.interaction.stopBreak();
      engineRef.current?.interaction.stopPlace();
      if (activeShop) {
        engineRef.current?.player.clearInputs();
      }
    }
  }, [isRespawning, gameState, activeShop, banModalOpen, logsModalOpen, reportModalOpen, mailboxOpen, rankingOpen, owInventoryOpen, owPauseOpen, owModalOpen]);

  useEffect(() => {
    if (gameState !== 'openworld' || owDead) return;
    const onOwKeyDown = (e: KeyboardEvent) => {
      if (e.repeat) return;
      const target = e.target;
      if (target instanceof HTMLElement && (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA' || target.isContentEditable)) return;
      if (e.code === 'F3') {
        e.preventDefault();
        setOwDebugOpen((prev) => !prev);
      } else if (e.code === 'KeyE') {
        e.preventDefault();
        if (owPauseOpen) return;
        setOwInventoryOpen((prev) => {
          const next = !prev;
          if (next) {
            document.exitPointerLock?.();
            engineRef.current?.openWorld.clearInputs();
          }
          return next;
        });
      } else if (e.code === 'Escape') {
        if (owInventoryOpen) {
          e.preventDefault();
          setOwInventoryOpen(false);
        } else {
          e.preventDefault();
          setOwPauseOpen((prev) => {
            const next = !prev;
            if (next) {
              document.exitPointerLock?.();
              engineRef.current?.openWorld.clearInputs();
            }
            return next;
          });
        }
      }
    };
    window.addEventListener('keydown', onOwKeyDown);
    return () => window.removeEventListener('keydown', onOwKeyDown);
  }, [gameState, owInventoryOpen, owPauseOpen, owDead]);

  const handleCanvasMouseDown = (e: React.MouseEvent<HTMLCanvasElement>) => {
    const engine = engineRef.current;
    if (!engine || activeShop || gameState === 'menu' || gameState === 'ended' || gameState === 'replay' || banModalOpen || logsModalOpen || reportModalOpen || mailboxOpen || rankingOpen || owModalOpen || owInventoryOpen || owPauseOpen) return;
    if (gameState === 'knockout') {
      koPointerActiveRef.current = true;
      koLastPointerXRef.current = e.clientX;
      koLastPointerYRef.current = e.clientY;
      return;
    }
    if (!isMobile && document.pointerLockElement !== canvasRef.current) {
      if (gameState === 'openworld' && !owPointerLockUnavailable.current && typeof canvasRef.current?.requestPointerLock === 'function') {
        skipCanvasActionRef.current = true;
        window.setTimeout(() => { skipCanvasActionRef.current = false; }, 0);
        try { canvasRef.current.requestPointerLock()?.catch?.(() => { owPointerLockUnavailable.current = true; }); }
        catch { owPointerLockUnavailable.current = true; }
        return;
      }
      if (needsResumeAfterShopRef.current) {
        needsResumeAfterShopRef.current = false;
        skipCanvasActionRef.current = true;
        window.setTimeout(() => {
          skipCanvasActionRef.current = false;
        }, 0);
      }
      try { canvasRef.current?.requestPointerLock?.()?.catch?.(() => {}); } catch {}
    }
  };

  const handleCanvasMouseMove = (e: React.MouseEvent<HTMLCanvasElement>) => {
    if (gameState !== 'knockout' || !koPointerActiveRef.current) return;
    const engine = engineRef.current;
    if (!engine) return;
    const dx = e.clientX - koLastPointerXRef.current;
    const dy = e.clientY - koLastPointerYRef.current;
    koLastPointerXRef.current = e.clientX;
    koLastPointerYRef.current = e.clientY;
    engine.knockout.handleLookDrag(dx, dy);
  };

  const handleCanvasTouchStart = (e: React.TouchEvent<HTMLCanvasElement>) => {
    if (gameState === 'knockout') {
      const t = e.touches[0];
      if (!t || !engineRef.current) return;
      koPointerActiveRef.current = true;
      koLastPointerXRef.current = t.clientX;
      koLastPointerYRef.current = t.clientY;
      return;
    }
    if (isMobile && (gameState === 'lobby' || gameState === 'match')) {
      requestGameFullscreen();
    }
  };

  const handleCanvasTouchMove = (e: React.TouchEvent<HTMLCanvasElement>) => {
    if (gameState !== 'knockout' || !koPointerActiveRef.current) return;
    const t = e.touches[0];
    if (!t || !engineRef.current) return;
    const dx = t.clientX - koLastPointerXRef.current;
    const dy = t.clientY - koLastPointerYRef.current;
    koLastPointerXRef.current = t.clientX;
    koLastPointerYRef.current = t.clientY;
    engineRef.current.knockout.handleLookDrag(dx, dy);
  };

  const handleCanvasMouseUp = () => {
    koPointerActiveRef.current = false;
  };

  const showMobileControls =
    isMobile &&
    (gameState === 'match' || gameState === 'lobby') &&
    !activeShop &&
    !banModalOpen &&
    !logsModalOpen &&
    !reportModalOpen &&
    !mailboxOpen &&
    !rankingOpen;

  const mailboxAnalyzingCount = mailboxItems.filter(
    (item) => item.status === 'analyzing' || item.status === 'monitoring'
  ).length;

  const getSavedPlayerName = () => {
    try {
      return localStorage.getItem('bw_player_name') || 'Jogador';
    } catch {
      return 'Jogador';
    }
  };

  const handleRefreshRanking = () => {
    engineRef.current?.network.requestRanking(getSavedPlayerName());
  };

  const handleOpenRanking = (tab: 'ranks' | 'leaderboard' = 'ranks') => {
    document.exitPointerLock?.();
    engineRef.current?.interaction.stopBreak();
    engineRef.current?.interaction.stopPlace();
    engineRef.current?.player.clearInputs();
    engineRef.current?.network.requestRanking(getSavedPlayerName());
    setRankingTab(tab);
    setRankingOpen(true);
  };

  const handleOpenMailbox = () => {
    document.exitPointerLock?.();
    engineRef.current?.interaction.stopBreak();
    engineRef.current?.interaction.stopPlace();
    engineRef.current?.player.clearInputs();
    engineRef.current?.network.requestMailbox();
    engineRef.current?.network.markMailboxRead();
    setMailboxOpen(true);
  };

  return (
    <div className="fixed inset-0 w-full h-full overflow-hidden bg-neutral-950 font-sans select-none">
      <canvas
        ref={canvasRef}
        id="game-canvas"
        tabIndex={gameState === 'openworld' ? -1 : undefined}
        onMouseDown={handleCanvasMouseDown}
        onMouseMove={handleCanvasMouseMove}
        onMouseUp={handleCanvasMouseUp}
        onMouseLeave={handleCanvasMouseUp}
        onTouchStart={handleCanvasTouchStart}
        onTouchMove={handleCanvasTouchMove}
        onTouchEnd={handleCanvasMouseUp}
        onContextMenu={(e) => e.preventDefault()}
        className={`w-full h-full block transition-opacity duration-200 ${
          gameState === 'knockout' ? 'cursor-pointer touch-none' : 'cursor-crosshair'
        } ${
          gameState === 'menu' ? 'opacity-0 pointer-events-none' : 'opacity-100'
        }`}
      />

      {gameState === 'menu' && initialWorld && !owModalOpen && (
        <div className="fixed inset-0 grid place-items-center bg-slate-950 text-white">Preparando o terreno…</div>
      )}
      {gameState === 'menu' && !initialWorld && (
        <MainMenu
          engine={engineRef.current}
          onEnter={() => {
            if (isMobile) requestGameFullscreen();
            engineRef.current?.enterLobby();
          }}
          onPlay1v1={(playerName) => {
            if (isMobile) requestGameFullscreen();
            engineRef.current?.network.joinQueue(playerName);
          }}
          onPlayBot={() => {
            if (isMobile) requestGameFullscreen();
            engineRef.current?.startMatch(`practice_${Date.now()}`, 'red', 'Alex (Bot)');
          }}
          onPlayKnockout={(playerName) => {
            if (isMobile) requestGameFullscreen();
            document.exitPointerLock?.();
            engineRef.current?.startKnockout(playerName);
          }}
          onOpenWorld={() => setOwModalOpen(true)}
          mailboxUnreadCount={mailboxUnreadCount}
          mailboxAnalyzingCount={mailboxAnalyzingCount}
          onOpenMailbox={handleOpenMailbox}
          rankProfile={rankProfile}
          selfRankPosition={leaderboardSelfPosition}
          onOpenRanking={handleOpenRanking}
        />
      )}

      {(gameState === 'match' || gameState === 'lobby') && (
        <GameHud
          health={health}
          resources={resources}
          hotbar={hotbar}
          selectedSlot={selectedSlot}
          matchInfo={matchInfo}
          state={gameState}
          freeCamEnabled={freeCamEnabled}
          hurtActive={hurtActive}
          shieldActive={shieldActive}
          isRespawning={isRespawning}
          onExitFreeCam={() => {
            engineRef.current?.player.setFreeCam(false);
            engineRef.current?.onSyncUI?.();
          }}
          onSelectSlot={(slot) => {
            if (engineRef.current) engineRef.current.selectedSlot = slot;
            setSelectedSlot(slot);
          }}
          onOpenReport={() => {
            engineRef.current?.interaction.stopBreak();
            engineRef.current?.interaction.stopPlace();
            engineRef.current?.player.clearInputs();
            setReportFeedback(null);
            setReportModalOpen(true);
          }}
          mailboxUnreadCount={mailboxUnreadCount}
          mailboxAnalyzingCount={mailboxAnalyzingCount}
          onOpenMailbox={handleOpenMailbox}
          isMobile={isMobile}
        />
      )}

      {gameState === 'knockout' && knockoutState && (
        <KnockoutHud
          state={knockoutState}
          isMobile={isMobile}
          onPowerChange={(p) => engineRef.current?.knockout.setPower(p)}
          onLockAim={() => engineRef.current?.knockout.lockAim()}
          onTogglePerspective={() => engineRef.current?.knockout.toggleViewPerspective()}
          onSetCameraMode={(m) => engineRef.current?.knockout.setCameraMode(m)}
          onCycleFollow={(dir) => engineRef.current?.knockout.cycleFollowTarget(dir)}
          onSetArena={(arenaId) => engineRef.current?.knockout.setArena(arenaId)}
          onMobileMove={(x, y) => engineRef.current?.knockout.setMobileMoveVector(x, y)}
          onMobileJumpHeld={(held) => engineRef.current?.knockout.setTerraceJumpHeld(held)}
          onMobileSneak={(s) => engineRef.current?.knockout.setMobileSneak(s)}
          getTerracePos={() =>
            engineRef.current?.knockout.getTerracePosition() ?? { x: 0, y: 6.4, z: 27.6, yaw: Math.PI }
          }
          onSetLocalArenaRoam={(enabled) =>
            engineRef.current?.knockout.setLocalArenaRoam(enabled)
          }
          onSetLocalFlyEnabled={(enabled) =>
            engineRef.current?.knockout.setLocalFlyEnabled(enabled)
          }
          onSetLocalAntiKbEnabled={(enabled) =>
            engineRef.current?.knockout.setLocalAntiKbEnabled(enabled)
          }
          onSendCurrentTerracePos={() =>
            engineRef.current?.knockout.sendCurrentTerracePosToServer()
          }
          onResetToTerrace={() =>
            engineRef.current?.knockout.resetToTerrace()
          }
          onSendRawAcTest={(type, payload) =>
            engineRef.current?.knockout.sendRawAcTest(type, payload)
          }
          onClearAcHistory={() => engineRef.current?.knockout.clearAcHistory()}
          onRematch={() => engineRef.current?.knockout.requestRematch()}
          onLeave={() => {
            engineRef.current?.knockout.stop(true);
            engineRef.current?.startMenu();
            engineRef.current?.onSyncUI?.();
          }}
        />
      )}

      {showMobileControls && (
        <MobileControls
          gameState={gameState}
          isSpectating={isRespawning}
          sneaking={mobileSneaking}
          onSneakToggle={() => {
            setMobileSneaking((prev) => {
              const next = !prev;
              engineRef.current?.player.setSneak(next);
              return next;
            });
          }}
          onMove={(x, y) => engineRef.current?.player.setMoveInput(x, y)}
          onLook={(dx, dy) => engineRef.current?.player.applyTouchLook(dx, dy)}
          onJump={(jumping) => engineRef.current?.player.setJump(jumping)}
          onAttack={() => {
            if (engineRef.current?.aimbot.aimbotEnabled) {
              engineRef.current.aimbot.onAttackPulse(engineRef.current, true);
            }
            engineRef.current?.interaction.handleAttackOrBreak();
          }}
          onAttackStart={() => {
            if (engineRef.current?.aimbot.aimbotEnabled) {
              engineRef.current.aimbot.setAttackHeld(true);
              engineRef.current.aimbot.onAttackPulse(engineRef.current, true);
            }
            engineRef.current?.interaction.startBreak();
          }}
          onAttackEnd={() => {
            engineRef.current?.aimbot.setAttackHeld(false);
            engineRef.current?.interaction.stopBreak();
          }}
          onPlaceStart={() => engineRef.current?.interaction.startPlace()}
          onPlaceEnd={() => engineRef.current?.interaction.stopPlace()}
          onInteract={() => engineRef.current?.interaction.handleAttackOrBreak()}
        />
      )}

      <GameModalsAndOverlays
        engine={engineRef.current}
        gameState={gameState}
        activeShop={activeShop}
        setActiveShop={setActiveShop}
        resources={resources}
        hotbar={hotbar}
        matchInfo={matchInfo}
        inQueue={inQueue}
        queueStatus={queueStatus}
        isRespawning={isRespawning}
        respawnRemainingMs={respawnRemainingMs}
        replayState={replayState}
        replayWatchedOnce={replayWatchedOnce}
        replayLoading={replayLoading}
        setReplayLoading={setReplayLoading}
        replayError={replayError}
        setReplayError={setReplayError}
        hasReportedMatch={hasReportedMatch}
        banModalOpen={banModalOpen}
        setBanModalOpen={setBanModalOpen}
        banReason={banReason}
        setBanReason={setBanReason}
        banVL={banVL}
        setBanVL={setBanVL}
        logsModalOpen={logsModalOpen}
        setLogsModalOpen={setLogsModalOpen}
        rejectionCount={rejectionCount}
        reportModalOpen={reportModalOpen}
        setReportModalOpen={setReportModalOpen}
        reportFeedback={reportFeedback}
        setReportFeedback={setReportFeedback}
        mailboxOpen={mailboxOpen}
        setMailboxOpen={setMailboxOpen}
        mailboxItems={mailboxItems}
        rankingOpen={rankingOpen}
        setRankingOpen={setRankingOpen}
        rankingTab={rankingTab}
        rankProfile={rankProfile}
        leaderboardEntries={leaderboardEntries}
        leaderboardTotalPlayers={leaderboardTotalPlayers}
        leaderboardSelfPosition={leaderboardSelfPosition}
        lastMatchResult={lastMatchResult}
        fallbackStats={gameState === 'ended' ? engineRef.current?.match.getFinalStatsSnapshot() ?? null : null}
        onOpenRanking={handleOpenRanking}
        onRefreshRanking={handleRefreshRanking}
      />

      {owModalOpen && (
        <OpenWorldModal
          standalone={!!initialWorld}
          isOpen={owModalOpen}
          onClose={() => setOwModalOpen(false)}
          onCreateWorld={(opts) => {
            setOwPreferences(readOWPreferences());
            if (isMobile) requestGameFullscreen();
            setOwModalOpen(false);
            setOwInventoryOpen(false);
            setOwPauseOpen(false);
            engineRef.current?.startOpenWorld(opts);
          }}
          onLoadWorld={(saved) => {
            setOwPreferences(readOWPreferences());
            if (isMobile) requestGameFullscreen();
            setOwModalOpen(false);
            setOwInventoryOpen(false);
            setOwPauseOpen(false);
            engineRef.current?.startOpenWorld({ saved });
          }}
        />
      )}

      {gameState === 'openworld' && openWorldState?.active && (
        <OpenWorldOverlay
          snapshot={openWorldState}
          debugOpen={owDebugOpen}
          inventoryOpen={owInventoryOpen}
          pauseOpen={owPauseOpen}
          isMobile={isMobile}
          onSelectSlot={(slot) => engineRef.current?.openWorld.selectInventorySlot(slot)}
          onCloseInventory={() => setOwInventoryOpen(false)}
          onToggleInventory={() => {
            if (owPauseOpen) return;
            if (!owInventoryOpen) { document.exitPointerLock?.(); engineRef.current?.openWorld.clearInputs(); }
            setOwInventoryOpen(!owInventoryOpen);
          }}
          onPickItem={(item) => {
            const ow = engineRef.current?.openWorld;
            if (ow?.config?.mode === 'creative') {
              ow.setHotbarSlot(ow.selectedSlot, item);
            }
            setOwInventoryOpen(false);
          }}
          onMoveItem={(from, to, split) => engineRef.current?.openWorld.moveItem(from, to, split)}
          onEnchant={() => engineRef.current?.openWorld.enchant()}
          onRepair={() => engineRef.current?.openWorld.repair()}
          onCraft={(recipeId) => {
            const recipe = OW_CRAFT_RECIPES.find((r) => r.id === recipeId);
            if (recipe) engineRef.current?.openWorld.craft(recipe);
          }}
          onTogglePause={(open) => {
            if (open && owInventoryOpen) return;
            if (open) { document.exitPointerLock?.(); engineRef.current?.openWorld.clearInputs(); }
            setOwPauseOpen(open);
          }}
          mouseSensitivity={owPreferences.mouseSensitivity}
          effectVolume={owPreferences.effectVolume}
          cloudQuality={owPreferences.cloudQuality}
          onSetMouseSensitivity={(mouseSensitivity) => setOwPreferences((p) => ({ ...p, mouseSensitivity }))}
          onSetEffectVolume={(effectVolume) => setOwPreferences((p) => ({ ...p, effectVolume }))}
          onSetCloudQuality={(cloudQuality) => setOwPreferences((p) => ({ ...p, cloudQuality }))}
          onSetMode={(mode) => engineRef.current?.openWorld.setMode(mode)}
          onSetTime={(preset) => engineRef.current?.openWorld.setTimePreset(preset)}
          onSetRenderDistance={(rd) => engineRef.current?.openWorld.setRenderDistance(rd)}
          onSave={() => { void engineRef.current?.openWorld.saveWorld(true); }}
          onTravel={region => {
            engineRef.current?.openWorld.travel(region);
            setOwPauseOpen(false);
          }}
          onRespawn={() => engineRef.current?.openWorld.respawn()}
          onTeleportSpawn={() => engineRef.current?.openWorld.teleportToSpawn()}
          onExitToMenu={() => {
            setOwPauseOpen(false);
            setOwInventoryOpen(false);
            const engine = engineRef.current;
            const finish = () => {
              if (!engine) return;
              engine.startMenu();
              if (initialWorld) setOwModalOpen(true);
              // The menu render loop exits before its periodic UI sync.
              engine.onSyncUI?.();
            };
            if (engine?.openWorld) void engine.openWorld.saveWorld(false).finally(finish);
            else finish();
          }}
          onMobileMove={(x, y) => {
            if (engineRef.current) {
              engineRef.current.openWorld.mobileMove.x = x;
              engineRef.current.openWorld.mobileMove.y = y;
            }
          }}
          onMobileLook={(dx, dy) => engineRef.current?.openWorld.handleMouseMove(dx, dy)}
          onMobileJump={(active) => {
            if (engineRef.current) engineRef.current.openWorld.keys.jump = active;
          }}
          onMobileSneak={(active) => {
            if (engineRef.current) engineRef.current.openWorld.mobileSneak = active;
          }}
          onMobileBreakStart={() => engineRef.current?.openWorld.startBreak()}
          onMobileBreakEnd={() => engineRef.current?.openWorld.stopBreak()}
          onMobilePlaceStart={() => engineRef.current?.openWorld.startPlace()}
          onMobilePlaceEnd={() => engineRef.current?.openWorld.stopPlace()}
        />
      )}
    </div>
  );
}
