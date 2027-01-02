import type { ClientSocket } from '../matchmaking';
import {
  handleKnockoutAimPacket,
  handleKnockoutDisconnect,
  handleKnockoutJoin,
  handleKnockoutLeave,
  handleKnockoutRematch,
  handleKnockoutSetArena,
  handleKnockoutTerraceMove,
} from './knockoutRoomManager';

export function isKnockoutMessageType(type: unknown): boolean {
  return typeof type === 'string' && type.startsWith('knockout:');
}

export function handleKnockoutWsMessage(ws: ClientSocket, msg: Record<string, unknown>): boolean {
  const type = msg.type;
  if (type === 'knockout:join') {
    handleKnockoutJoin(ws, msg);
    return true;
  }
  if (type === 'knockout:leave') {
    handleKnockoutLeave(ws, true);
    return true;
  }
  if (type === 'knockout:aim_update') {
    handleKnockoutAimPacket(ws, msg, false);
    return true;
  }
  if (type === 'knockout:lock_aim') {
    handleKnockoutAimPacket(ws, msg, true);
    return true;
  }
  if (type === 'knockout:terrace_move') {
    handleKnockoutTerraceMove(ws, msg);
    return true;
  }
  if (type === 'knockout:set_arena') {
    handleKnockoutSetArena(ws, msg);
    return true;
  }
  if (type === 'knockout:rematch') {
    handleKnockoutRematch(ws);
    return true;
  }
  return false;
}

export { handleKnockoutDisconnect };
