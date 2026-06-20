package config

import (
	"os"
	"strconv"
)

type Config struct {
	Port       int
	DBPath     string
	JWTSecret  string
	ClientDist string
}

func Load() Config {
	port := 9001
	if v := os.Getenv("PORT"); v != "" {
		if p, err := strconv.Atoi(v); err == nil {
			port = p
		}
	}

	dbPath := "./data/boop.db"
	if v := os.Getenv("DB_PATH"); v != "" {
		dbPath = v
	}

	jwtSecret := os.Getenv("JWT_SECRET")
	if jwtSecret == "" {
		jwtSecret = "dev-secret-change-in-production"
	}

	clientDist := os.Getenv("CLIENT_DIST")
	if clientDist == "" {
		clientDist = "../client/dist"
	}

	return Config{
		Port:       port,
		DBPath:     dbPath,
		JWTSecret:  jwtSecret,
		ClientDist: clientDist,
	}
}
