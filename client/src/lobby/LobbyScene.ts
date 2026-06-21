import * as THREE from 'three';
import { HumanoidCharacter } from '../game/HumanoidCharacter';

const AUTO_ROTATE_SPEED = 0.25;
const CAMERA_HEIGHT = 1.5;
const CAMERA_DISTANCE = 4.2;
const ORBIT_RETURN = 0.6;

export class LobbyScene {
  private scene: THREE.Scene;
  private camera: THREE.PerspectiveCamera;
  private renderer: THREE.WebGLRenderer;
  private character: HumanoidCharacter;
  private clock = new THREE.Clock();
  private animId = 0;

  private orbitAngle = Math.PI;
  private dragging = false;
  private lastPointerX = 0;
  private userInteractedAt = 0;

  constructor(neonColor: string) {
    this.scene = new THREE.Scene();
    this.scene.fog = new THREE.FogExp2(0x06060f, 0.06);
    this.scene.background = new THREE.Color(0x06060f);

    this.camera = new THREE.PerspectiveCamera(
      45,
      window.innerWidth / window.innerHeight,
      0.1,
      100
    );

    this.renderer = new THREE.WebGLRenderer({ antialias: true });
    this.renderer.setSize(window.innerWidth, window.innerHeight);
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.renderer.domElement.className = 'lobby-3d-canvas';

    this.buildStage(neonColor);
    this.buildLighting(neonColor);

    this.character = new HumanoidCharacter(neonColor);
    this.scene.add(this.character.group);

    window.addEventListener('resize', this.onResize);
    this.renderer.domElement.addEventListener('pointerdown', this.onPointerDown);
    window.addEventListener('pointermove', this.onPointerMove);
    window.addEventListener('pointerup', this.onPointerUp);
  }

  get domElement(): HTMLCanvasElement {
    return this.renderer.domElement;
  }

  private buildStage(neonColor: string) {
    const color = new THREE.Color(neonColor);

    const baseGeo = new THREE.CylinderGeometry(2.4, 2.6, 0.3, 48);
    const baseMat = new THREE.MeshStandardMaterial({
      color: 0x14141f,
      roughness: 0.6,
      metalness: 0.5,
    });
    const base = new THREE.Mesh(baseGeo, baseMat);
    base.position.y = -0.15;
    base.receiveShadow = true;
    this.scene.add(base);

    const ringGeo = new THREE.TorusGeometry(2.45, 0.06, 16, 64);
    const ringMat = new THREE.MeshBasicMaterial({ color });
    const ring = new THREE.Mesh(ringGeo, ringMat);
    ring.rotation.x = Math.PI / 2;
    ring.position.y = 0.02;
    this.scene.add(ring);

    const innerRingGeo = new THREE.TorusGeometry(1.7, 0.03, 12, 64);
    const innerRing = new THREE.Mesh(innerRingGeo, new THREE.MeshBasicMaterial({ color: 0x00ffff }));
    innerRing.rotation.x = Math.PI / 2;
    innerRing.position.y = 0.03;
    this.scene.add(innerRing);

    const grid = new THREE.GridHelper(60, 60, 0x223044, 0x141a26);
    grid.position.y = -0.3;
    this.scene.add(grid);

    const floorGeo = new THREE.PlaneGeometry(60, 60);
    const floorMat = new THREE.MeshStandardMaterial({
      color: 0x080810,
      roughness: 0.9,
      metalness: 0.1,
    });
    const floor = new THREE.Mesh(floorGeo, floorMat);
    floor.rotation.x = -Math.PI / 2;
    floor.position.y = -0.31;
    floor.receiveShadow = true;
    this.scene.add(floor);

    const pillarMat = new THREE.MeshStandardMaterial({
      color: 0x0d0d18,
      roughness: 0.5,
      metalness: 0.6,
      emissive: color,
      emissiveIntensity: 0.15,
    });
    const pillarGeo = new THREE.BoxGeometry(0.4, 9, 0.4);
    const pillarPositions: [number, number][] = [
      [-7, -6], [7, -6], [-9, 2], [9, 2],
    ];
    for (const [x, z] of pillarPositions) {
      const pillar = new THREE.Mesh(pillarGeo, pillarMat);
      pillar.position.set(x, 4.2, z);
      pillar.castShadow = true;
      this.scene.add(pillar);

      const strip = new THREE.Mesh(
        new THREE.BoxGeometry(0.06, 8, 0.06),
        new THREE.MeshBasicMaterial({ color: x < 0 ? 0x00ffff : 0xff00ff })
      );
      strip.position.set(x + (x < 0 ? 0.22 : -0.22), 4.2, z);
      this.scene.add(strip);
    }
  }

