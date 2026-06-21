import * as THREE from 'three';
import type { PlayerEntity } from './Player';

const MOUSE_SENSITIVITY = 0.005;
const MIN_PITCH = -Math.PI / 3;
const MAX_PITCH = Math.PI / 3;
const ORBIT_DISTANCE = 5;
const SHOULDER_HEIGHT = 1.6;
const PIVOT_HEIGHT = 1.6;
const CAMERA_SMOOTH = 0.92;

export class CameraController {
  camera: THREE.PerspectiveCamera;
  yaw = 0;
  pitch = 0.25;
  mode: 'third' | 'first' = 'third';

  constructor(camera: THREE.PerspectiveCamera) {
    this.camera = camera;
  }

  toggleMode() {
    this.mode = this.mode === 'third' ? 'first' : 'third';
  }

  attachPointerLock(canvas: HTMLCanvasElement) {
    canvas.addEventListener('click', () => {
      if (document.pointerLockElement !== canvas) {
        canvas.requestPointerLock().catch(() => {});
      }
    });
    document.addEventListener('mousemove', (e) => {
      if (document.pointerLockElement !== canvas) return;
      this.yaw -= e.movementX * MOUSE_SENSITIVITY;
      this.pitch += e.movementY * MOUSE_SENSITIVITY;
      this.pitch = Math.max(MIN_PITCH, Math.min(MAX_PITCH, this.pitch));
    });
  }

  getAimDirection(out: THREE.Vector3): THREE.Vector3 {
    return out.set(
      Math.sin(this.yaw) * Math.cos(this.pitch),
      Math.sin(this.pitch),
      Math.cos(this.yaw) * Math.cos(this.pitch)
    ).normalize();
  }

  update(player: PlayerEntity, _colliders: THREE.Box3[]) {
    player.rotY = this.yaw;

    const pivot = player.position.clone().add(new THREE.Vector3(0, PIVOT_HEIGHT, 0));

    if (this.mode === 'first') {
      const cp = Math.cos(this.pitch);
      const sp = Math.sin(this.pitch);
      const dir = new THREE.Vector3(Math.sin(this.yaw) * cp, -sp, Math.cos(this.yaw) * cp);
      this.camera.position.copy(pivot);
      this.camera.lookAt(pivot.clone().add(dir));
      return;
    }

    const offsetX = Math.sin(this.yaw) * Math.cos(this.pitch) * ORBIT_DISTANCE;
    const offsetY = Math.sin(this.pitch) * ORBIT_DISTANCE + SHOULDER_HEIGHT * 0.3;
    const offsetZ = Math.cos(this.yaw) * Math.cos(this.pitch) * ORBIT_DISTANCE;

    // Camera behind player (opposite to facing direction)
    const camPos = pivot.clone().add(new THREE.Vector3(-offsetX, offsetY, -offsetZ));
    this.camera.position.lerp(camPos, CAMERA_SMOOTH);
    this.camera.lookAt(pivot);
  }
}

