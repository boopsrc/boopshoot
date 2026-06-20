package api

import (
	"context"
	"database/sql"
	"encoding/json"
	"errors"
	"net/http"
	"strings"
	"sync"
	"time"

	"boop-shoot/internal/auth"
	"boop-shoot/internal/lobby"
	"boop-shoot/internal/match"

	"github.com/go-chi/chi/v5"
	"github.com/google/uuid"
)

type Server struct {
	DB          *sql.DB
	Auth        *auth.Service
	Hub         *lobby.Hub
	Match       *match.Manager
	killLimiter sync.Map
}

type userProfile struct {
	ID          string `json:"id"`
	Username    string `json:"username"`
	DisplayName string `json:"displayName"`
	NeonColor   string `json:"neonColor"`
	TotalKills  int    `json:"totalKills"`
	TotalDeaths int    `json:"totalDeaths"`
}

type authResponse struct {
	Token string      `json:"token"`
	User  userProfile `json:"user"`
}

func writeJSON(w http.ResponseWriter, status int, v interface{}) {
	w.Header().Set("Content-Type", "application/json")
	w.WriteHeader(status)
	_ = json.NewEncoder(w).Encode(v)
}

func writeError(w http.ResponseWriter, status int, msg string) {
	writeJSON(w, status, map[string]string{"error": msg})
}

func registerValidationMessage(field string) string {
	switch field {
	case "username":
		return "Usuário inválido: use 3–20 caracteres (letras, números ou _)"
	case "password":
		return "Senha deve ter no mínimo 6 caracteres"
	case "displayName":
		return "Nome de exibição deve ter entre 2 e 16 caracteres"
	default:
		return "Dados inválidos"
	}
}

func (s *Server) userFromClaims(ctx context.Context) (*userProfile, error) {
	claims, ok := ctx.Value(claimsKey).(*auth.Claims)
	if !ok || claims == nil {
		return nil, auth.ErrInvalidCredentials
	}
	return s.loadUser(claims.UserID)
}

func (s *Server) loadUser(userID string) (*userProfile, error) {
	var u userProfile
	err := s.DB.QueryRow(`
		SELECT id, username, display_name, neon_color, total_kills, total_deaths
		FROM users WHERE id = ?
	`, userID).Scan(&u.ID, &u.Username, &u.DisplayName, &u.NeonColor, &u.TotalKills, &u.TotalDeaths)
	if err != nil {
		return nil, err
	}
	return &u, nil
}

func (s *Server) Register(w http.ResponseWriter, r *http.Request) {
	var req struct {
		Username    string `json:"username"`
		Password    string `json:"password"`
		DisplayName string `json:"displayName"`
	}
	if err := json.NewDecoder(r.Body).Decode(&req); err != nil {
		writeError(w, http.StatusBadRequest, "Corpo da requisição inválido")
		return
	}

	req.Username = strings.TrimSpace(req.Username)
	req.Password = strings.TrimSpace(req.Password)
	req.DisplayName = strings.TrimSpace(req.DisplayName)

	field, err := auth.ValidateRegisterReason(req.Username, req.Password, req.DisplayName)
	if err != nil {
		msg := registerValidationMessage(field)
		writeError(w, http.StatusBadRequest, msg)
		return
	}

	id := uuid.New().String()
	hash, err := s.Auth.HashPassword(req.Password)
	if err != nil {
		writeError(w, http.StatusInternalServerError, "server error")
		return
	}
	color := auth.NeonColorForUser(id)
	displayName := req.DisplayName

	_, err = s.DB.Exec(`
		INSERT INTO users (id, username, password_hash, display_name, neon_color)
		VALUES (?, ?, ?, ?, ?)
	`, id, req.Username, hash, displayName, color)
	if err != nil {
		if strings.Contains(err.Error(), "UNIQUE") {
			writeError(w, http.StatusConflict, "Usuário já existe")
			return
		}
		writeError(w, http.StatusInternalServerError, "server error")
		return
	}

	token, err := s.Auth.IssueToken(id, req.Username)
	if err != nil {
		writeError(w, http.StatusInternalServerError, "server error")
		return
	}

	writeJSON(w, http.StatusCreated, authResponse{
		Token: token,
		User: userProfile{
			ID: id, Username: req.Username, DisplayName: displayName,
			NeonColor: color, TotalKills: 0, TotalDeaths: 0,
		},
	})
}

