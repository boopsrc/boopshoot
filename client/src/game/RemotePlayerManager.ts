import * as THREE from 'three';
import { PlayerEntity } from './Player';

interface Snapshot {
  x: number;
  y: number;
  z: number;
  rotY: number;
  ts: number;
}

export class RemotePlayerManager {
  scene: THREE.Scene;
  remotes: Map<string, { player: PlayerEntity; buffer: Snapshot[] }> = new Map();

  constructor(scene: THREE.Scene) {
    this.scene = scene;
  }

  addRemote(id: string, displayName: string, color: string) {
    if (this.remotes.has(id)) return;
    const player = new PlayerEntity(id, displayName, color);
    this.scene.add(player.group);
    this.remotes.set(id, { player, buffer: [] });
  }

  removeRemote(id: string) {
    const r = this.remotes.get(id);
    if (r) {
      this.scene.remove(r.player.group);
      this.remotes.delete(id);
    }
  }

  updatePosition(userId: string, x: number, y: number, z: number, rotY: number, ts: number) {
    const r = this.remotes.get(userId);
    if (!r) return;
    r.buffer.push({ x, y, z, rotY, ts });
    if (r.buffer.length > 10) r.buffer.shift();
  }

  update(now: number) {
    for (const [, { player, buffer }] of this.remotes) {
      if (buffer.length === 0) continue;
      const snap = buffer[buffer.length - 1];
      const renderTime = now - 100;
      let a = buffer[0];
      let b = snap;
      for (let i = 1; i < buffer.length; i++) {
        if (buffer[i].ts >= renderTime) {
          b = buffer[i];
          a = buffer[i - 1];
          break;
        }
      }
      const t = b.ts === a.ts ? 1 : Math.min(1, (renderTime - a.ts) / (b.ts - a.ts));
      player.group.position.set(
        a.x + (b.x - a.x) * t,
        a.y + (b.y - a.y) * t,
        a.z + (b.z - a.z) * t
      );
      player.rotY = a.rotY + (b.rotY - a.rotY) * t;
      player.humanoid.setRotationY(player.rotY);
    }
  }

  getPlayers(): Map<string, PlayerEntity> {
    const map = new Map<string, PlayerEntity>();
    for (const [id, { player }] of this.remotes) map.set(id, player);
    return map;
  }

  clear() {
    for (const [id] of this.remotes) this.removeRemote(id);
  }
}
