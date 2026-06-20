package main

import (
	"fmt"
	"log"
	"net/http"
	"os"
	"path/filepath"

	"boop-shoot/internal/api"
	"boop-shoot/internal/auth"
	"boop-shoot/internal/config"
	"boop-shoot/internal/db"
	"boop-shoot/internal/lobby"
	"boop-shoot/internal/match"
	"boop-shoot/internal/ws"

	"github.com/go-chi/chi/v5"
	"github.com/go-chi/chi/v5/middleware"
	"github.com/go-chi/cors"
)

func main() {
	cfg := config.Load()

	database, err := db.Open(cfg.DBPath)
	if err != nil {
		log.Fatalf("db open: %v", err)
	}
	defer database.Close()

	authSvc := auth.NewService(cfg.JWTSecret)
	hub := lobby.NewHub()
	matchMgr := match.NewManager(database, hub)

	server := &api.Server{
		DB:    database,
		Auth:  authSvc,
		Hub:   hub,
		Match: matchMgr,
	}

	wsHandler := ws.NewHandler(authSvc, hub)

	r := chi.NewRouter()
	r.Use(middleware.Logger)
	r.Use(middleware.Recoverer)
	r.Use(cors.Handler(cors.Options{
		AllowedOrigins:   []string{"*"},
		AllowedMethods:   []string{"GET", "POST", "PATCH", "OPTIONS"},
		AllowedHeaders:   []string{"Accept", "Authorization", "Content-Type"},
		AllowCredentials: false,
	}))

	r.Get("/health", func(w http.ResponseWriter, r *http.Request) {
		w.Header().Set("Content-Type", "application/json")
		_, _ = w.Write([]byte(`{"status":"ok"}`))
	})

	r.Route("/api", func(r chi.Router) {
		r.Post("/auth/register", server.Register)
		r.Post("/auth/login", server.Login)

		r.Group(func(r chi.Router) {
			r.Use(api.AuthMiddleware(authSvc))
			r.Get("/auth/me", server.Me)
			r.Get("/rooms", server.ListRooms)
			r.Post("/rooms", server.CreateRoom)
			r.Post("/rooms/join", server.JoinRoom)
			r.Get("/rooms/{id}", server.GetRoom)
			r.Post("/rooms/{id}/leave", server.LeaveRoom)
			r.Patch("/rooms/{id}/ready", server.ToggleReady)
			r.Post("/rooms/{id}/start", server.StartRoom)
			r.Post("/rooms/{id}/kill", server.RecordKill)
		})
	})

	r.Get("/ws/lobby", wsHandler.ServeLobby)
	r.Get("/ws/room/{id}", func(w http.ResponseWriter, r *http.Request) {
		wsHandler.ServeRoom(w, r, chi.URLParam(r, "id"))
	})

	distPath, _ := filepath.Abs(cfg.ClientDist)
	if info, err := os.Stat(distPath); err == nil && info.IsDir() {
		fileServer := http.FileServer(http.Dir(distPath))
		r.Get("/*", func(w http.ResponseWriter, r *http.Request) {
			path := filepath.Join(distPath, r.URL.Path)
			if _, err := os.Stat(path); os.IsNotExist(err) {
				http.ServeFile(w, r, filepath.Join(distPath, "index.html"))
				return
			}
			fileServer.ServeHTTP(w, r)
		})
		log.Printf("serving static files from %s", distPath)
	} else {
		log.Printf("client dist not found at %s — API only mode", distPath)
	}

	addr := fmt.Sprintf(":%d", cfg.Port)
	log.Printf("Boop Shoot server listening on %s", addr)
	if err := http.ListenAndServe(addr, r); err != nil {
		log.Fatal(err)
	}
}