func (s *Server) Login(w http.ResponseWriter, r *http.Request) {
	var req struct {
		Username string `json:"username"`
		Password string `json:"password"`
	}
	if err := json.NewDecoder(r.Body).Decode(&req); err != nil {
		writeError(w, http.StatusBadRequest, "invalid body")
		return
	}

	var id, hash, displayName, neonColor string
	var totalKills, totalDeaths int
	err := s.DB.QueryRow(`
		SELECT id, password_hash, display_name, neon_color, total_kills, total_deaths
		FROM users WHERE username = ?
	`, req.Username).Scan(&id, &hash, &displayName, &neonColor, &totalKills, &totalDeaths)
	if err != nil || !s.Auth.CheckPassword(hash, req.Password) {
		writeError(w, http.StatusUnauthorized, "invalid credentials")
		return
	}

	token, err := s.Auth.IssueToken(id, req.Username)
	if err != nil {
		writeError(w, http.StatusInternalServerError, "server error")
		return
	}

	writeJSON(w, http.StatusOK, authResponse{
		Token: token,
		User: userProfile{
			ID: id, Username: req.Username, DisplayName: displayName,
			NeonColor: neonColor, TotalKills: totalKills, TotalDeaths: totalDeaths,
		},
	})
}

func (s *Server) Me(w http.ResponseWriter, r *http.Request) {
	user, err := s.userFromClaims(r.Context())
	if err != nil {
		writeError(w, http.StatusUnauthorized, "unauthorized")
		return
	}
	writeJSON(w, http.StatusOK, user)
}

func (s *Server) ListRooms(w http.ResponseWriter, r *http.Request) {
	rooms, err := lobby.ListPublicRooms(s.DB)
	if err != nil {
		writeError(w, http.StatusInternalServerError, "server error")
		return
	}
	if rooms == nil {
		rooms = []lobby.PublicRoom{}
	}
	writeJSON(w, http.StatusOK, map[string]interface{}{"rooms": rooms})
}

func (s *Server) CreateRoom(w http.ResponseWriter, r *http.Request) {
	user, err := s.userFromClaims(r.Context())
	if err != nil {
		writeError(w, http.StatusUnauthorized, "unauthorized")
		return
	}

	var req struct {
		Name       string `json:"name"`
		IsPublic   bool   `json:"isPublic"`
		MaxPlayers int    `json:"maxPlayers"`
	}
	if err := json.NewDecoder(r.Body).Decode(&req); err != nil {
		writeError(w, http.StatusBadRequest, "invalid body")
		return
	}
	if strings.TrimSpace(req.Name) == "" {
		req.Name = "Sala Neon"
	}
	if req.MaxPlayers < 2 || req.MaxPlayers > 8 {
		req.MaxPlayers = 8
	}

	code, err := lobby.GenerateRoomCode()
	if err != nil {
		writeError(w, http.StatusInternalServerError, "server error")
		return
	}

	roomID := uuid.New().String()
	isPublic := 0
	if req.IsPublic {
		isPublic = 1
	}

	tx, err := s.DB.Begin()
	if err != nil {
		writeError(w, http.StatusInternalServerError, "server error")
		return
	}
	defer tx.Rollback()

	_, err = tx.Exec(`
		INSERT INTO rooms (id, code, name, host_id, is_public, max_players)
		VALUES (?, ?, ?, ?, ?, ?)
	`, roomID, code, req.Name, user.ID, isPublic, req.MaxPlayers)
	if err != nil {
		writeError(w, http.StatusInternalServerError, "server error")
		return
	}
	_, err = tx.Exec(`INSERT INTO room_members (room_id, user_id) VALUES (?, ?)`, roomID, user.ID)
	if err != nil {
		writeError(w, http.StatusInternalServerError, "server error")
		return
	}
	_, err = tx.Exec(`INSERT INTO leaderboard_entries (room_id, user_id) VALUES (?, ?)`, roomID, user.ID)
	if err != nil {
		writeError(w, http.StatusInternalServerError, "server error")
		return
	}
	if err := tx.Commit(); err != nil {
		writeError(w, http.StatusInternalServerError, "server error")
		return
	}

	lobby.NotifyRoomsUpdate(s.DB, s.Hub)
	room, _ := s.getRoomDetail(roomID)
	writeJSON(w, http.StatusCreated, room)
}

