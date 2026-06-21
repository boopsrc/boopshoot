import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { WeaponModel } from './WeaponModel';
import type { CharacterAvatar } from './CharacterAvatar';

const MODEL_URL = '/models/soldado.glb';
const TARGET_HEIGHT = 1.8;
// GLB orientation is unknown; tweak if the soldier faces the wrong way.
const SOLDIER_YAW_OFFSET = Math.PI;

let modelCache: Promise<THREE.Group> | null = null;

function loadSoldierScene(): Promise<THREE.Group> {
  if (!modelCache) {
    const loader = new GLTFLoader();
    modelCache = loader.loadAsync(MODEL_URL).then((gltf) => gltf.scene);
  }
  return modelCache;
}

export class SoldierCharacter implements CharacterAvatar {
  group = new THREE.Group();
  weapon: WeaponModel;
  private model: THREE.Object3D | null = null;
  private baseY = 0;
  private animTime = 0;
  private neonColor: THREE.Color;

  constructor(neonColorHex: string) {
    this.neonColor = new THREE.Color(neonColorHex);

    this.weapon = new WeaponModel();
    this.weapon.group.position.set(0.25, 1.0, 0.25);
    this.group.add(this.weapon.group);

    loadSoldierScene()
      .then((scene) => this.applyModel(scene.clone(true)))
      .catch((err) => console.error('Falha ao carregar soldado.glb', err));
  }

  private applyModel(model: THREE.Object3D) {
    model.traverse((obj) => {
      const mesh = obj as THREE.Mesh;
      if (!mesh.isMesh) return;
      mesh.castShadow = true;
      mesh.receiveShadow = true;
      const mats = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
      mats.forEach((m) => {
        const sm = m as THREE.MeshStandardMaterial;
        if (sm && 'emissive' in sm && sm.emissive) {
          sm.emissive = this.neonColor.clone().multiplyScalar(0.25);
        }
      });
    });

    // World matrices must be current before measuring (the GLB root carries a
    // Z-up -> Y-up matrix that is only applied once world matrices update).
    model.updateMatrixWorld(true);
    let box = new THREE.Box3().setFromObject(model);
    let size = box.getSize(new THREE.Vector3());

    // Safety: if the model is not upright (height is not the largest axis), stand it up.
    if (size.z > size.y && size.z >= size.x) {
      model.rotateX(-Math.PI / 2);
      model.updateMatrixWorld(true);
      box = new THREE.Box3().setFromObject(model);
      size = box.getSize(new THREE.Vector3());
    } else if (size.x > size.y && size.x >= size.z) {
      model.rotateZ(Math.PI / 2);
      model.updateMatrixWorld(true);
      box = new THREE.Box3().setFromObject(model);
      size = box.getSize(new THREE.Vector3());
    }

    // Auto-scale to a human height.
    const scale = size.y > 0 ? TARGET_HEIGHT / size.y : 1;
    model.scale.setScalar(scale);
    model.updateMatrixWorld(true);

    // Re-measure and center horizontally, feet on the ground.
    const grounded = new THREE.Box3().setFromObject(model);
    const center = grounded.getCenter(new THREE.Vector3());
    model.position.x -= center.x;
    model.position.z -= center.z;
    model.position.y -= grounded.min.y;

    this.baseY = model.position.y;
    this.model = model;
    this.group.add(model);
  }

  setRotationY(yaw: number) {
    this.group.rotation.y = yaw + SOLDIER_YAW_OFFSET;
  }

  updateAnimation(_dt: number, isMoving: boolean, _fwd = 1, strafe = 0) {
    if (!this.model) return;

    const targetLean = isMoving ? -strafe * 0.12 : 0;
    this.model.rotation.z = THREE.MathUtils.lerp(this.model.rotation.z, targetLean, 0.15);

    if (isMoving) {
      this.animTime += _dt * 8;
      this.model.position.y = this.baseY + Math.abs(Math.sin(this.animTime)) * 0.02;
    } else {
      this.animTime = 0;
      this.model.position.y = THREE.MathUtils.lerp(this.model.position.y, this.baseY, 0.2);
    }
  }

  updateIdle(dt: number) {
    if (!this.model) return;
    this.animTime += dt;
    this.model.position.y = this.baseY + Math.sin(this.animTime * 1.6) * 0.02;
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
