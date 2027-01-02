import { useEffect, RefObject } from 'react';
import { GameEngine } from '../game/gameEngine';

interface GameInputOptions {
  engineRef: RefObject<GameEngine | null>;
  canvasRef: RefObject<HTMLCanvasElement | null>;
  activeShop: 'item_shop' | 'upgrade_shop' | null;
  setActiveShop: (shop: 'item_shop' | 'upgrade_shop' | null) => void;
  setSelectedSlot: (slot: number) => void;
  modalOpen?: boolean;
  skipCanvasActionRef?: RefObject<boolean>;
}

export function useGameInput({
  engineRef,
  canvasRef,
  activeShop,
  setActiveShop,
  setSelectedSlot,
  modalOpen = false,
  skipCanvasActionRef,
}: GameInputOptions) {
  useEffect(() => {
    const engine = engineRef.current;
    if (!engine) return;

    const handleResize = () => engine.handleResize();
    window.addEventListener('resize', handleResize);

    const isEditableTarget = (target: EventTarget | null) => {
      if (!(target instanceof HTMLElement)) return false;
      const tag = target.tagName;
      return tag === 'INPUT' || tag === 'TEXTAREA' || target.isContentEditable;
    };

    const handleKeyDown = (e: KeyboardEvent) => {
      if (isEditableTarget(e.target)) return;
      if (engine.state === 'ended' || engine.state === 'menu' || engine.state === 'replay') {
        engine.player.clearInputs();
        return;
      }
      if (engine.state === 'openworld') {
        if (!modalOpen) {
          // A gameplay jump must not activate a previously focused HUD button.
          if (e.code === 'Space' || e.code.startsWith('Arrow')) e.preventDefault();
          engine.openWorld.handleKeyDown(e);
        }
        return;
      }
      if (engine.state === 'knockout') {
        if (!modalOpen) {
          if (e.code === 'Space' || e.code.startsWith('Arrow')) e.preventDefault();
          engine.knockout.handleKeyDown(e);
        }
        return;
      }
      const { code, key } = e;
      const k = key.toLowerCase();
      const p = engine.player;

      if (activeShop) {
        if (!e.repeat && (code === 'Escape' || k === 'escape' || code === 'KeyE' || k === 'e')) {
          e.preventDefault();
          setActiveShop(null);
        }
        return;
      }

      if (code === 'ShiftLeft' || code === 'ShiftRight' || k === 'shift' || e.shiftKey) {
        p.keys.sneak = true;
      }

      if (code === 'KeyW' || k === 'w' || code === 'ArrowUp') p.keys.forward = true;
      if (code === 'KeyS' || k === 's' || code === 'ArrowDown') p.keys.backward = true;
      if (code === 'KeyA' || k === 'a' || code === 'ArrowLeft') p.keys.left = true;
      if (code === 'KeyD' || k === 'd' || code === 'ArrowRight') p.keys.right = true;
      if (code === 'Space' || k === ' ') p.keys.jump = true;

      if (engine.match.isRespawning || modalOpen) return;

      if (code === 'KeyE' || k === 'e') {
        if (!e.repeat) {
          if (engine.testSimulator.autoSneakBridgeOnE) {
            engine.testSimulator.handleSmartEPlace(engine);
          } else {
            engine.interaction.handlePlaceBlock();
          }
        }
      } else if (code === 'KeyL' || k === 'l') {
        p.isHoldingLKey = true;
        if (engine.aimbot.aimbotEnabled) {
          engine.aimbot.setAttackHeld(true);
          engine.aimbot.triggerAimbot(engine, true);
        } else {
          engine.testSimulator.setLKeyState(true);
        }
      } else if (code === 'KeyV' || k === 'v') {
        if (!e.repeat) {
          p.toggleFreeCam();
          engine.onSyncUI?.();
        }
      } else if (code === 'KeyN' || k === 'n') {
        if (!e.repeat) {
          p.toggleNoclip();
          engine.onSyncUI?.();
        }
      } else if (['1', '2', '3', '4', '5', '6', '7', '8', '9'].includes(k)) {
        const idx = parseInt(k, 10) - 1;
        engine.selectedSlot = idx;
        setSelectedSlot(idx);
      } else if (k === '0') {
        engine.selectedSlot = 0;
        setSelectedSlot(0);
      }
    };

    const handleKeyUp = (e: KeyboardEvent) => {
      if (engine.state === 'openworld') {
        engine.openWorld.handleKeyUp(e);
        return;
      }
      if (engine.state === 'knockout') {
        engine.knockout.handleKeyUp(e);
        return;
      }
      const { code, key } = e;
      const k = key.toLowerCase();
      const p = engine.player;

      if (code === 'KeyW' || k === 'w' || code === 'ArrowUp') p.keys.forward = false;
      else if (code === 'KeyS' || k === 's' || code === 'ArrowDown') p.keys.backward = false;
      else if (code === 'KeyA' || k === 'a' || code === 'ArrowLeft') p.keys.left = false;
      else if (code === 'KeyD' || k === 'd' || code === 'ArrowRight') p.keys.right = false;
      else if (code === 'Space' || k === ' ') p.keys.jump = false;
      else if (code === 'ShiftLeft' || k === 'shift' || code === 'ShiftRight') {
        if (!e.shiftKey) {
          p.keys.sneak = false;
        }
      }
      else if (code === 'KeyL' || k === 'l') {
        engine.testSimulator.setLKeyState(false);
        engine.aimbot.setAttackHeld(false);
        p.isHoldingLKey = false;
      }
    };

    let isMouseDown = false;
    const handleWinMouseDown = (e: MouseEvent) => {
      if (engine.state === 'ended' || engine.state === 'menu' || engine.state === 'replay' || engine.match.isRespawning || modalOpen) return;
      if (engine.state === 'openworld') {
        const isTargetCanvas = e.target === canvasRef.current || document.pointerLockElement === canvasRef.current;
        if (isTargetCanvas) {
          if (skipCanvasActionRef?.current) {
            skipCanvasActionRef.current = false;
            return;
          }
          isMouseDown = true;
          if (e.button === 0) engine.openWorld.startBreak();
          if (e.button === 2) engine.openWorld.startPlace();
        }
        return;
      }
      if (engine.state === 'knockout') {
        return;
      }
      isMouseDown = true;
      if (e.shiftKey) engine.player.keys.sneak = true;
      const isTargetCanvas = e.target === canvasRef.current || document.pointerLockElement === canvasRef.current;
      if (!activeShop && isTargetCanvas) {
        if (skipCanvasActionRef?.current) {
          skipCanvasActionRef.current = false;
          return;
        }
        if (e.button === 0) {
          if (engine.aimbot.aimbotEnabled) {
            engine.aimbot.setAttackHeld(true);
            engine.aimbot.onAttackPulse(engine, true);
          }
          engine.interaction.startBreak();
        }
        if (e.button === 2) engine.interaction.startPlace();
      }
    };
    const handleWinMouseUp = (e: MouseEvent) => {
      isMouseDown = false;
      if (engine.state === 'openworld') {
        if (e.button === 0) engine.openWorld.stopBreak();
        if (e.button === 2) engine.openWorld.stopPlace();
        return;
      }
      if (e.button === 0) {
        engine.aimbot.setAttackHeld(false);
        engine.interaction.stopBreak();
      }
      if (e.button === 2) engine.interaction.stopPlace();
    };

    const handleMouseMove = (e: MouseEvent) => {
      if (engine.state === 'ended' || engine.state === 'menu' || engine.state === 'replay' || modalOpen) return;
      if (engine.state === 'openworld') {
        if (document.pointerLockElement === canvasRef.current || isMouseDown) {
          engine.openWorld.handleMouseMove(e.movementX, e.movementY);
        }
        return;
      }
      if (engine.state === 'knockout') {
        return;
      }
      if (e.shiftKey) engine.player.keys.sneak = true;
      if (document.pointerLockElement === canvasRef.current || isMouseDown) {
        engine.player.handleMouseMove(e.movementX, e.movementY);
      }
    };

    const handleWheel = (e: WheelEvent) => {
      if (activeShop || modalOpen || engine.state === 'ended' || engine.state === 'menu' || engine.state === 'replay' || engine.match.isRespawning) return;
      const delta = Math.sign(e.deltaY);
      if (delta !== 0) {
        if (engine.state === 'openworld') {
          engine.openWorld.selectedSlot = (engine.openWorld.selectedSlot + (delta > 0 ? 1 : -1) + 9) % 9;
          engine.onSyncUI?.();
          return;
        }
        if (engine.state === 'knockout') {
          engine.knockout.handleWheel(e.deltaY);
          return;
        }
        const next = (engine.selectedSlot + (delta > 0 ? 1 : -1) + 9) % 9;
        engine.selectedSlot = next;
        setSelectedSlot(next);
      }
    };

    const handleWindowBlur = () => {
      engine.openWorld.clearInputs();
      const p = engine.player;
      p.keys.forward = false;
      p.keys.backward = false;
      p.keys.left = false;
      p.keys.right = false;
      p.keys.jump = false;
      p.keys.sneak = false;
      engine.aimbot.setAttackHeld(false);
      engine.interaction.stopBreak();
      engine.interaction.stopPlace();
    };

    const handleContextMenu = (e: MouseEvent) => {
      e.preventDefault();
    };

    window.addEventListener('keydown', handleKeyDown);
    window.addEventListener('keyup', handleKeyUp);
    window.addEventListener('mousedown', handleWinMouseDown);
    window.addEventListener('mouseup', handleWinMouseUp);
    window.addEventListener('mousemove', handleMouseMove);
    window.addEventListener('wheel', handleWheel, { passive: true });
    window.addEventListener('blur', handleWindowBlur);
    window.addEventListener('contextmenu', handleContextMenu);

    return () => {
      window.removeEventListener('resize', handleResize);
      window.removeEventListener('keydown', handleKeyDown);
      window.removeEventListener('keyup', handleKeyUp);
      window.removeEventListener('mousedown', handleWinMouseDown);
      window.removeEventListener('mouseup', handleWinMouseUp);
      window.removeEventListener('mousemove', handleMouseMove);
      window.removeEventListener('wheel', handleWheel);
      window.removeEventListener('blur', handleWindowBlur);
      window.removeEventListener('contextmenu', handleContextMenu);
    };
  }, [engineRef, canvasRef, activeShop, setActiveShop, setSelectedSlot, modalOpen]);
}
