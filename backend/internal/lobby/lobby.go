package lobby

import (
	"crypto/rand"
	"database/sql"
	"encoding/json"
	"math/big"
	"sync"
)

type Hub struct {
	mu          sync.RWMutex
	online      map[string]int
	lobbyConns  map[*Conn]struct{}
	roomConns   map[string]map[*Conn]struct{}
	broadcastFn func(eventType string, payload interface{})
}

type Conn struct {
	UserID string
	Send   chan []byte
}

func NewHub() *Hub {
	return &Hub{
		online:     make(map[string]int),
		lobbyConns: make(map[*Conn]struct{}),
		roomConns:  make(map[string]map[*Conn]struct{}),
	}
}

func (h *Hub) SetBroadcast(fn func(eventType string, payload interface{})) {
	h.broadcastFn = fn
}

func (h *Hub) OnlineCount() int {
	h.mu.RLock()
	defer h.mu.RUnlock()
	return len(h.online)
}

func (h *Hub) RegisterLobby(conn *Conn) {
	h.mu.Lock()
	defer h.mu.Unlock()
	h.lobbyConns[conn] = struct{}{}
	h.online[conn.UserID]++
}

func (h *Hub) UnregisterLobby(conn *Conn) {
	h.mu.Lock()
	defer h.mu.Unlock()
	delete(h.lobbyConns, conn)
	h.decrementOnline(conn.UserID)
}

func (h *Hub) RegisterRoom(roomID string, conn *Conn) {
	h.mu.Lock()
	defer h.mu.Unlock()
	if h.roomConns[roomID] == nil {
		h.roomConns[roomID] = make(map[*Conn]struct{})
	}
	h.roomConns[roomID][conn] = struct{}{}
}

func (h *Hub) UnregisterRoom(roomID string, conn *Conn) {
	h.mu.Lock()
	defer h.mu.Unlock()
	if conns, ok := h.roomConns[roomID]; ok {
		delete(conns, conn)
		if len(conns) == 0 {
			delete(h.roomConns, roomID)
		}
	}
}

func (h *Hub) decrementOnline(userID string) {
	if n, ok := h.online[userID]; ok {
		if n <= 1 {
			delete(h.online, userID)
		} else {
			h.online[userID] = n - 1
		}
	}
}

func (h *Hub) BroadcastLobby(eventType string, payload interface{}) {
	data, err := json.Marshal(map[string]interface{}{"type": eventType, "payload": payload})
	if err != nil {
		return
	}
	h.mu.RLock()
	defer h.mu.RUnlock()
	for conn := range h.lobbyConns {
		select {
		case conn.Send <- data:
		default:
		}
	}
}

func (h *Hub) BroadcastRoom(roomID, eventType string, payload interface{}, excludeUserID string) {
	data, err := json.Marshal(map[string]interface{}{"type": eventType, "payload": payload})
	if err != nil {
		return
	}
	h.mu.RLock()
	defer h.mu.RUnlock()
	for conn := range h.roomConns[roomID] {
		if excludeUserID != "" && conn.UserID == excludeUserID {
			continue
		}
		select {
		case conn.Send <- data:
		default:
		}
	}
}

func (h *Hub) BroadcastRoomAll(roomID, eventType string, payload interface{}) {
	h.BroadcastRoom(roomID, eventType, payload, "")
}

func (h *Hub) BroadcastRoomRaw(roomID string, data []byte, excludeUserID string) {
	h.mu.RLock()
	defer h.mu.RUnlock()
	for conn := range h.roomConns[roomID] {
		if excludeUserID != "" && conn.UserID == excludeUserID {
			continue
		}
		select {
		case conn.Send <- data:
		default:
		}
	}
}

func GenerateRoomCode() (string, error) {
	const chars = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789"
	code := make([]byte, 6)
	for i := range code {
		n, err := rand.Int(rand.Reader, big.NewInt(int64(len(chars))))
		if err != nil {
			return "", err
		}
		code[i] = chars[n.Int64()]
	}
	return string(code), nil
}

type PublicRoom struct {
	ID          string `json:"id"`
	Code        string `json:"code"`
	Name        string `json:"name"`
	HostName    string `json:"hostName"`
	Status      string `json:"status"`
	PlayerCount int    `json:"playerCount"`
	MaxPlayers  int    `json:"maxPlayers"`
}

func ListPublicRooms(db *sql.DB) ([]PublicRoom, error) {
	rows, err := db.Query(`
		SELECT r.id, r.code, r.name, u.display_name, r.status, r.max_players,
		       (SELECT COUNT(*) FROM room_members rm WHERE rm.room_id = r.id) AS player_count
		FROM rooms r
		JOIN users u ON u.id = r.host_id
		WHERE r.is_public = 1 AND r.status = 'waiting'
		ORDER BY r.created_at DESC
	`)
	if err != nil {
		return nil, err
	}
	defer rows.Close()

	var rooms []PublicRoom
	for rows.Next() {
		var room PublicRoom
		if err := rows.Scan(&room.ID, &room.Code, &room.Name, &room.HostName, &room.Status, &room.MaxPlayers, &room.PlayerCount); err != nil {
			return nil, err
		}
		rooms = append(rooms, room)
	}
	return rooms, rows.Err()
}

func NotifyRoomsUpdate(db *sql.DB, hub *Hub) {
	rooms, err := ListPublicRooms(db)
	if err != nil {
		return
	}
	if rooms == nil {
		rooms = []PublicRoom{}
	}
	hub.BroadcastLobby("lobby:rooms_update", map[string]interface{}{
		"rooms":        rooms,
		"onlineCount":  hub.OnlineCount(),
	})
}
