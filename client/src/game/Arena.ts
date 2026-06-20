import * as THREE from 'three';

// CT Spawn (west) and T Spawn (east)
export const CT_SPAWN_POINTS = [
  new THREE.Vector3(-45, 0, -8),
  new THREE.Vector3(-45, 0, 0),
  new THREE.Vector3(-45, 0, 8),
  new THREE.Vector3(-40, 0, -12),
  new THREE.Vector3(-40, 0, 12),
  new THREE.Vector3(-38, 0, 0),
];

export const T_SPAWN_POINTS = [
  new THREE.Vector3(45, 0, -8),
  new THREE.Vector3(45, 0, 0),
  new THREE.Vector3(45, 0, 8),
  new THREE.Vector3(40, 0, -12),
  new THREE.Vector3(40, 0, 12),
  new THREE.Vector3(38, 0, 0),
];

export const SPAWN_POINTS = [...CT_SPAWN_POINTS, ...T_SPAWN_POINTS];

export function randomSpawn(): THREE.Vector3 {
  const sp = SPAWN_POINTS[Math.floor(Math.random() * SPAWN_POINTS.length)];
  return sp.clone();
}

type WallDef = { pos: [number, number, number]; size: [number, number, number] };

export class Arena {
  scene: THREE.Scene;
  colliders: THREE.Box3[] = [];

  constructor(scene: THREE.Scene) {
    this.scene = scene;
    this.build();
  }

  private wallMat = new THREE.MeshStandardMaterial({ color: 0x8b7355, roughness: 0.9 });
  private wallMatAlt = new THREE.MeshStandardMaterial({ color: 0xa89060, roughness: 0.85 });
  private crateMat = new THREE.MeshStandardMaterial({ color: 0x6b5030, roughness: 0.95 });

  private addWall(pos: [number, number, number], size: [number, number, number], mat?: THREE.Material) {
    const geo = new THREE.BoxGeometry(size[0], size[1], size[2]);
    const mesh = new THREE.Mesh(geo, mat ?? this.wallMat);
    mesh.position.set(pos[0], pos[1], pos[2]);
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    this.scene.add(mesh);
    this.colliders.push(new THREE.Box3().setFromObject(mesh));
  }

  private addCrate(pos: [number, number, number], size: [number, number, number] = [1.5, 1.5, 1.5]) {
    this.addWall([pos[0], size[1] / 2, pos[2]], size, this.crateMat);
  }

  private addWalls(walls: WallDef[], mat?: THREE.Material) {
    walls.forEach(w => this.addWall(w.pos, w.size, mat));
  }

