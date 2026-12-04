package database

import (
	"file_management_tcc/database/migrations"
	"file_management_tcc/models"
	"path/filepath"
	"testing"

	"golang.org/x/crypto/bcrypt"
	"gorm.io/driver/sqlite"
	"gorm.io/gorm"
)

func openSeedTestDB(t *testing.T) *gorm.DB {
	t.Helper()
	dbPath := filepath.Join(t.TempDir(), "seed_test.sqlite")
	db, err := gorm.Open(sqlite.Open(dbPath), &gorm.Config{})
	if err != nil {
		t.Fatalf("erro ao abrir SQLite de teste: %v", err)
	}
	if err := migrations.RunMigrations(db); err != nil {
		t.Fatalf("erro nas migrações: %v", err)
	}
	return db
}

func TestEnsureDefaultUserCreatesAndSyncsPassword(t *testing.T) {
	db := openSeedTestDB(t)

	t.Setenv("APP_DEFAULT_EMAIL", "user@gmail.com")
	t.Setenv("APP_DEFAULT_PASSWORD", "my_fav_server")
	t.Setenv("APP_DEFAULT_APELIDO", "Carioca")

	if err := EnsureDefaultUser(db); err != nil {
		t.Fatalf("primeiro seed falhou: %v", err)
	}

	// Running a second time must be idempotent.
	if err := EnsureDefaultUser(db); err != nil {
		t.Fatalf("segundo seed falhou: %v", err)
	}

	var count int64
	db.Model(&models.Usuario{}).Where("email = ?", "user@gmail.com").Count(&count)
	if count != 1 {
		t.Fatalf("esperava exatamente 1 usuário, encontrou %d", count)
	}

	var user models.Usuario
	if err := db.Where("email = ?", "user@gmail.com").First(&user).Error; err != nil {
		t.Fatalf("erro ao buscar usuário criado: %v", err)
	}
	if user.Apelido != "Carioca" {
		t.Errorf("esperava apelido 'Carioca', recebeu %q", user.Apelido)
	}
	if err := bcrypt.CompareHashAndPassword([]byte(user.Senha), []byte("my_fav_server")); err != nil {
		t.Errorf("senha gravada não confere com a inicial: %v", err)
	}

	// Updating password in env updates the stored hash.
	t.Setenv("APP_DEFAULT_PASSWORD", "nova_senha_forte")
	if err := EnsureDefaultUser(db); err != nil {
		t.Fatalf("seed após troca de senha falhou: %v", err)
	}

	if err := db.Where("email = ?", "user@gmail.com").First(&user).Error; err != nil {
		t.Fatalf("erro ao recarregar usuário: %v", err)
	}
	if err := bcrypt.CompareHashAndPassword([]byte(user.Senha), []byte("nova_senha_forte")); err != nil {
		t.Errorf("senha atualizada não confere: %v", err)
	}
}
