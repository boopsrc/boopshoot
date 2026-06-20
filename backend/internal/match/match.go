package match

import (
	"database/sql"
	"sync"
	"time"

	"boop-shoot/internal/lobby"
)

const (
	MatchDuration = 3 * time.Minute
	KillsToWin    = 10
)

type Manager struct {
	mu      sync.Mutex
	timers  map[string]*time.Timer
	db      *sql.DB
	hub     *lobby.Hub
	onEndFn func(roomID string)
}

func NewManager(db *sql.DB, hub *lobby.Hub) *Manager {
	return &Manager{
		timers: make(map[string]*time.Timer),
		db:     db,
		hub:    hub,
	}
}

func (m *Manager) SetOnEnd(fn func(roomID string)) {
	m.onEndFn = fn
}

func (m *Manager) StartTimer(roomID string) {
	m.mu.Lock()
	defer m.mu.Unlock()

	if t, ok := m.timers[roomID]; ok {
		t.Stop()
	}

	m.timers[roomID] = time.AfterFunc(MatchDuration, func() {
		m.FinishMatch(roomID, "")
	})
}

func (m *Manager) CancelTimer(roomID string) {
	m.mu.Lock()
	defer m.mu.Unlock()
	if t, ok := m.timers[roomID]; ok {
		t.Stop()
		delete(m.timers, roomID)
	}
}

func (m *Manager) FinishMatch(roomID, winnerID string) {
	m.CancelTimer(roomID)

	if winnerID == "" {
		winnerID = m.topScorer(roomID)
	}

	_, _ = m.db.Exec(`UPDATE rooms SET status = 'finished', winner_id = ? WHERE id = ?`, nullIfEmpty(winnerID), roomID)
	m.applyGlobalStats(roomID)

	scores := m.getScores(roomID)
	m.hub.BroadcastRoomAll(roomID, "room:match_end", map[string]interface{}{
		"winnerId": winnerID,
		"scores":   scores,
	})
	m.hub.BroadcastRoomAll(roomID, "room:status_changed", map[string]string{"status": "finished"})

	if m.onEndFn != nil {
		m.onEndFn(roomID)
	}
	lobby.NotifyRoomsUpdate(m.db, m.hub)
}

func (m *Manager) CheckWinCondition(roomID, killerID string) bool {
	var kills int
	err := m.db.QueryRow(`SELECT kills FROM leaderboard_entries WHERE room_id = ? AND user_id = ?`, roomID, killerID).Scan(&kills)
	if err != nil || kills < KillsToWin {
		return false
	}
	m.FinishMatch(roomID, killerID)
	return true
}

func (m *Manager) topScorer(roomID string) string {
	var userID string
	err := m.db.QueryRow(`
		SELECT user_id FROM leaderboard_entries
		WHERE room_id = ?
		ORDER BY kills DESC, deaths ASC
		LIMIT 1
	`, roomID).Scan(&userID)
	if err != nil {
		return ""
	}
	return userID
}

func (m *Manager) getScores(roomID string) []map[string]interface{} {
	rows, err := m.db.Query(`
		SELECT le.user_id, u.display_name, u.neon_color, le.kills, le.deaths
		FROM leaderboard_entries le
		JOIN users u ON u.id = le.user_id
		WHERE le.room_id = ?
		ORDER BY le.kills DESC
	`, roomID)
	if err != nil {
		return nil
	}
	defer rows.Close()

	var scores []map[string]interface{}
	for rows.Next() {
		var userID, displayName, neonColor string
		var kills, deaths int
		if err := rows.Scan(&userID, &displayName, &neonColor, &kills, &deaths); err != nil {
			continue
		}
		scores = append(scores, map[string]interface{}{
			"userId":      userID,
			"displayName": displayName,
			"neonColor":   neonColor,
			"kills":       kills,
			"deaths":      deaths,
		})
	}
	return scores
}

func (m *Manager) applyGlobalStats(roomID string) {
	rows, err := m.db.Query(`SELECT user_id, kills, deaths FROM leaderboard_entries WHERE room_id = ?`, roomID)
	if err != nil {
		return
	}
	defer rows.Close()
	for rows.Next() {
		var userID string
		var kills, deaths int
		if err := rows.Scan(&userID, &kills, &deaths); err != nil {
			continue
		}
		_, _ = m.db.Exec(`UPDATE users SET total_kills = total_kills + ?, total_deaths = total_deaths + ? WHERE id = ?`, kills, deaths, userID)
	}
}

func nullIfEmpty(s string) interface{} {
	if s == "" {
		return nil
	}
	return s
}
