import * as THREE from 'three';
import { HumanoidCharacter } from './HumanoidCharacter';
import { SoldierCharacter } from './SoldierCharacter';
import type { CharacterAvatar } from './CharacterAvatar';

const GRAVITY = 30;
const JUMP_SPEED = 10;

export class PlayerEntity {
  id: string;
  displayName: string;
  group: THREE.Group;
  humanoid: CharacterAvatar;
  hp: number;
  maxHp = 100;
  isLocal: boolean;
  isBot: boolean;
  rotY = 0;
  velocity = new THREE.Vector3();
  speed = 12;
  alive = true;
  respawnTimer = 0;
  isMoving = false;

  private muzzleTemp = new THREE.Vector3();
  private hitTemp = new THREE.Vector3();

  constructor(id: string, displayName: string, color: string, isLocal = false, isBot = false) {
    this.id = id;
    this.displayName = displayName;
    this.isLocal = isLocal;
    this.isBot = isBot;
    this.hp = 100;

    this.group = new THREE.Group();
    this.humanoid = isLocal ? new SoldierCharacter(color) : new HumanoidCharacter(color);
    this.group.add(this.humanoid.group);
  }

  get position(): THREE.Vector3 {
    return this.group.position;
  }

  getMuzzlePosition(): THREE.Vector3 {
    return this.humanoid.getMuzzleWorldPosition(this.muzzleTemp);
  }

  getHitCenter(): THREE.Vector3 {
    return this.humanoid.getHitCenter(this.hitTemp);
  }

  getHitRadius(): number {
    return this.humanoid.getHitRadius();
  }

  takeDamage(amount: number): boolean {
    if (!this.alive) return false;
    this.hp -= amount;
    if (this.hp <= 0) {
      this.hp = 0;
      this.alive = false;
      this.group.visible = false;
      return true;
    }
    return false;
  }

  respawn(pos: THREE.Vector3) {
    this.hp = this.maxHp;
    this.alive = true;
    this.group.visible = true;
    this.group.position.copy(pos);
    this.velocity.set(0, 0, 0);
  }

  update(dt: number, keys: Record<string, boolean>, colliders: THREE.Box3[]) {
    if (!this.alive) return;

    const forward = new THREE.Vector3(Math.sin(this.rotY), 0, Math.cos(this.rotY));
    const right = new THREE.Vector3(-Math.cos(this.rotY), 0, Math.sin(this.rotY));
    const move = new THREE.Vector3();

    if (keys['KeyW']) move.add(forward);
    if (keys['KeyS']) move.sub(forward);
    if (keys['KeyA']) move.sub(right);
    if (keys['KeyD']) move.add(right);

    this.isMoving = move.lengthSq() > 0;

    let fwdAmt = 0;
    let strafeAmt = 0;
    if (this.isMoving) {
      const dir = move.clone().normalize();
      fwdAmt = dir.dot(forward);
      strafeAmt = dir.dot(right);
      move.normalize().multiplyScalar(this.speed * dt);
    }

    // Horizontal movement with per-axis collision so we slide along walls.
    const pos = this.group.position;
    const collidesAt = (x: number, z: number): boolean => {
      const box = new THREE.Box3().setFromCenterAndSize(
        new THREE.Vector3(x, pos.y + 0.9, z),
        new THREE.Vector3(0.6, 1.8, 0.6)
      );
      return colliders.some(c => box.intersectsBox(c));
    };

    if (move.x !== 0 && !collidesAt(pos.x + move.x, pos.z)) {
      pos.x += move.x;
    }
    if (move.z !== 0 && !collidesAt(pos.x, pos.z + move.z)) {
      pos.z += move.z;
    }

    // Vertical movement: jump + gravity, ground at y = 0.
    const grounded = pos.y <= 0.0001;
    if (grounded && keys['Space']) {
      this.velocity.y = JUMP_SPEED;
    }
    this.velocity.y -= GRAVITY * dt;
    let ny = pos.y + this.velocity.y * dt;
    if (ny <= 0) {
      ny = 0;
      this.velocity.y = 0;
    }
    pos.y = ny;

    this.humanoid.setRotationY(this.rotY);
    this.humanoid.updateAnimation(dt, this.isMoving, fwdAmt, strafeAmt);
  }
}
