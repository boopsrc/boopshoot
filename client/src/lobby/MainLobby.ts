import type { App } from '../auth/AuthManager';
import { api, type PublicRoom } from '../net/api';
import { WebSocketManager } from '../net/WebSocketManager';
import { renderRoomLobby } from './RoomLobby';
import { startOfflineGame } from '../game/GameEngine';
import { LobbyScene } from './LobbyScene';

export function renderMainLobby(app: App) {
  app.container.innerHTML = '';
  const ws = new WebSocketManager();
  let rooms: PublicRoom[] = [];

  const scene = new LobbyScene(app.user!.neonColor);
  app.container.appendChild(scene.domElement);
  scene.start();

  const leaveLobby = (action: () => void) => {
    ws.disconnect();
    scene.dispose();
    action();
  };

  const el = document.createElement('div');
  el.className = 'screen lobby-screen lobby-3d-ui';
  el.innerHTML = `
    <div class="lobby-header glass">
      <div class="player-info">
        <div class="avatar" style="color: ${app.user!.neonColor}; background: ${app.user!.neonColor}22"></div>
        <div>
          <div><strong>${app.user!.displayName}</strong></div>
          <div class="online-count" id="stats">${app.user!.totalKills} kills / ${app.user!.totalDeaths} deaths</div>
        </div>
      </div>
      <div class="lobby-header-right">
        <span class="online-count" id="online-count">Online: ...</span>
        <button class="danger" id="logout-btn">Sair</button>
      </div>
    </div>

    <div class="lobby-rooms glass">
      <h2>Salas Públicas</h2>
      <div id="rooms-container"><p class="online-count">Carregando...</p></div>
      <div class="lobby-rooms-actions">
        <button id="create-btn">Criar Sala</button>
        <button id="join-code-btn">Entrar por Código</button>
      </div>
    </div>

    <div class="lobby-play">
      <button class="play-btn" id="offline-btn">JOGAR</button>
      <span class="play-hint">Modo offline contra bots · arraste para girar</span>
    </div>
  `;
  app.container.appendChild(el);

  const roomsContainer = el.querySelector('#rooms-container')!;

  const renderRooms = () => {
    if (rooms.length === 0) {
      roomsContainer.innerHTML = '<p class="online-count">Nenhuma sala pública disponível</p>';
      return;
    }
    roomsContainer.innerHTML = rooms.map(r => `
      <div class="room-row">
        <div>
          <strong>${r.name}</strong>
          <div class="room-meta">${r.hostName} · ${r.playerCount}/${r.maxPlayers} · Código: ${r.code}</div>
        </div>
        <button data-code="${r.code}">Entrar</button>
      </div>
    `).join('');

    roomsContainer.querySelectorAll('button[data-code]').forEach(btn => {
      btn.addEventListener('click', async () => {
        const code = (btn as HTMLButtonElement).dataset.code!;
        try {
          const room = await api.joinRoom(code);
          app.currentRoomId = room.id;
          leaveLobby(() => renderRoomLobby(app, room));
        } catch (e) {
          alert(e instanceof Error ? e.message : 'Erro ao entrar');
        }
      });
    });
  };

  ws.connect('/ws/lobby', (type, payload) => {
    if (type === 'lobby:rooms_update') {
      const p = payload as { rooms: PublicRoom[]; onlineCount: number };
      rooms = p.rooms || [];
      renderRooms();
      const onlineEl = el.querySelector('#online-count');
      if (onlineEl) onlineEl.textContent = `Online: ${p.onlineCount ?? '?'}`;
    }
  });

  api.listRooms().then(res => {
    rooms = res.rooms || [];
    renderRooms();
  }).catch(() => {
    roomsContainer.innerHTML = '<p class="online-count">Erro ao carregar salas</p>';
  });

  el.querySelector('#logout-btn')!.addEventListener('click', () => {
    leaveLobby(() => app.logout());
  });

  el.querySelector('#offline-btn')!.addEventListener('click', () => {
    leaveLobby(() => startOfflineGame(app));
  });

  el.querySelector('#join-code-btn')!.addEventListener('click', () => {
    const code = prompt('Digite o código da sala (6 caracteres):');
    if (!code) return;
    api.joinRoom(code.toUpperCase()).then(room => {
      app.currentRoomId = room.id;
      leaveLobby(() => renderRoomLobby(app, room));
    }).catch(e => alert(e instanceof Error ? e.message : 'Erro'));
  });

  el.querySelector('#create-btn')!.addEventListener('click', () => {
    showCreateModal(app, leaveLobby);
  });
}

function showCreateModal(app: App, leaveLobby: (action: () => void) => void) {
  const overlay = document.createElement('div');
  overlay.className = 'modal-overlay';
  overlay.innerHTML = `
    <div class="modal">
      <h3>Criar Sala</h3>
      <div class="form-group">
        <label>Nome da sala</label>
        <input id="room-name" value="Arena Neon" />
      </div>
      <div class="form-group">
        <label><input type="checkbox" id="room-public" checked /> Sala pública</label>
      </div>
      <div class="form-group">
        <label>Máx. jogadores</label>
        <input id="room-max" type="number" min="2" max="8" value="8" />
      </div>
      <div class="modal-actions">
        <button id="cancel">Cancelar</button>
        <button class="primary" id="confirm">Criar</button>
      </div>
    </div>
  `;
  document.body.appendChild(overlay);

  overlay.querySelector('#cancel')!.addEventListener('click', () => overlay.remove());
  overlay.querySelector('#confirm')!.addEventListener('click', async () => {
    const name = (overlay.querySelector('#room-name') as HTMLInputElement).value;
    const isPublic = (overlay.querySelector('#room-public') as HTMLInputElement).checked;
    const maxPlayers = parseInt((overlay.querySelector('#room-max') as HTMLInputElement).value) || 8;
    try {
      const room = await api.createRoom(name, isPublic, maxPlayers);
      overlay.remove();
      app.currentRoomId = room.id;
      leaveLobby(() => renderRoomLobby(app, room));
    } catch (e) {
      alert(e instanceof Error ? e.message : 'Erro ao criar sala');
    }
  });
}
