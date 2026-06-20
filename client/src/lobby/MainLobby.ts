import type { App } from '../auth/AuthManager';
import { api, type PublicRoom } from '../net/api';
import { WebSocketManager } from '../net/WebSocketManager';
import { renderRoomLobby } from './RoomLobby';
import { startOfflineGame } from '../game/GameEngine';

export function renderMainLobby(app: App) {
  app.container.innerHTML = '';
  const ws = new WebSocketManager();
  let rooms: PublicRoom[] = [];

  const el = document.createElement('div');
  el.className = 'screen lobby-screen';
  el.innerHTML = `
    <div class="lobby-header">
      <div class="player-info">
        <div class="avatar" style="color: ${app.user!.neonColor}; background: ${app.user!.neonColor}22"></div>
        <div>
          <div><strong>${app.user!.displayName}</strong></div>
          <div class="online-count" id="stats">${app.user!.totalKills} kills / ${app.user!.totalDeaths} deaths</div>
        </div>
      </div>
      <div>
        <span class="online-count" id="online-count">Online: ...</span>
        <button class="danger" id="logout-btn" style="margin-left:12px">Sair</button>
      </div>
    </div>
    <div class="lobby-actions">
      <button class="primary" id="create-btn">Criar Sala</button>
      <button id="join-code-btn">Entrar por Código</button>
      <button id="offline-btn">Jogar Offline</button>
    </div>
    <div class="rooms-list">
      <h2>Salas Públicas</h2>
      <div id="rooms-container"><p class="online-count">Carregando...</p></div>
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
          ws.disconnect();
          app.currentRoomId = room.id;
          renderRoomLobby(app, room);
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
    ws.disconnect();
    app.logout();
  });

  el.querySelector('#offline-btn')!.addEventListener('click', () => {
    ws.disconnect();
    startOfflineGame(app);
  });

  el.querySelector('#join-code-btn')!.addEventListener('click', () => {
    const code = prompt('Digite o código da sala (6 caracteres):');
    if (!code) return;
    api.joinRoom(code.toUpperCase()).then(room => {
      ws.disconnect();
      app.currentRoomId = room.id;
      renderRoomLobby(app, room);
    }).catch(e => alert(e instanceof Error ? e.message : 'Erro'));
  });

  el.querySelector('#create-btn')!.addEventListener('click', () => {
    showCreateModal(app, ws);
  });
}

function showCreateModal(app: App, ws: WebSocketManager) {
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
      ws.disconnect();
      app.currentRoomId = room.id;
      renderRoomLobby(app, room);
    } catch (e) {
      alert(e instanceof Error ? e.message : 'Erro ao criar sala');
    }
  });
}
