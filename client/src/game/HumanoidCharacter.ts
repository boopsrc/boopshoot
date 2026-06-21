import * as THREE from 'three';
import { WeaponModel } from './WeaponModel';
import type { CharacterAvatar } from './CharacterAvatar';

/** Procedural mesh faces -Z; game forward at yaw=0 is +Z */
const MODEL_YAW_OFFSET = Math.PI;

export class HumanoidCharacter implements CharacterAvatar {
  group: THREE.Group;
  weapon: WeaponModel;
  private leftArm: THREE.Mesh;
  private rightArm: THREE.Mesh;
  private leftLeg: THREE.Mesh;
  private rightLeg: THREE.Mesh;
  private animTime = 0;
  private idleTime = 0;
  private baseY = 0;
  private neonColor: THREE.Color;

  constructor(neonColorHex: string) {
    this.group = new THREE.Group();
    this.neonColor = new THREE.Color(neonColorHex);

    const bodyMat = new THREE.MeshStandardMaterial({
      color: 0x333344,
      roughness: 0.7,
      metalness: 0.2,
    });

    const torsoGeo = new THREE.BoxGeometry(0.5, 0.7, 0.3);
    const torso = new THREE.Mesh(torsoGeo, bodyMat);
    torso.position.y = 1.05;
    torso.castShadow = true;
    this.group.add(torso);

    const headGeo = new THREE.BoxGeometry(0.35, 0.35, 0.35);
    const head = new THREE.Mesh(headGeo, bodyMat);
    head.position.y = 1.55;
    head.castShadow = true;
    this.group.add(head);

    const armGeo = new THREE.BoxGeometry(0.15, 0.55, 0.15);
    this.leftArm = new THREE.Mesh(armGeo, bodyMat);
    this.leftArm.position.set(-0.35, 1.0, 0);
    this.leftArm.castShadow = true;
    this.group.add(this.leftArm);

    this.rightArm = new THREE.Mesh(armGeo, bodyMat);
    this.rightArm.position.set(0.35, 1.0, 0);
    this.rightArm.castShadow = true;
    this.group.add(this.rightArm);

    const legGeo = new THREE.BoxGeometry(0.2, 0.75, 0.2);
    this.leftLeg = new THREE.Mesh(legGeo, bodyMat);
    this.leftLeg.position.set(-0.12, 0.375, 0);
    this.leftLeg.castShadow = true;
    this.group.add(this.leftLeg);

    this.rightLeg = new THREE.Mesh(legGeo, bodyMat);
    this.rightLeg.position.set(0.12, 0.375, 0);
    this.rightLeg.castShadow = true;
    this.group.add(this.rightLeg);

    this.weapon = new WeaponModel();
    this.rightArm.add(this.weapon.group);

    const outlineGeo = new THREE.BoxGeometry(0.65, 1.85, 0.45);
    const outlineMat = new THREE.MeshBasicMaterial({
      color: this.neonColor,
      wireframe: true,
      transparent: true,
      opacity: 0.35,
    });
    const outline = new THREE.Mesh(outlineGeo, outlineMat);
    outline.position.y = 0.925;
    this.group.add(outline);
  }

  setRotationY(yaw: number) {
    this.group.rotation.y = yaw + MODEL_YAW_OFFSET;
  }

  updateAnimation(dt: number, isMoving: boolean, fwd = 1, strafe = 0) {
    const targetLean = isMoving ? -strafe * 0.18 : 0;
    this.group.rotation.z = THREE.MathUtils.lerp(this.group.rotation.z, targetLean, 0.15);

    if (!isMoving) {
      this.leftArm.rotation.x = THREE.MathUtils.lerp(this.leftArm.rotation.x, 0, 0.1);
      this.rightArm.rotation.x = THREE.MathUtils.lerp(this.rightArm.rotation.x, -0.15, 0.1);
      this.leftLeg.rotation.x = THREE.MathUtils.lerp(this.leftLeg.rotation.x, 0, 0.1);
      this.rightLeg.rotation.x = THREE.MathUtils.lerp(this.rightLeg.rotation.x, 0, 0.1);
      this.leftLeg.rotation.z = THREE.MathUtils.lerp(this.leftLeg.rotation.z, 0, 0.1);
      this.rightLeg.rotation.z = THREE.MathUtils.lerp(this.rightLeg.rotation.z, 0, 0.1);
      return;
    }

    this.animTime += dt * 8;
    const swing = Math.sin(this.animTime) * 0.4;
    const fwdSign = fwd >= 0 ? 1 : -1;

    this.leftArm.rotation.x = swing * fwdSign;
    this.rightArm.rotation.x = -swing * fwdSign - 0.15;
    this.leftLeg.rotation.x = -swing * 0.6 * fwdSign;
    this.rightLeg.rotation.x = swing * 0.6 * fwdSign;

    const sideSpread = Math.abs(strafe) * 0.2;
    this.leftLeg.rotation.z = THREE.MathUtils.lerp(this.leftLeg.rotation.z, -sideSpread, 0.2);
    this.rightLeg.rotation.z = THREE.MathUtils.lerp(this.rightLeg.rotation.z, sideSpread, 0.2);
  }

  updateIdle(dt: number) {
    this.idleTime += dt;
    const breath = Math.sin(this.idleTime * 1.6);
    this.group.position.y = this.baseY + breath * 0.025;
    this.leftArm.rotation.x = THREE.MathUtils.lerp(this.leftArm.rotation.x, breath * 0.05, 0.1);
    this.rightArm.rotation.x = THREE.MathUtils.lerp(this.rightArm.rotation.x, -0.15 + breath * 0.05, 0.1);
    this.leftArm.rotation.z = THREE.MathUtils.lerp(this.leftArm.rotation.z, 0.06, 0.1);
    this.rightArm.rotation.z = THREE.MathUtils.lerp(this.rightArm.rotation.z, -0.06, 0.1);
    this.leftLeg.rotation.x = 0;
    this.rightLeg.rotation.x = 0;
  }

  getMuzzleWorldPosition(target: THREE.Vector3): THREE.Vector3 {
    return this.weapon.getMuzzleWorldPosition(target);
  }

  getHitCenter(target: THREE.Vector3): THREE.Vector3 {
    return this.group.getWorldPosition(target).add(new THREE.Vector3(0, 0.9, 0));
  }

  getHitRadius(): number {
    return 0.5;
  }
}
