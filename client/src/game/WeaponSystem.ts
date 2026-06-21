import * as THREE from 'three';
import type { PlayerEntity } from './Player';

const MAX_RANGE = 200;
const DAMAGE = 25;
const TRACER_LIFE = 0.08;
const TRACER_POOL = 16;

interface Tracer {
  line: THREE.Line;
  life: number;
}

export class WeaponSystem {
  scene: THREE.Scene;
  cooldown = 0.25;
  lastShot = 0;
  onHit: ((ownerId: string, targetId: string) => void) | null = null;
  onShoot: ((ox: number, oy: number, oz: number, dx: number, dy: number, dz: number) => void) | null = null;

  private tracers: Tracer[] = [];
  private ray = new THREE.Ray();
  private sphere = new THREE.Sphere();
  private tmp = new THREE.Vector3();

  constructor(scene: THREE.Scene) {
    this.scene = scene;
    for (let i = 0; i < TRACER_POOL; i++) {
      const geo = new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(), new THREE.Vector3()]);
      const mat = new THREE.LineBasicMaterial({ color: 0x00ffff, transparent: true, opacity: 0 });
      const line = new THREE.Line(geo, mat);
      line.visible = false;
      line.frustumCulled = false;
      this.scene.add(line);
      this.tracers.push({ line, life: 0 });
    }
  }

  tryShoot(
    player: PlayerEntity,
    direction: THREE.Vector3,
    now: number,
    players: Map<string, PlayerEntity>,
    colliders: THREE.Box3[]
  ): boolean {
    if (!player.alive || now - this.lastShot < this.cooldown) return false;
    this.lastShot = now;

    const origin = player.getMuzzlePosition().clone();
    const dir = direction.clone().normalize();
    this.fireRay(origin, dir, player.id, players, colliders);
    this.onShoot?.(origin.x, origin.y, origin.z, dir.x, dir.y, dir.z);
    return true;
  }

  spawnRemoteShot(
    ox: number, oy: number, oz: number,
    dx: number, dy: number, dz: number,
    ownerId: string,
    players: Map<string, PlayerEntity>,
    colliders: THREE.Box3[]
  ) {
    const origin = new THREE.Vector3(ox, oy, oz);
    const dir = new THREE.Vector3(dx, dy, dz).normalize();
    this.fireRay(origin, dir, ownerId, players, colliders);
  }

  private fireRay(
    origin: THREE.Vector3,
    dir: THREE.Vector3,
    ownerId: string,
    players: Map<string, PlayerEntity>,
    colliders: THREE.Box3[]
  ) {
    this.ray.set(origin, dir);

    // Nearest wall along the ray bounds how far we can hit.
    let blockDist = MAX_RANGE;
    for (const box of colliders) {
      if (this.ray.intersectBox(box, this.tmp)) {
        const d = origin.distanceTo(this.tmp);
        if (d < blockDist) blockDist = d;
      }
    }

    // Nearest player hit before the wall.
    let hitId = '';
    let hitDist = blockDist;
    const hitPoint = origin.clone().addScaledVector(dir, blockDist);
    for (const [id, p] of players) {
      if (id === ownerId || !p.alive) continue;
      this.sphere.set(p.getHitCenter(), p.getHitRadius());
      if (this.ray.intersectSphere(this.sphere, this.tmp)) {
        const d = origin.distanceTo(this.tmp);
        if (d < hitDist) {
          hitDist = d;
          hitId = id;
          hitPoint.copy(this.tmp);
        }
      }
    }

    this.spawnTracer(origin, hitPoint);

    if (hitId) {
      const target = players.get(hitId);
      if (target) {
        target.takeDamage(DAMAGE);
        this.onHit?.(ownerId, hitId);
      }
    }
  }

  private spawnTracer(from: THREE.Vector3, to: THREE.Vector3) {
    let tracer = this.tracers.find(t => t.life <= 0);
    if (!tracer) tracer = this.tracers[0];

    const pos = tracer.line.geometry.attributes.position as THREE.BufferAttribute;
    pos.setXYZ(0, from.x, from.y, from.z);
    pos.setXYZ(1, to.x, to.y, to.z);
    pos.needsUpdate = true;
    tracer.line.visible = true;
    (tracer.line.material as THREE.LineBasicMaterial).opacity = 0.9;
    tracer.life = TRACER_LIFE;
  }

  update(dt: number) {
    for (const tracer of this.tracers) {
      if (tracer.life <= 0) continue;
      tracer.life -= dt;
      const mat = tracer.line.material as THREE.LineBasicMaterial;
      if (tracer.life <= 0) {
        tracer.line.visible = false;
        mat.opacity = 0;
      } else {
        mat.opacity = (tracer.life / TRACER_LIFE) * 0.9;
      }
    }
  }
}
