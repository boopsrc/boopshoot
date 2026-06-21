import * as THREE from 'three';
import { PlayerEntity } from '../game/Player';
import type { WeaponSystem } from '../game/WeaponSystem';
import { randomSpawn } from '../game/Arena';

export class BotController {
  player: PlayerEntity;
  shootTimer = 0;
  wanderTimer = 0;
  wanderDir = new THREE.Vector3();
  target: PlayerEntity | null = null;

  constructor(id: string, name: string, color: string) {
    this.player = new PlayerEntity(id, name, color, false, true);
    this.player.speed = 8;
    this.pickWanderDir();
  }

  private pickWanderDir() {
    const angle = Math.random() * Math.PI * 2;
    this.wanderDir.set(Math.sin(angle), 0, Math.cos(angle));
    this.wanderTimer = 1 + Math.random() * 2;
  }

  update(dt: number, localPlayer: PlayerEntity, allPlayers: Map<string, PlayerEntity>, weapon: WeaponSystem, colliders: THREE.Box3[]) {
    if (!this.player.alive) return;

    const dist = this.player.position.distanceTo(localPlayer.position);
    this.target = dist < 25 && localPlayer.alive ? localPlayer : null;

    const keys: Record<string, boolean> = {};

    if (this.target) {
      const dir = this.target.position.clone().sub(this.player.position).normalize();
      this.player.rotY = Math.atan2(dir.x, dir.z);
      keys['KeyW'] = true;

      this.shootTimer -= dt;
      if (this.shootTimer <= 0 && dist < 20) {
        const shootDir = dir.clone();
        shootDir.y = 0.1;
        weapon.tryShoot(this.player, shootDir, performance.now() / 1000, allPlayers, colliders);
        this.shootTimer = 1.5;
      }
    } else {
      this.wanderTimer -= dt;
      if (this.wanderTimer <= 0) this.pickWanderDir();
      this.player.rotY = Math.atan2(this.wanderDir.x, this.wanderDir.z);
      keys['KeyW'] = true;
    }

    this.player.update(dt, keys, colliders);
  }

  respawn() {
    this.player.respawn(randomSpawn());
  }
}
