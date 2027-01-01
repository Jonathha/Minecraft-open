import * as THREE from 'three';
import type { OpenWorldChunks } from '../chunkEngine';

export class BuildRoom {
  private ws: WebSocket;
  private peers = new Map<string, THREE.Group>();
  private geometry = new THREE.BoxGeometry();
  private jacket = new THREE.MeshLambertMaterial({color:0x309c96});
  private mask = new THREE.MeshLambertMaterial({color:0xffbc54});
  private edits = new Map<string,number[]>();
  private timer = 0;
  private ready = false;
  public status = 'Conectando à sala…';
  constructor(private code: string, private world: OpenWorldChunks, group: THREE.Group) {
    const url = new URL('/ws', location.href);
    url.protocol = location.protocol === 'https:' ? 'wss:' : 'ws:';
    url.searchParams.set('ow',code);
    this.ws = new WebSocket(url);
    this.ws.onmessage = e => {
      const message = JSON.parse(e.data);
      if (message.edits) for (const edit of message.edits) world.remoteEdit(edit);
      if (message.ready) this.ready = true;
      if (message.leave) {
        this.peers.get(message.leave)?.removeFromParent();
        this.peers.delete(message.leave);
      }
      if (message.pos) {
        let avatar = this.peers.get(message.id);
        if (!avatar) {
          avatar = new THREE.Group();
          const part = (x:number,y:number,z:number,w:number,h:number,d:number,orange=false) => {
            const mesh = new THREE.Mesh(this.geometry,orange ? this.mask : this.jacket);
            mesh.position.set(x,y,z); mesh.scale.set(w,h,d); avatar!.add(mesh);
          };
          part(0,.93,0,.55,.7,.35);
          part(0,1.52,0,.5,.5,.5,true);
          part(0,1.54,-.26,.42,.12,.04);
          for (const side of [-1,1]) {
            part(.14*side,.3,0,.23,.6,.26);
            part(.37*side,.98,0,.18,.6,.24,true);
          }
          this.peers.set(message.id,avatar);
          group.add(avatar);
        }
        const [x,y,z,yaw] = message.pos;
        avatar.position.set(x,y,z);
        avatar.rotation.y = yaw;
      }
      if (this.ready) this.status = 'Sala ' + code + ' · ' + (this.peers.size+1) + '/8';
    };
    this.ws.onclose = event => {
      this.ready = false;
      this.status = event.reason === 'full' ? 'Sala cheia · cópia local' : 'Desconectado · cópia local';
      for (const peer of this.peers.values()) peer.removeFromParent();
      this.peers.clear();
      world.onEdit = undefined;
    };
    world.onEdit = edit => this.edits.set(edit.slice(0,3).join(','), edit);
  }
  update(dt: number, pos: THREE.Vector3, yaw: number) {
    if (!this.ready || this.ws.readyState !== WebSocket.OPEN || (this.timer -= dt)>0) return;
    this.timer = .1;
    this.ws.send(JSON.stringify({ pos: [pos.x,pos.y,pos.z,yaw] }));
    if (this.edits.size) {
      const edits = [];
      for (const [key, value] of this.edits) {
        edits.push(value);
        this.edits.delete(key);
        if (edits.length === 256) break;
      }
      this.ws.send(JSON.stringify({ edits }));
    }
  }
  dispose() {
    this.ws.onmessage = null;
    this.ws.close();
    this.world.onEdit = undefined;
    this.geometry.dispose(); this.jacket.dispose(); this.mask.dispose();
  }
}
