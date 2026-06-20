import * as THREE from 'three';
import type { PlayerEntity } from './Player';

interface Projectile {
  mesh: THREE.Mesh;
  light: THREE.PointLight;
  velocity: THREE.Vector3;
  life: number;
  ownerId: string;
  active: boolean;
}

export class WeaponSystem {
  scene: THREE.Scene;
  projectiles: Projectile[] = [];
  poolSize = 30;
  speed = 80;
  lifetime = 2;
  cooldown = 0.25;
  lastShot = 0;
  onHit: ((ownerId: string, targetId: string) => void) | null = null;
  onShoot: ((ox: number, oy: number, oz: number, dx: number, dy: number, dz: number) => void) | null = null;

  constructor(scene: THREE.Scene) {
    this.scene = scene;
    for (let i = 0; i < this.poolSize; i++) {
      const geo = new THREE.SphereGeometry(0.12, 8, 8);
      const mat = new THREE.MeshBasicMaterial({ color: 0x00ffff, transparent: true, opacity: 0.9 });
      const mesh = new THREE.Mesh(geo, mat);
      mesh.visible = false;
      const light = new THREE.PointLight(0x00ffff, 2, 4);
      light.visible = false;
      this.scene.add(mesh);
      this.scene.add(light);
      this.projectiles.push({ mesh, light, velocity: new THREE.Vector3(), life: 0, ownerId: '', active: false });
    }
  }

  tryShoot(player: PlayerEntity, direction: THREE.Vector3, now: number): boolean {
    if (!player.alive || now - this.lastShot < this.cooldown) return false;
    this.lastShot = now;

    const origin = player.getMuzzlePosition();
    const dir = direction.clone().normalize();

    const proj = this.projectiles.find(p => !p.active);
    if (!proj) return false;

    proj.active = true;
    proj.ownerId = player.id;
    proj.life = this.lifetime;
    proj.velocity.copy(dir).multiplyScalar(this.speed);
    proj.mesh.position.copy(origin);
    proj.mesh.visible = true;
    proj.light.position.copy(origin);
    proj.light.visible = true;

    this.onShoot?.(origin.x, origin.y, origin.z, dir.x, dir.y, dir.z);
    return true;
  }

  spawnRemoteShot(ox: number, oy: number, oz: number, dx: number, dy: number, dz: number, ownerId: string) {
    const proj = this.projectiles.find(p => !p.active);
    if (!proj) return;
    proj.active = true;
    proj.ownerId = ownerId;
    proj.life = this.lifetime;
    proj.velocity.set(dx, dy, dz).normalize().multiplyScalar(this.speed);
    proj.mesh.position.set(ox, oy, oz);
    proj.mesh.visible = true;
    proj.light.position.set(ox, oy, oz);
    proj.light.visible = true;
  }

  update(dt: number, players: Map<string, PlayerEntity>) {
    for (const proj of this.projectiles) {
      if (!proj.active) continue;
      proj.mesh.position.add(proj.velocity.clone().multiplyScalar(dt));
      proj.light.position.copy(proj.mesh.position);
      proj.life -= dt;
      if (proj.life <= 0) {
        proj.active = false;
        proj.mesh.visible = false;
        proj.light.visible = false;
        continue;
      }

      for (const [id, player] of players) {
        if (id === proj.ownerId || !player.alive) continue;
        const hitCenter = player.getHitCenter();
        const dist = proj.mesh.position.distanceTo(hitCenter);
        if (dist < player.getHitRadius() + 0.12) {
          player.takeDamage(25);
          this.onHit?.(proj.ownerId, id);
          proj.active = false;
          proj.mesh.visible = false;
          proj.light.visible = false;
          break;
        }
      }
    }
  }
}
