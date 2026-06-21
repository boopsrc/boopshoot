import * as THREE from 'three';
import type { WeaponModel } from './WeaponModel';

/** Common surface shared by the procedural humanoid and the GLB soldier model. */
export interface CharacterAvatar {
  group: THREE.Group;
  weapon: WeaponModel;
  setRotationY(yaw: number): void;
  updateAnimation(dt: number, isMoving: boolean, fwd?: number, strafe?: number): void;
  updateIdle(dt: number): void;
  getMuzzleWorldPosition(target: THREE.Vector3): THREE.Vector3;
  getHitCenter(target: THREE.Vector3): THREE.Vector3;
  getHitRadius(): number;
}
