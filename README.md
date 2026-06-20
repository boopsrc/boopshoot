# C

Cyberpunk deathmatch multiplayer em terceira pessoa — Go + SQLite + Three.js + Electron.

## Requisitos

- Go 1.22+
- Node.js 20+
- npm

## Desenvolvimento local

### 1. Backend (porta 9001)

```powershell
cd backend
go run ./cmd/server
```

O servidor expõe API REST, WebSocket e (após build do client) arquivos estáticos em `http://localhost:9001`.

### 2. Client web

```powershell
cd client
npm install
npm run dev
```

Abre em `http://localhost:5173` com proxy para o backend.

### 3. Build completo

```powershell
cd client
npm run build
cd ../backend
go run ./cmd/server
```

Acesse `http://localhost:9001`.

## Electron (desktop)

```powershell
cd client
npm run build
cd ../electron
npm install
npm run dev
```

Instaladores cross-platform:

```powershell
npm run build
```

Gera NSIS (Windows), DMG (macOS) e AppImage (Linux) em `electron/release/`.

## Deploy VPS

```bash
cd deploy
cp .env.example .env
# Edite JWT_SECRET e DOMAIN no .env / Caddyfile
docker compose up -d --build
```

Stack: Go + SQLite (volume persistente) + Caddy (TLS).

## Funcionalidades

- Login/registro com conta persistente (SQLite)
- Lobby principal com salas públicas ao vivo
- Lobby de sala (ready / start)
- Deathmatch online: 3 min ou 10 kills
- Sync WebSocket 10 Hz (posição + tiros)
- Modo offline vs 2 bots
- Arena cyberpunk neon, câmera terceira pessoa, laser blaster

## API

| Método | Rota | Descrição |
|--------|------|-----------|
| POST | `/api/auth/register` | Criar conta |
| POST | `/api/auth/login` | Login |
| GET | `/api/auth/me` | Perfil |
| GET/POST | `/api/rooms` | Listar / criar salas |
| POST | `/api/rooms/join` | Entrar por código |
| WS | `/ws/lobby` | Lobby ao vivo |
| WS | `/ws/room/:id` | Gameplay sync |

## Variáveis de ambiente

| Variável | Padrão | Descrição |
|----------|--------|-----------|
| `PORT` | `9001` | Porta do servidor |
| `DB_PATH` | `./data/boop.db` | Caminho SQLite |
| `JWT_SECRET` | dev default | Segredo JWT |
| `CLIENT_DIST` | `../client/dist` | Static files |
