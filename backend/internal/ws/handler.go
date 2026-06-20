package ws

import (
	"encoding/json"
	"net/http"
	"strings"
	"time"

	"boop-shoot/internal/auth"
	"boop-shoot/internal/lobby"

	"github.com/gorilla/websocket"
)

var upgrader = websocket.Upgrader{
	CheckOrigin: func(r *http.Request) bool { return true },
}

type Handler struct {
	auth *auth.Service
	hub  *lobby.Hub
}

func NewHandler(authSvc *auth.Service, hub *lobby.Hub) *Handler {
	return &Handler{auth: authSvc, hub: hub}
}

func (h *Handler) authenticate(r *http.Request) (*auth.Claims, error) {
	token := r.URL.Query().Get("token")
	if token == "" {
		authHeader := r.Header.Get("Authorization")
		if strings.HasPrefix(authHeader, "Bearer ") {
			token = strings.TrimPrefix(authHeader, "Bearer ")
		}
	}
	if token == "" {
		return nil, auth.ErrInvalidCredentials
	}
	return h.auth.ParseToken(token)
}

func (h *Handler) ServeLobby(w http.ResponseWriter, r *http.Request) {
	claims, err := h.authenticate(r)
	if err != nil {
		http.Error(w, "unauthorized", http.StatusUnauthorized)
		return
	}

	conn, err := upgrader.Upgrade(w, r, nil)
	if err != nil {
		return
	}

	lc := &lobby.Conn{UserID: claims.UserID, Send: make(chan []byte, 64)}
	h.hub.RegisterLobby(lc)

	// push initial lobby state handled by caller via NotifyRoomsUpdate if db available

	go h.writePump(conn, lc)
	h.readPumpLobby(conn, lc)
}

func (h *Handler) ServeRoom(w http.ResponseWriter, r *http.Request, roomID string) {
	claims, err := h.authenticate(r)
	if err != nil {
		http.Error(w, "unauthorized", http.StatusUnauthorized)
		return
	}

	conn, err := upgrader.Upgrade(w, r, nil)
	if err != nil {
		return
	}

	lc := &lobby.Conn{UserID: claims.UserID, Send: make(chan []byte, 64)}
	h.hub.RegisterRoom(roomID, lc)

	go h.writePump(conn, lc)
	h.readPumpRoom(conn, lc, roomID)
}

func (h *Handler) writePump(wsConn *websocket.Conn, lc *lobby.Conn) {
	ticker := time.NewTicker(30 * time.Second)
	defer func() {
		ticker.Stop()
		wsConn.Close()
	}()
	for {
		select {
		case msg, ok := <-lc.Send:
			if !ok {
				_ = wsConn.WriteMessage(websocket.CloseMessage, []byte{})
				return
			}
			if err := wsConn.WriteMessage(websocket.TextMessage, msg); err != nil {
				return
			}
		case <-ticker.C:
			if err := wsConn.WriteMessage(websocket.PingMessage, nil); err != nil {
				return
			}
		}
	}
}

func (h *Handler) readPumpLobby(wsConn *websocket.Conn, lc *lobby.Conn) {
	defer func() {
		h.hub.UnregisterLobby(lc)
		close(lc.Send)
		wsConn.Close()
	}()
	wsConn.SetReadLimit(4096)
	_ = wsConn.SetReadDeadline(time.Now().Add(60 * time.Second))
	wsConn.SetPongHandler(func(string) error {
		_ = wsConn.SetReadDeadline(time.Now().Add(60 * time.Second))
		return nil
	})
	for {
		if _, _, err := wsConn.ReadMessage(); err != nil {
			break
		}
	}
}

func (h *Handler) readPumpRoom(wsConn *websocket.Conn, lc *lobby.Conn, roomID string) {
	defer func() {
		h.hub.UnregisterRoom(roomID, lc)
		close(lc.Send)
		wsConn.Close()
	}()
	wsConn.SetReadLimit(4096)
	_ = wsConn.SetReadDeadline(time.Now().Add(60 * time.Second))
	wsConn.SetPongHandler(func(string) error {
		_ = wsConn.SetReadDeadline(time.Now().Add(60 * time.Second))
		return nil
	})
	for {
		_, data, err := wsConn.ReadMessage()
		if err != nil {
			break
		}
		var msg map[string]interface{}
		if err := json.Unmarshal(data, &msg); err != nil {
			continue
		}
		msgType, _ := msg["type"].(string)
		switch msgType {
		case "pos", "shoot":
			msg["userId"] = lc.UserID
			out, _ := json.Marshal(msg)
			h.hub.BroadcastRoomRaw(roomID, out, lc.UserID)
		}
	}
}