  private buildLighting(neonColor: string) {
    const ambient = new THREE.AmbientLight(0x3a3a5a, 0.6);
    this.scene.add(ambient);

    const key = new THREE.DirectionalLight(0xffffff, 1.1);
    key.position.set(4, 8, 6);
    key.castShadow = true;
    key.shadow.mapSize.set(1024, 1024);
    key.shadow.camera.left = -6;
    key.shadow.camera.right = 6;
    key.shadow.camera.top = 6;
    key.shadow.camera.bottom = -6;
    key.shadow.camera.near = 1;
    key.shadow.camera.far = 30;
    this.scene.add(key);

    const cyanRim = new THREE.PointLight(0x00ffff, 12, 14, 2);
    cyanRim.position.set(-3.5, 2.5, -2.5);
    this.scene.add(cyanRim);

    const magentaRim = new THREE.PointLight(0xff00ff, 12, 14, 2);
    magentaRim.position.set(3.5, 2.5, -2.5);
    this.scene.add(magentaRim);

    const front = new THREE.PointLight(new THREE.Color(neonColor), 6, 12, 2);
    front.position.set(0, 3, 4);
    this.scene.add(front);
  }

  private onResize = () => {
    this.camera.aspect = window.innerWidth / window.innerHeight;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(window.innerWidth, window.innerHeight);
  };

  private onPointerDown = (e: PointerEvent) => {
    this.dragging = true;
    this.lastPointerX = e.clientX;
    this.userInteractedAt = performance.now();
  };

  private onPointerMove = (e: PointerEvent) => {
    if (!this.dragging) return;
    const dx = e.clientX - this.lastPointerX;
    this.lastPointerX = e.clientX;
    this.orbitAngle -= dx * 0.01;
    this.userInteractedAt = performance.now();
  };

  private onPointerUp = () => {
    this.dragging = false;
  };

  start() {
    const loop = () => {
      this.animId = requestAnimationFrame(loop);
      const dt = Math.min(this.clock.getDelta(), 0.05);

      const idleSince = (performance.now() - this.userInteractedAt) / 1000;
      if (!this.dragging && idleSince > ORBIT_RETURN) {
        this.orbitAngle += dt * AUTO_ROTATE_SPEED;
      }

      this.character.updateIdle(dt);

      const camX = Math.sin(this.orbitAngle) * CAMERA_DISTANCE;
      const camZ = Math.cos(this.orbitAngle) * CAMERA_DISTANCE;
      this.camera.position.set(camX, CAMERA_HEIGHT, camZ);
      this.camera.lookAt(0, 0.95, 0);

      this.renderer.render(this.scene, this.camera);
    };
    loop();
  }

  dispose() {
    cancelAnimationFrame(this.animId);
    window.removeEventListener('resize', this.onResize);
    this.renderer.domElement.removeEventListener('pointerdown', this.onPointerDown);
    window.removeEventListener('pointermove', this.onPointerMove);
    window.removeEventListener('pointerup', this.onPointerUp);

    this.scene.traverse((obj) => {
      if (obj instanceof THREE.Mesh) {
        obj.geometry.dispose();
        const mat = obj.material;
        if (Array.isArray(mat)) mat.forEach((m) => m.dispose());
        else mat.dispose();
      }
    });
    this.renderer.dispose();
    this.renderer.domElement.remove();
  }
}
