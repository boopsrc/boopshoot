import * as THREE from 'three';
import { WeaponModel } from './WeaponModel';

/** Procedural mesh faces -Z; game forward at yaw=0 is +Z */
const MODEL_YAW_OFFSET = Math.PI;

export class HumanoidCharacter {
  group: THREE.Group;
  weapon: WeaponModel;
  private leftArm: THREE.Mesh;
  private rightArm: THREE.Mesh;
  private leftLeg: THREE.Mesh;
  private rightLeg: THREE.Mesh;
  private animTime = 0;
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

  updateAnimation(dt: number, isMoving: boolean) {
    if (!isMoving) {
      this.leftArm.rotation.x = THREE.MathUtils.lerp(this.leftArm.rotation.x, 0, 0.1);
      this.rightArm.rotation.x = THREE.MathUtils.lerp(this.rightArm.rotation.x, -0.15, 0.1);
      this.leftLeg.rotation.x = 0;
      this.rightLeg.rotation.x = 0;
      return;
    }
    this.animTime += dt * 8;
    const swing = Math.sin(this.animTime) * 0.4;
    this.leftArm.rotation.x = swing;
    this.rightArm.rotation.x = -swing - 0.15;
    this.leftLeg.rotation.x = -swing * 0.6;
    this.rightLeg.rotation.x = swing * 0.6;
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