func (s *Server) JoinRoom(w http.ResponseWriter, r *http.Request) {
	user, err := s.userFromClaims(r.Context())
	if err != nil {
		writeError(w, http.StatusUnauthorized, "unauthorized")
		return
	}

	var req struct {
		Code string `json:"code"`
	}
	if err := json.NewDecoder(r.Body).Decode(&req); err != nil {
		writeError(w, http.StatusBadRequest, "invalid body")
		return
	}
	code := strings.ToUpper(strings.TrimSpace(req.Code))

	var roomID, status string
	var maxPlayers int
	err = s.DB.QueryRow(`SELECT id, status, max_players FROM rooms WHERE code = ?`, code).Scan(&roomID, &status, &maxPlayers)
	if err != nil {
		writeError(w, http.StatusNotFound, "room not found")
		return
	}
	if status != "waiting" {
		writeError(w, http.StatusConflict, "room not accepting players")
		return
	}

	var count int
	_ = s.DB.QueryRow(`SELECT COUNT(*) FROM room_members WHERE room_id = ?`, roomID).Scan(&count)
	if count >= maxPlayers {
		writeError(w, http.StatusConflict, "room full")
		return
	}

	var exists int
	_ = s.DB.QueryRow(`SELECT COUNT(*) FROM room_members WHERE room_id = ? AND user_id = ?`, roomID, user.ID).Scan(&exists)
	if exists == 0 {
		_, _ = s.DB.Exec(`INSERT INTO room_members (room_id, user_id) VALUES (?, ?)`, roomID, user.ID)
		_, _ = s.DB.Exec(`INSERT OR IGNORE INTO leaderboard_entries (room_id, user_id) VALUES (?, ?)`, roomID, user.ID)
	}

	s.Hub.BroadcastRoomAll(roomID, "room:member_joined", map[string]interface{}{
		"userId":      user.ID,
		"displayName": user.DisplayName,
		"neonColor":   user.NeonColor,
	})
	lobby.NotifyRoomsUpdate(s.DB, s.Hub)

	room, _ := s.getRoomDetail(roomID)
	writeJSON(w, http.StatusOK, room)
}

func (s *Server) LeaveRoom(w http.ResponseWriter, r *http.Request) {
	user, err := s.userFromClaims(r.Context())
	if err != nil {
		writeError(w, http.StatusUnauthorized, "unauthorized")
		return
	}
	roomID := chi.URLParam(r, "id")
	if err := s.removeMember(roomID, user.ID); err != nil {
		writeError(w, http.StatusBadRequest, err.Error())
		return
	}
	writeJSON(w, http.StatusOK, map[string]string{"status": "ok"})
}

func (s *Server) ToggleReady(w http.ResponseWriter, r *http.Request) {
	user, err := s.userFromClaims(r.Context())
	if err != nil {
		writeError(w, http.StatusUnauthorized, "unauthorized")
		return
	}
	roomID := chi.URLParam(r, "id")

	var isReady int
	err = s.DB.QueryRow(`SELECT is_ready FROM room_members WHERE room_id = ? AND user_id = ?`, roomID, user.ID).Scan(&isReady)
	if err != nil {
		writeError(w, http.StatusNotFound, "not in room")
		return
	}
	newReady := 1 - isReady
	_, _ = s.DB.Exec(`UPDATE room_members SET is_ready = ? WHERE room_id = ? AND user_id = ?`, newReady, roomID, user.ID)

	s.Hub.BroadcastRoomAll(roomID, "room:ready_changed", map[string]interface{}{
		"userId":  user.ID,
		"isReady": newReady == 1,
	})
	writeJSON(w, http.StatusOK, map[string]bool{"isReady": newReady == 1})
}

