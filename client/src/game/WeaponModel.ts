import * as THREE from 'three';

export class WeaponModel {
  group: THREE.Group;
  muzzle: THREE.Object3D;

  constructor() {
    this.group = new THREE.Group();

    const bodyGeo = new THREE.BoxGeometry(0.08, 0.1, 0.35);
    const bodyMat = new THREE.MeshStandardMaterial({
      color: 0x222233,
      metalness: 0.8,
      roughness: 0.3,
    });
    const body = new THREE.Mesh(bodyGeo, bodyMat);
    body.position.set(0, 0, -0.1);
    this.group.add(body);

    const barrelGeo = new THREE.BoxGeometry(0.05, 0.05, 0.25);
    const barrelMat = new THREE.MeshStandardMaterial({
      color: 0x00ffff,
      emissive: 0x00ffff,
      emissiveIntensity: 0.6,
      metalness: 0.9,
      roughness: 0.2,
    });
    const barrel = new THREE.Mesh(barrelGeo, barrelMat);
    barrel.position.set(0, 0.02, -0.35);
    this.group.add(barrel);

    const gripGeo = new THREE.BoxGeometry(0.06, 0.12, 0.08);
    const grip = new THREE.Mesh(gripGeo, bodyMat);
    grip.position.set(0, -0.08, 0.05);
    grip.rotation.x = 0.3;
    this.group.add(grip);

    this.muzzle = new THREE.Object3D();
    this.muzzle.position.set(0, 0.02, -0.5);
    this.group.add(this.muzzle);

    const muzzleLight = new THREE.PointLight(0x00ffff, 0.5, 2);
    muzzleLight.position.copy(this.muzzle.position);
    this.group.add(muzzleLight);

    this.group.rotation.x = -0.15;
    this.group.position.set(0.08, -0.15, -0.05);
  }

  getMuzzleWorldPosition(target: THREE.Vector3): THREE.Vector3 {
    return this.muzzle.getWorldPosition(target);
  }
}
