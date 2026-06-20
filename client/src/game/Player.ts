import * as THREE from 'three';
import { HumanoidCharacter } from './HumanoidCharacter';

export class PlayerEntity {
  id: string;
  displayName: string;
  group: THREE.Group;
  humanoid: HumanoidCharacter;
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
    this.humanoid = new HumanoidCharacter(color);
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
    const right = new THREE.Vector3(Math.cos(this.rotY), 0, -Math.sin(this.rotY));
    const move = new THREE.Vector3();

    if (keys['KeyW']) move.add(forward);
    if (keys['KeyS']) move.sub(forward);
    if (keys['KeyA']) move.sub(right);
    if (keys['KeyD']) move.add(right);

    this.isMoving = move.lengthSq() > 0;

    if (this.isMoving) {
      move.normalize().multiplyScalar(this.speed * dt);
    }

    const newPos = this.group.position.clone().add(move);
    const playerBox = new THREE.Box3().setFromCenterAndSize(
      newPos.clone().add(new THREE.Vector3(0, 0.9, 0)),
      new THREE.Vector3(0.6, 1.8, 0.6)
    );

    let blocked = false;
    for (const col of colliders) {
      if (playerBox.intersectsBox(col)) {
        blocked = true;
        break;
      }
    }

    if (!blocked) {
      this.group.position.copy(newPos);
    }

    this.group.position.y = 0;
    this.humanoid.setRotationY(this.rotY);
    this.humanoid.updateAnimation(dt, this.isMoving);
  }
}
