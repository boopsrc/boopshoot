import * as THREE from 'three';
import type { App } from '../auth/AuthManager';
import { api, type RoomDetail } from '../net/api';
import { WebSocketManager } from '../net/WebSocketManager';
import { Arena, randomSpawn } from './Arena';
import { PlayerEntity } from './Player';
import { CameraController } from './CameraController';
import { WeaponSystem } from './WeaponSystem';
import { RemotePlayerManager } from './RemotePlayerManager';
import { MatchManager } from './MatchManager';
import { BotController } from '../ai/BotController';
import { HUD, showGameOver } from '../ui/HUD';
import { renderRoomLobby } from '../lobby/RoomLobby';
import { renderMainLobby } from '../lobby/MainLobby';

interface GameSession {
  cleanup: () => void;
}

export function startOfflineGame(app: App): GameSession {
  app.container.innerHTML = '';
  const container = document.createElement('div');
  container.id = 'game-container';
  app.container.appendChild(container);

  const match = new MatchManager();
  match.offline = true;
  match.start();

  const bots = [
    new BotController('bot1', 'Bot Alpha', '#ff0066'),
    new BotController('bot2', 'Bot Beta', '#ff6600'),
  ];

  match.initScores([{
    userId: app.user!.id,
    displayName: app.user!.displayName,
    neonColor: app.user!.neonColor,
  }]);
  match.addBot(bots[0].player.id, bots[0].player.displayName, '#ff0066');
  match.addBot(bots[1].player.id, bots[1].player.displayName, '#ff6600');

  return runGame(app, container, {
    offline: true,
    match,
    bots,
    onExit: () => renderMainLobby(app),
  });
}

export function startOnlineGame(app: App, room: RoomDetail): GameSession {
  app.container.innerHTML = '';
  const container = document.createElement('div');
  container.id = 'game-container';
  app.container.appendChild(container);

  const match = new MatchManager();
  match.start(room.endsAt);
  match.initScores(room.members.map(m => ({
    userId: m.userId,
    displayName: m.displayName,
    neonColor: m.neonColor,
  })));

  const ws = new WebSocketManager();
  let remoteManager: RemotePlayerManager | undefined;
  let handleRemoteShot: ((ox: number, oy: number, oz: number, dx: number, dy: number, dz: number, ownerId: string) => void) | undefined;

  ws.connect(`/ws/room/${room.id}`, (type, payload) => {
    if (type === 'pos') {
      const p = payload as { userId?: string; x: number; y: number; z: number; rotY: number; ts?: number };
      if (p.userId && p.userId !== app.user!.id) {
        remoteManager?.updatePosition(p.userId, p.x, p.y, p.z, p.rotY, p.ts || Date.now());
      }
    }
    if (type === 'shoot') {
      const p = payload as { userId?: string; ox: number; oy: number; oz: number; dx: number; dy: number; dz: number };
      if (p.userId && p.userId !== app.user!.id) {
        handleRemoteShot?.(p.ox, p.oy, p.oz, p.dx, p.dy, p.dz, p.userId);
      }
    }
    if (type === 'room:leaderboard_update') {
      const p = payload as { scores: { userId: string; kills: number; deaths: number }[] };
      p.scores?.forEach(s => {
        const entry = match.scores.get(s.userId);
        if (entry) {
          entry.kills = s.kills;
          entry.deaths = s.deaths;
        }
      });
    }
    if (type === 'room:match_end') {
      const p = payload as { winnerId: string };
      match.endMatch(p.winnerId);
    }
    if (type === 'room:status_changed') {
      const p = payload as { status: string };
      if (p.status === 'finished' && !match.finished) {
        match.endMatch(match.getTopScorer());
      }
    }
  });

  const session = runGame(app, container, {
    offline: false,
    match,
    room,
    ws,
    onExit: () => {
      ws.disconnect();
      api.getRoom(room.id).then(r => renderRoomLobby(app, r)).catch(() => renderMainLobby(app));
    },
  });
  remoteManager = session.remoteManager;
  handleRemoteShot = session.handleRemoteShot;

  return session;
}

interface RunOptions {
  offline: boolean;
  match: MatchManager;
  room?: RoomDetail;
  ws?: WebSocketManager;
  bots?: BotController[];
  onExit: () => void;
}

let posInterval: number | null = null;

