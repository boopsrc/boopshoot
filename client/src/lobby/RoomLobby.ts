import type { App } from '../auth/AuthManager';
import { api, type RoomDetail, type RoomMember } from '../net/api';
import { WebSocketManager } from '../net/WebSocketManager';
import { startOnlineGame } from '../game/GameEngine';
import { renderMainLobby } from './MainLobby';

export function renderRoomLobby(app: App, room: RoomDetail) {
  const ws = new WebSocketManager();
  let currentRoom = room;
  let isReady = room.members.find(m => m.userId === app.user!.id)?.isReady ?? false;

  const el = document.createElement('div');
  el.className = 'screen';
  app.container.innerHTML = '';
  app.container.appendChild(el);

  const render = () => {
    const isHost = currentRoom.hostId === app.user!.id;
    const readyCount = currentRoom.members.filter(m => m.isReady).length;
    const canStart = isHost && readyCount >= 2 && currentRoom.status === 'waiting';

    el.innerHTML = `
      <div class="panel room-lobby">
        <h1>${currentRoom.name}</h1>
        <div class="room-code">${currentRoom.code}</div>
        <p class="subtitle">${currentRoom.members.length}/${currentRoom.maxPlayers} jogadores · Status: ${statusLabel(currentRoom.status)}</p>
        <div class="members-grid">
          ${currentRoom.members.map(m => memberCard(m)).join('')}
        </div>
        <div class="form-actions">
          ${currentRoom.status === 'waiting' ? `
            <button class="primary" id="ready-btn">${isReady ? 'Cancelar Pronto' : 'Estou Pronto'}</button>
            ${isHost ? `<button class="primary" id="start-btn" ${canStart ? '' : 'disabled'}>Iniciar Partida</button>` : ''}
          ` : currentRoom.status === 'playing' ? `
            <button class="primary" id="join-game-btn">Entrar na Partida</button>
          ` : `
            <button class="primary" id="back-btn">Voltar ao Lobby</button>
          `}
          <button id="leave-btn">Sair da Sala</button>
        </div>
      </div>
    `;

    el.querySelector('#ready-btn')?.addEventListener('click', async () => {
      try {
        const res = await api.toggleReady(currentRoom.id);
        isReady = res.isReady;
        currentRoom = await api.getRoom(currentRoom.id);
        render();
      } catch (e) {
        alert(e instanceof Error ? e.message : 'Erro');
      }
    });

    el.querySelector('#start-btn')?.addEventListener('click', async () => {
      try {
        currentRoom = await api.startRoom(currentRoom.id);
        ws.disconnect();
        startOnlineGame(app, currentRoom);
      } catch (e) {
        alert(e instanceof Error ? e.message : 'Erro ao iniciar');
      }
    });

    el.querySelector('#join-game-btn')?.addEventListener('click', () => {
      ws.disconnect();
      startOnlineGame(app, currentRoom);
    });

    el.querySelector('#back-btn')?.addEventListener('click', () => {
      ws.disconnect();
      renderMainLobby(app);
    });

    el.querySelector('#leave-btn')?.addEventListener('click', async () => {
      try {
        await api.leaveRoom(currentRoom.id);
        ws.disconnect();
        app.currentRoomId = null;
        renderMainLobby(app);
      } catch (e) {
        alert(e instanceof Error ? e.message : 'Erro');
      }
    });
  };

  ws.connect(`/ws/room/${room.id}`, (type, payload) => {
    switch (type) {
      case 'room:member_joined':
      case 'room:member_left':
      case 'room:ready_changed':
        api.getRoom(currentRoom.id).then(r => {
          currentRoom = r;
          isReady = r.members.find(m => m.userId === app.user!.id)?.isReady ?? false;
          render();
        });
        break;
      case 'room:status_changed': {
        const p = payload as { status: string; endsAt?: string };
        currentRoom.status = p.status;
        if (p.endsAt) currentRoom.endsAt = p.endsAt;
        if (p.status === 'playing') {
          ws.disconnect();
          startOnlineGame(app, currentRoom);
        } else {
          render();
        }
        break;
      }
    }
  });

  render();
}

function memberCard(m: RoomMember): string {
  return `
    <div class="member-card ${m.isReady ? 'ready' : ''}">
      <div class="avatar" style="color:${m.neonColor};background:${m.neonColor}22;margin:0 auto 8px"></div>
      <div>${m.displayName}</div>
      <span class="badge ${m.isReady ? 'ready' : 'waiting'}">${m.isReady ? 'Pronto' : 'Aguardando'}</span>
    </div>
  `;
}

function statusLabel(status: string): string {
  switch (status) {
    case 'waiting': return 'Aguardando';
    case 'playing': return 'Em jogo';
    case 'finished': return 'Finalizada';
    default: return status;
  }
}
