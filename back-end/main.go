package main

import (
	"file_management_tcc/config"
	"file_management_tcc/database"
	"file_management_tcc/server"
	"log"
)

func main() {
	if err := config.LoadEnv(); err != nil {
		log.Printf("Aviso ao carregar .env: %v", err)
	}

	db := database.Connect()
	if err := database.EnsureDefaultUser(db); err != nil {
		log.Fatal("Erro ao configurar usuário padrão: ", err)
	}

	server := server.NewServer()
	server.Run()
}