function runGame(app: App, container: HTMLElement, opts: RunOptions): GameSession & {
  remoteManager?: RemotePlayerManager;
  weapon?: WeaponSystem;
  handleRemoteShot?: (ox: number, oy: number, oz: number, dx: number, dy: number, dz: number, ownerId: string) => void;
} {
  const { offline, match, room, ws, bots = [], onExit } = opts;

  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(70, window.innerWidth / window.innerHeight, 0.1, 200);
  const renderer = new THREE.WebGLRenderer({ antialias: true });
  renderer.setSize(window.innerWidth, window.innerHeight);
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  container.appendChild(renderer.domElement);

  const arena = new Arena(scene);
  const localPlayer = new PlayerEntity(app.user!.id, app.user!.displayName, app.user!.neonColor, true);
  localPlayer.respawn(randomSpawn());
  scene.add(localPlayer.group);

  if (!offline && room) {
    for (const m of room.members) {
      if (m.userId !== app.user!.id) {
        // remotes added via remote manager below
      }
    }
  }

  bots.forEach(b => {
    b.player.respawn(randomSpawn());
    scene.add(b.player.group);
  });

  const remoteManager = new RemotePlayerManager(scene);
  if (!offline && room) {
    for (const m of room.members) {
      if (m.userId !== app.user!.id) {
        remoteManager.addRemote(m.userId, m.displayName, m.neonColor);
      }
    }
  }

  const camCtrl = new CameraController(camera);
  camCtrl.attachPointerLock(renderer.domElement);

  const weapon = new WeaponSystem(scene);
  const hud = new HUD();
  hud.setupClickToPlay(renderer.domElement);

  document.addEventListener('pointerlockchange', () => {
    if (document.pointerLockElement === renderer.domElement) {
      hud.hideClickPrompt();
    }
  });

  const keys: Record<string, boolean> = {};
  window.addEventListener('keydown', e => { keys[e.code] = true; });
  window.addEventListener('keyup', e => { keys[e.code] = false; });

  const onToggleView = (e: KeyboardEvent) => {
    if (e.code !== 'KeyV' || e.repeat) return;
    camCtrl.toggleMode();
    localPlayer.humanoid.group.visible = camCtrl.mode === 'third';
  };
  window.addEventListener('keydown', onToggleView);

  let paused = false;
  const pauseEl = document.createElement('div');
  pauseEl.className = 'pause-overlay hidden';
  pauseEl.innerHTML = `
    <div class="pause-menu">
      <h2>Pausado</h2>
      <button class="primary" id="resume-btn">Retornar ao Jogo</button>
      <button id="quit-btn">Voltar ao Menu</button>
    </div>
  `;
  document.body.appendChild(pauseEl);

  const openPause = () => {
    if (paused || match.finished) return;
    paused = true;
    pauseEl.classList.remove('hidden');
    hud.hideClickPrompt();
    document.exitPointerLock?.();
  };
  const resumeGame = () => {
    if (!paused) return;
    paused = false;
    pauseEl.classList.add('hidden');
    renderer.domElement.requestPointerLock?.();
  };

  pauseEl.querySelector('#resume-btn')!.addEventListener('click', resumeGame);
  pauseEl.querySelector('#quit-btn')!.addEventListener('click', () => {
    cleanup();
    onExit();
  });

  const onEscape = (e: KeyboardEvent) => {
    if (e.code !== 'Escape' || e.repeat) return;
    if (paused) resumeGame();
    else openPause();
  };
  window.addEventListener('keydown', onEscape);

  const onTabDown = (e: KeyboardEvent) => {
    if (e.code !== 'Tab') return;
    e.preventDefault();
    hud.showScoreboard();
  };
  const onTabUp = (e: KeyboardEvent) => {
    if (e.code !== 'Tab') return;
    e.preventDefault();
    hud.hideScoreboard();
  };
  window.addEventListener('keydown', onTabDown);
  window.addEventListener('keyup', onTabUp);

  renderer.domElement.addEventListener('click', () => hud.hideClickPrompt());

  let shooting = false;
  renderer.domElement.addEventListener('mousedown', e => { if (e.button === 0) shooting = true; });
  renderer.domElement.addEventListener('mouseup', e => { if (e.button === 0) shooting = false; });

  const killCooldown = new Map<string, number>();

  weapon.onHit = (ownerId, targetId) => {
    const now = performance.now();
    const key = `${ownerId}-${targetId}`;
    if ((killCooldown.get(key) || 0) > now) return;
    killCooldown.set(key, now + 500);

    if (ownerId === app.user!.id || targetId === app.user!.id || offline) {
      match.registerKill(ownerId, targetId, app.user!.id);

      if (offline) {
        if (!localPlayer.alive && targetId === app.user!.id) {
          // respawn handled by match
        }
      }

      if (!offline && ownerId === app.user!.id && targetId !== app.user!.id) {
        api.recordKill(room!.id, targetId).catch(() => {});
      }
    }

    if (targetId === app.user!.id) {
      // local death - respawn via match
    } else {
      const remotes = remoteManager.getPlayers();
      const target = remotes.get(targetId) || bots.find(b => b.player.id === targetId)?.player;
      if (target && !target.alive) {
        setTimeout(() => target.respawn(randomSpawn()), 3000);
      }
    }
  };

  weapon.onShoot = (ox, oy, oz, dx, dy, dz) => {
    ws?.sendShoot(ox, oy, oz, dx, dy, dz);
  };

  match.onRespawn = () => {
    localPlayer.respawn(randomSpawn());
    if (document.pointerLockElement !== renderer.domElement) {
      hud.showClickPrompt();
    }
  };

  match.onMatchEnd = (winnerId) => {
    const winner = match.scores.get(winnerId);
    const scores = [...match.scores.values()];
    if (posInterval) clearInterval(posInterval);
    document.exitPointerLock?.();
    hud.destroy();
    showGameOver(winner?.displayName || 'Ninguém', scores, () => {
      cleanup();
      onExit();
    });
  };

  let lastTime = performance.now();
  let animId = 0;

  const loop = () => {
    animId = requestAnimationFrame(loop);
    const now = performance.now();
    const dt = Math.min((now - lastTime) / 1000, 0.05);
    lastTime = now;

    if (match.finished) return;

    match.update(dt);

    const combatPlayers = getCombatPlayers();

    if (localPlayer.alive) {
      camCtrl.update(localPlayer, arena.colliders);

      if (!paused) {
        localPlayer.update(dt, keys, arena.colliders);

        if (shooting && document.pointerLockElement === renderer.domElement) {
          const dir = new THREE.Vector3();
          camera.getWorldDirection(dir);
          weapon.tryShoot(localPlayer, dir, now / 1000, combatPlayers, arena.colliders);
        }
      }
    }

    bots.forEach(b => b.update(dt, localPlayer, combatPlayers, weapon, arena.colliders));
    remoteManager.update(now);

    weapon.update(dt);

    hud.update(localPlayer.hp, match);
    renderer.render(scene, camera);
  };

  function getCombatPlayers(): Map<string, PlayerEntity> {
    const map = remoteManager.getPlayers();
    bots.forEach(b => map.set(b.player.id, b.player));
    map.set(localPlayer.id, localPlayer);
    return map;
  }

  const handleRemoteShot = (ox: number, oy: number, oz: number, dx: number, dy: number, dz: number, ownerId: string) => {
    weapon.spawnRemoteShot(ox, oy, oz, dx, dy, dz, ownerId, getCombatPlayers(), arena.colliders);
  };

  loop();

  if (ws) {
    posInterval = window.setInterval(() => {
      if (localPlayer.alive) {
        ws.sendPosition(
          localPlayer.position.x,
          localPlayer.position.y,
          localPlayer.position.z,
          localPlayer.rotY
        );
      }
    }, 100);
  }

  const onResize = () => {
    camera.aspect = window.innerWidth / window.innerHeight;
    camera.updateProjectionMatrix();
    renderer.setSize(window.innerWidth, window.innerHeight);
  };
  window.addEventListener('resize', onResize);

  const cleanup = () => {
    cancelAnimationFrame(animId);
    if (posInterval) clearInterval(posInterval);
    window.removeEventListener('resize', onResize);
    window.removeEventListener('keydown', onToggleView);
    window.removeEventListener('keydown', onEscape);
    window.removeEventListener('keydown', onTabDown);
    window.removeEventListener('keyup', onTabUp);
    ws?.disconnect();
    hud.destroy();
    pauseEl.remove();
    renderer.dispose();
    container.remove();
  };

  return { cleanup, remoteManager, weapon, handleRemoteShot };
}