  private build() {
    this.scene.fog = new THREE.FogExp2(0xc9b896, 0.008);
    this.scene.background = new THREE.Color(0xc9b896);

    const floorGeo = new THREE.PlaneGeometry(120, 100);
    const floorMat = new THREE.MeshStandardMaterial({ color: 0xc2a875, roughness: 0.95 });
    const floor = new THREE.Mesh(floorGeo, floorMat);
    floor.rotation.x = -Math.PI / 2;
    floor.receiveShadow = true;
    this.scene.add(floor);

    const ambient = new THREE.AmbientLight(0xffeedd, 0.5);
    this.scene.add(ambient);

    const sun = new THREE.DirectionalLight(0xfff4e0, 1.2);
    sun.position.set(-30, 50, 20);
    sun.castShadow = true;
    sun.shadow.mapSize.set(2048, 2048);
    sun.shadow.camera.left = -60;
    sun.shadow.camera.right = 60;
    sun.shadow.camera.top = 50;
    sun.shadow.camera.bottom = -50;
    this.scene.add(sun);

    // Outer boundary
    this.addWalls([
      { pos: [0, 3, -50], size: [120, 6, 1] },
      { pos: [0, 3, 50], size: [120, 6, 1] },
      { pos: [-60, 3, 0], size: [1, 6, 100] },
      { pos: [60, 3, 0], size: [1, 6, 100] },
    ]);

    // --- CT Spawn (west, z ~ 0) ---
    this.addWalls([
      { pos: [-52, 2, -18], size: [1, 4, 20] },
      { pos: [-52, 2, 18], size: [1, 4, 20] },
      { pos: [-48, 2, -22], size: [8, 4, 1] },
      { pos: [-48, 2, 22], size: [8, 4, 1] },
    ]);

    // --- T Spawn (east) ---
    this.addWalls([
      { pos: [52, 2, -18], size: [1, 4, 20] },
      { pos: [52, 2, 18], size: [1, 4, 20] },
      { pos: [48, 2, -22], size: [8, 4, 1] },
      { pos: [48, 2, 22], size: [8, 4, 1] },
    ]);

    // --- Long A (east side corridor going north) ---
    this.addWalls([
      { pos: [35, 2.5, -8], size: [1, 5, 16] },
      { pos: [35, 2.5, 8], size: [1, 5, 16] },
      { pos: [30, 2.5, -15], size: [10, 5, 1] },
      { pos: [25, 2.5, -20], size: [1, 5, 10] },
      { pos: [20, 2.5, -25], size: [10, 5, 1] },
      { pos: [15, 2.5, -30], size: [1, 5, 10] },
      { pos: [10, 2.5, -35], size: [10, 5, 1] },
      { pos: [5, 2.5, -38], size: [1, 5, 6] },
    ], this.wallMatAlt);

    // Long A outer wall
    this.addWalls([
      { pos: [38, 2.5, 0], size: [1, 5, 30] },
      { pos: [32, 2.5, 15], size: [14, 5, 1] },
    ]);

    // --- A Site (northeast) ---
    this.addWalls([
      { pos: [0, 2, -42], size: [20, 4, 1] },
      { pos: [-10, 2, -38], size: [1, 4, 8] },
      { pos: [10, 2, -38], size: [1, 4, 8] },
      { pos: [0, 2, -34], size: [12, 4, 1] },
      { pos: [-6, 2.5, -40], size: [1, 5, 6] },
    ]);

    this.addCrate([-3, 0, -40]);
    this.addCrate([3, 0, -39]);
    this.addCrate([0, 0, -36], [2, 2, 2]);
    this.addCrate([-8, 0, -37]);
    this.addCrate([8, 0, -38], [1.2, 1.2, 1.2]);

    // --- Catwalk / Short (mid to A) ---
    this.addWalls([
      { pos: [-5, 2, -28], size: [1, 4, 12] },
      { pos: [5, 2, -28], size: [1, 4, 12] },
      { pos: [0, 2, -22], size: [12, 4, 1] },
      { pos: [-8, 2.5, -25], size: [4, 5, 1] },
    ], this.wallMatAlt);

    this.addCrate([-2, 0, -26]);
    this.addCrate([4, 0, -24]);

    // --- Mid (center) ---
    this.addWalls([
      { pos: [0, 2.5, -5], size: [1, 5, 20] },
      { pos: [0, 2.5, 5], size: [1, 5, 20] },
      { pos: [-12, 2, 0], size: [1, 4, 14] },
      { pos: [12, 2, 0], size: [1, 4, 14] },
      { pos: [0, 2, 12], size: [16, 4, 1] },
      { pos: [0, 2, -12], size: [16, 4, 1] },
    ]);

    // Mid doors (gaps created by not placing walls - openings at z=-5 to 5, x=-8 to 8)
    this.addCrate([-6, 0, -2]);
    this.addCrate([6, 0, 2]);
    this.addCrate([0, 0, 0], [2.5, 2, 2.5]);

    // --- CT Mid to Mid ---
    this.addWalls([
      { pos: [-25, 2, 0], size: [1, 4, 18] },
      { pos: [-20, 2, -10], size: [10, 4, 1] },
      { pos: [-20, 2, 10], size: [10, 4, 1] },
      { pos: [-30, 2, -14], size: [1, 4, 8] },
      { pos: [-30, 2, 14], size: [1, 4, 8] },
    ], this.wallMatAlt);

    this.addCrate([-22, 0, 0]);
    this.addCrate([-18, 0, -5]);

    // --- B Tunnels (T side to B) ---
    this.addWalls([
      { pos: [25, 2, 15], size: [1, 4, 20] },
      { pos: [20, 2, 25], size: [10, 4, 1] },
      { pos: [15, 2, 30], size: [1, 4, 10] },
      { pos: [10, 2, 35], size: [10, 4, 1] },
      { pos: [5, 2, 38], size: [1, 4, 6] },
      { pos: [30, 2, 20], size: [1, 4, 10] },
      { pos: [35, 2, 28], size: [10, 4, 1] },
    ], this.wallMatAlt);

    // --- B Site (northwest quadrant) ---
    this.addWalls([
      { pos: [-15, 2, 35], size: [20, 4, 1] },
      { pos: [-25, 2, 30], size: [1, 4, 10] },
      { pos: [-5, 2, 30], size: [1, 4, 10] },
      { pos: [-15, 2, 28], size: [12, 4, 1] },
      { pos: [-20, 2.5, 33], size: [1, 5, 6] },
      { pos: [-10, 2.5, 33], size: [1, 5, 6] },
    ]);

    this.addCrate([-15, 0, 32]);
    this.addCrate([-18, 0, 30]);
    this.addCrate([-12, 0, 31], [1.5, 1.5, 1.5]);
    this.addCrate([-8, 0, 33]);

    // --- CT to B connection ---
    this.addWalls([
      { pos: [-35, 2, 25], size: [1, 4, 12] },
      { pos: [-30, 2, 20], size: [10, 4, 1] },
      { pos: [-28, 2, 28], size: [8, 4, 1] },
    ], this.wallMatAlt);

    this.addCrate([-32, 0, 22]);

    // --- Upper tunnels / cover mid-long ---
    this.addWalls([
      { pos: [18, 2, -10], size: [8, 4, 1] },
      { pos: [22, 2, -5], size: [1, 4, 10] },
    ]);

    this.addCrate([20, 0, -8]);
    this.addCrate([16, 0, -12], [1.2, 1.2, 2]);
    this.addCrate([-4, 0, 8]);
    this.addCrate([8, 0, -8], [2, 1.5, 1.5]);
  }
}
