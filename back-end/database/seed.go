package database

import (
	"errors"
	"file_management_tcc/models"
	"log"
	"os"
	"strings"

	"golang.org/x/crypto/bcrypt"
	"gorm.io/gorm"
)

// EnsureDefaultUser creates or updates the single configured account using
// APP_DEFAULT_EMAIL, APP_DEFAULT_PASSWORD, and optional APP_DEFAULT_APELIDO.
func EnsureDefaultUser(db *gorm.DB) error {
	if db == nil {
		return errors.New("database connection is nil")
	}

	email := strings.TrimSpace(os.Getenv("APP_DEFAULT_EMAIL"))
	if email == "" {
		email = "admin@local"
	}

	password := os.Getenv("APP_DEFAULT_PASSWORD")
	if password == "" {
		password = "admin123"
	}

	apelido := strings.TrimSpace(os.Getenv("APP_DEFAULT_APELIDO"))
	if apelido == "" {
		apelido = "admin"
	}

	var existing models.Usuario
	err := db.Where("email = ?", email).First(&existing).Error
	if errors.Is(err, gorm.ErrRecordNotFound) {
		usuario := models.Usuario{
			Apelido: apelido,
			Email:   email,
			Senha:   password,
		}
		if err := usuario.HashPassword(); err != nil {
			return err
		}
		if err := db.Create(&usuario).Error; err != nil {
			return err
		}
		log.Printf("Usuário padrão criado para %s", email)
		return nil
	}
	if err != nil {
		return err
	}

	// Keep the password synced with APP_DEFAULT_PASSWORD when changed in .env.
	if err := bcrypt.CompareHashAndPassword([]byte(existing.Senha), []byte(password)); err != nil {
		existing.Senha = password
		if err := existing.HashPassword(); err != nil {
			return err
		}
		if err := db.Model(&existing).Update("senha", existing.Senha).Error; err != nil {
			return err
		}
		log.Printf("Senha do usuário padrão atualizada para %s", email)
	}

	return nil
}
