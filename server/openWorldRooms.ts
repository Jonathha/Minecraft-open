import { WebSocket } from 'ws';
import { randomUUID } from 'node:crypto';
import { OW_BLOCK_META, OWBlock } from '../src/game/openworld/blocks';

type Edit = [number,number,number,number,number];
interface Room {
  peers: Set<WebSocket>;
  blocks: Map<string,Edit>;
}
const rooms = new Map<string,Room>();

export function joinBuildRoom(socket: WebSocket, code: string) {
  socket.on('error', () => socket.terminate());
  if (!/^[A-Z0-9]{6,16}$/.test(code)) return socket.close(1008);
  if (!rooms.has(code)) rooms.set(code,{ peers: new Set(), blocks: new Map() });
  const room = rooms.get(code)!;
  if (room.peers.size >= 8) return socket.close(1008,'full');
  const id = randomUUID();
  room.peers.add(socket);
  const broadcast = (data: object, includeSelf = false) => {
    const json = JSON.stringify(data);
    for (const peer of room.peers) {
      if (!includeSelf && socket === peer) continue;
      if (peer.bufferedAmount > 2e6) peer.terminate();
      else if (peer.readyState === WebSocket.OPEN) peer.send(json);
    }
  };
  const edits = Array.from(room.blocks.values());
  for (let i=0; i<edits.length; i+=256) socket.send(JSON.stringify({ edits: edits.slice(i,i+256) }));
  socket.send(JSON.stringify({ ready: true }));
  let windowStart = Date.now(), packets = 0;
  socket.on('message', raw => {
    if (Date.now()-windowStart >= 1000) { windowStart = Date.now(); packets = 0; }
    if (++packets > 80) return socket.close(1008);
    try {
      const data = JSON.parse(raw.toString());
      if (Array.isArray(data?.pos) && data.pos.length === 4 && data.pos.every((v: number) => Number.isFinite(v) && Math.abs(v)<1e8)) {
        broadcast({ id, pos: data.pos });
      } else if (Array.isArray(data?.edits) && data.edits.length <= 256) {
        const changes: Edit[] = [];
        for (const edit of data.edits) {
          if (!Array.isArray(edit) || edit.length !== 5 || !edit.every(Number.isSafeInteger)) continue;
          const [x,y,z,b,l] = edit;
          if (Math.abs(x)>1e8 || Math.abs(z)>1e8 || y<1 || y>=64 || !OW_BLOCK_META[b as OWBlock] || l<0 || l>8) continue;
          const key = [x,y,z].join(',');
          if (room.blocks.size >= 30000 && !room.blocks.has(key)) return socket.close(1008,'limit');
          const record: Edit = [x,y,z,b,l];
          changes.push(record);
          room.blocks.set(key,record);
        }
        if (changes.length) broadcast({ edits: changes },true);
      }
    } catch { socket.close(1007); }
  });
  socket.on('close', () => {
    room.peers.delete(socket);
    broadcast({ leave: id });
    if (!room.peers.size) rooms.delete(code);
  });
}
