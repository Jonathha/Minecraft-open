import { Vector3D } from './types';
import { didSweepCrossSolidWall, doesPlayerOverlapSolid } from './serverWorldBlocks';
import { checkServerFootprint } from './groundCheck';

import { PredictionConstants } from './predictionConstants';

export interface ViolationFlags {
  isAscendingInAir: boolean;
  isClipping: boolean;
  isFloating: boolean;
  isPlatformUnreachable: boolean;
  isIllegalStep: boolean;
}

export function checkViolations(
  newPos: Vector3D,
  lastPos: Vector3D,
  lastLegitGroundedY: number,
  serverGrounded: boolean,
  jumpInput: boolean,
  isUnderKnockback: boolean,
  dt: number,
  roomBlocks?: any[],
  isSneaking = false,
  predictedVelY = 0,
  recentPlacedBlocks?: Array<{ x: number; y: number; z: number; timestamp: number }>,
  now = Date.now()
): ViolationFlags {
  const dy = newPos.y - lastPos.y;
  
  // A velocidade vertical máxima com margem de segurança para desníveis e saltos
  const maxPossibleAscent = (PredictionConstants.MAX_UPWARDS_VELOCITY * dt) + 0.6;
  const isAscendingInAir = !serverGrounded && dy > maxPossibleAscent;
  
  // Degraus legítimos (passo máximo é 1.0 bloco sem pular)
  const isIllegalStep = serverGrounded && !jumpInput && dy > 1.35;

  // Clipping checks: detecta penetração real e travessia varrida (sweep) em paredes finas mesmo em 1 tick
  const isClipping =
    doesPlayerOverlapSolid(newPos, roomBlocks, { recentPlacedBlocks, now }) ||
    didSweepCrossSolidWall(lastPos, newPos, roomBlocks, recentPlacedBlocks, now);
    
  const isNewGrounded = checkServerFootprint(newPos.x, newPos.y, newPos.z, roomBlocks, isSneaking);
  const heightDiffFromGround = newPos.y - lastLegitGroundedY;

  // Durante a subida e ápice de um pulo legítimo previsto pelo servidor (até ~1.85m), subir/estabilizar no topo não é fly
  const withinPredictedJumpArc = predictedVelY > -1.35 && heightDiffFromGround <= 1.85;
  // Flutuando/Voando: jogador no ar mantendo altura ou subindo quando a gravidade do servidor já exige queda
  const isFloating =
    !serverGrounded &&
    !isNewGrounded &&
    !isUnderKnockback &&
    !withinPredictedJumpArc &&
    (newPos.y >= lastPos.y - 0.03 || dy > 0.05);
  
  // Considera inalcançável se o jogador estiver voando mais de 4.0 blocos acima de qualquer chão sólido
  const isPlatformUnreachable = !isUnderKnockback && heightDiffFromGround > 4.0;

  return { isAscendingInAir, isClipping, isFloating, isPlatformUnreachable, isIllegalStep };
}