func (s *Server) StartRoom(w http.ResponseWriter, r *http.Request) {
	user, err := s.userFromClaims(r.Context())
	if err != nil {
		writeError(w, http.StatusUnauthorized, "unauthorized")
		return
	}
	roomID := chi.URLParam(r, "id")

	var hostID, status string
	err = s.DB.QueryRow(`SELECT host_id, status FROM rooms WHERE id = ?`, roomID).Scan(&hostID, &status)
	if err != nil {
		writeError(w, http.StatusNotFound, "room not found")
		return
	}
	if hostID != user.ID {
		writeError(w, http.StatusForbidden, "only host can start")
		return
	}
	if status != "waiting" {
		writeError(w, http.StatusConflict, "room already started")
		return
	}

	var memberCount, readyCount int
	_ = s.DB.QueryRow(`SELECT COUNT(*) FROM room_members WHERE room_id = ?`, roomID).Scan(&memberCount)
	_ = s.DB.QueryRow(`SELECT COUNT(*) FROM room_members WHERE room_id = ? AND is_ready = 1`, roomID).Scan(&readyCount)
	if memberCount < 2 || readyCount < 2 {
		writeError(w, http.StatusConflict, "need at least 2 ready players")
		return
	}

	now := time.Now().UTC()
	endsAt := now.Add(match.MatchDuration)
	_, _ = s.DB.Exec(`
		UPDATE rooms SET status = 'playing', started_at = ?, ends_at = ?
		WHERE id = ?
	`, now.Format(time.RFC3339), endsAt.Format(time.RFC3339), roomID)
	_, _ = s.DB.Exec(`UPDATE room_members SET is_ready = 0 WHERE room_id = ?`, roomID)

	s.Match.StartTimer(roomID)
	s.Hub.BroadcastRoomAll(roomID, "room:status_changed", map[string]interface{}{
		"status": "playing",
		"endsAt": endsAt.Format(time.RFC3339),
	})
	lobby.NotifyRoomsUpdate(s.DB, s.Hub)

	room, _ := s.getRoomDetail(roomID)
	writeJSON(w, http.StatusOK, room)
}

func (s *Server) RecordKill(w http.ResponseWriter, r *http.Request) {
	user, err := s.userFromClaims(r.Context())
	if err != nil {
		writeError(w, http.StatusUnauthorized, "unauthorized")
		return
	}
	roomID := chi.URLParam(r, "id")

	var req struct {
		VictimID string `json:"victimId"`
	}
	if err := json.NewDecoder(r.Body).Decode(&req); err != nil || req.VictimID == "" {
		writeError(w, http.StatusBadRequest, "invalid body")
		return
	}

	if !s.allowKill(user.ID) {
		writeError(w, http.StatusTooManyRequests, "rate limited")
		return
	}

	var status string
	err = s.DB.QueryRow(`SELECT status FROM rooms WHERE id = ?`, roomID).Scan(&status)
	if err != nil || status != "playing" {
		writeError(w, http.StatusConflict, "match not active")
		return
	}

	var killerInRoom, victimInRoom int
	_ = s.DB.QueryRow(`SELECT COUNT(*) FROM room_members WHERE room_id = ? AND user_id = ?`, roomID, user.ID).Scan(&killerInRoom)
	_ = s.DB.QueryRow(`SELECT COUNT(*) FROM room_members WHERE room_id = ? AND user_id = ?`, roomID, req.VictimID).Scan(&victimInRoom)
	if killerInRoom == 0 || victimInRoom == 0 {
		writeError(w, http.StatusBadRequest, "invalid players")
		return
	}

	_, _ = s.DB.Exec(`UPDATE leaderboard_entries SET kills = kills + 1 WHERE room_id = ? AND user_id = ?`, roomID, user.ID)
	_, _ = s.DB.Exec(`UPDATE leaderboard_entries SET deaths = deaths + 1 WHERE room_id = ? AND user_id = ?`, roomID, req.VictimID)

	scores := s.getLeaderboard(roomID)
	s.Hub.BroadcastRoomAll(roomID, "room:leaderboard_update", map[string]interface{}{"scores": scores})

	if s.Match.CheckWinCondition(roomID, user.ID) {
		writeJSON(w, http.StatusOK, map[string]string{"status": "match_finished"})
		return
	}
	writeJSON(w, http.StatusOK, map[string]string{"status": "ok"})
}

func (s *Server) GetRoom(w http.ResponseWriter, r *http.Request) {
	roomID := chi.URLParam(r, "id")
	room, err := s.getRoomDetail(roomID)
	if err != nil {
		writeError(w, http.StatusNotFound, "room not found")
		return
	}
	writeJSON(w, http.StatusOK, room)
}

func (s *Server) allowKill(killerID string) bool {
	now := time.Now()
	if v, ok := s.killLimiter.Load(killerID); ok {
		if last, ok := v.(time.Time); ok && now.Sub(last) < time.Second {
			return false
		}
	}
	s.killLimiter.Store(killerID, now)
	return true
}

func (s *Server) removeMember(roomID, userID string) error {
	var hostID string
	err := s.DB.QueryRow(`SELECT host_id FROM rooms WHERE id = ?`, roomID).Scan(&hostID)
	if err != nil {
		return errors.New("room not found")
	}

	_, _ = s.DB.Exec(`DELETE FROM room_members WHERE room_id = ? AND user_id = ?`, roomID, userID)
	s.Hub.BroadcastRoomAll(roomID, "room:member_left", map[string]string{"userId": userID})
	lobby.NotifyRoomsUpdate(s.DB, s.Hub)

	var count int
	_ = s.DB.QueryRow(`SELECT COUNT(*) FROM room_members WHERE room_id = ?`, roomID).Scan(&count)
	if count == 0 {
		s.Match.CancelTimer(roomID)
		_, _ = s.DB.Exec(`DELETE FROM rooms WHERE id = ?`, roomID)
		return nil
	}

	if hostID == userID {
		var newHost string
		_ = s.DB.QueryRow(`SELECT user_id FROM room_members WHERE room_id = ? ORDER BY joined_at ASC LIMIT 1`, roomID).Scan(&newHost)
		_, _ = s.DB.Exec(`UPDATE rooms SET host_id = ? WHERE id = ?`, newHost, roomID)
	}
	return nil
}

type roomMember struct {
	UserID      string `json:"userId"`
	DisplayName string `json:"displayName"`
	NeonColor   string `json:"neonColor"`
	IsReady     bool   `json:"isReady"`
	Kills       int    `json:"kills"`
	Deaths      int    `json:"deaths"`
}

type roomDetail struct {
	ID         string       `json:"id"`
	Code       string       `json:"code"`
	Name       string       `json:"name"`
	HostID     string       `json:"hostId"`
	Status     string       `json:"status"`
	IsPublic   bool         `json:"isPublic"`
	MaxPlayers int          `json:"maxPlayers"`
	StartedAt  *string      `json:"startedAt,omitempty"`
	EndsAt     *string      `json:"endsAt,omitempty"`
	WinnerID   *string      `json:"winnerId,omitempty"`
	Members    []roomMember `json:"members"`
}

func (s *Server) getRoomDetail(roomID string) (*roomDetail, error) {
	var room roomDetail
	var isPublic int
	var startedAt, endsAt, winnerID sql.NullString
	err := s.DB.QueryRow(`
		SELECT id, code, name, host_id, status, is_public, max_players, started_at, ends_at, winner_id
		FROM rooms WHERE id = ?
	`, roomID).Scan(&room.ID, &room.Code, &room.Name, &room.HostID, &room.Status, &isPublic, &room.MaxPlayers, &startedAt, &endsAt, &winnerID)
	if err != nil {
		return nil, err
	}
	room.IsPublic = isPublic == 1
	if startedAt.Valid {
		v := startedAt.String
		room.StartedAt = &v
	}
	if endsAt.Valid {
		v := endsAt.String
		room.EndsAt = &v
	}
	if winnerID.Valid {
		v := winnerID.String
		room.WinnerID = &v
	}

	rows, err := s.DB.Query(`
		SELECT rm.user_id, u.display_name, u.neon_color, rm.is_ready,
		       COALESCE(le.kills, 0), COALESCE(le.deaths, 0)
		FROM room_members rm
		JOIN users u ON u.id = rm.user_id
		LEFT JOIN leaderboard_entries le ON le.room_id = rm.room_id AND le.user_id = rm.user_id
		WHERE rm.room_id = ?
		ORDER BY rm.joined_at ASC
	`, roomID)
	if err != nil {
		return nil, err
	}
	defer rows.Close()

	for rows.Next() {
		var m roomMember
		var ready int
		if err := rows.Scan(&m.UserID, &m.DisplayName, &m.NeonColor, &ready, &m.Kills, &m.Deaths); err != nil {
			continue
		}
		m.IsReady = ready == 1
		room.Members = append(room.Members, m)
	}
	return &room, nil
}

func (s *Server) getLeaderboard(roomID string) []roomMember {
	rows, err := s.DB.Query(`
		SELECT le.user_id, u.display_name, u.neon_color, COALESCE(rm.is_ready, 0), le.kills, le.deaths
		FROM leaderboard_entries le
		JOIN users u ON u.id = le.user_id
		LEFT JOIN room_members rm ON rm.room_id = le.room_id AND rm.user_id = le.user_id
		WHERE le.room_id = ?
		ORDER BY le.kills DESC
	`, roomID)
	if err != nil {
		return nil
	}
	defer rows.Close()
	var scores []roomMember
	for rows.Next() {
		var m roomMember
		var ready int
		if err := rows.Scan(&m.UserID, &m.DisplayName, &m.NeonColor, &ready, &m.Kills, &m.Deaths); err != nil {
			continue
		}
		m.IsReady = ready == 1
		scores = append(scores, m)
	}
	return scores
}
