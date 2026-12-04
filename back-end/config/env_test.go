package config

import (
	"os"
	"path/filepath"
	"testing"
)

func TestLoadEnvParsesValuesWithoutOverwritingOS(t *testing.T) {
	dir := t.TempDir()
	envPath := filepath.Join(dir, ".env")
	content := `
# Comentário
APP_DEFAULT_EMAIL=user@gmail.com
APP_DEFAULT_PASSWORD = "my_fav_server"
export JWT_SECRET='my_secret_key'
PORT=8081
EXISTING_VAR=from_file
`
	if err := os.WriteFile(envPath, []byte(content), 0600); err != nil {
		t.Fatalf("erro ao criar .env temporário: %v", err)
	}

	t.Setenv("EXISTING_VAR", "from_os")
	for _, k := range []string{"APP_DEFAULT_EMAIL", "APP_DEFAULT_PASSWORD", "JWT_SECRET", "PORT"} {
		prev, had := os.LookupEnv(k)
		_ = os.Unsetenv(k)
		kCopy, prevCopy, hadCopy := k, prev, had
		t.Cleanup(func() {
			if hadCopy {
				_ = os.Setenv(kCopy, prevCopy)
			} else {
				_ = os.Unsetenv(kCopy)
			}
		})
	}

	if err := LoadEnv(envPath); err != nil {
		t.Fatalf("LoadEnv falhou: %v", err)
	}

	checks := map[string]string{
		"APP_DEFAULT_EMAIL":    "user@gmail.com",
		"APP_DEFAULT_PASSWORD": "my_fav_server",
		"JWT_SECRET":           "my_secret_key",
		"PORT":                 "8081",
		"EXISTING_VAR":         "from_os",
	}

	for key, want := range checks {
		if got := os.Getenv(key); got != want {
			t.Errorf("%s: esperava %q, recebeu %q", key, want, got)
		}
	}
}

func TestLoadEnvIgnoresMissingFiles(t *testing.T) {
	if err := LoadEnv(filepath.Join(t.TempDir(), "missing.env")); err != nil {
		t.Fatalf("LoadEnv não deveria falhar para arquivo inexistente: %v", err)
	}
}
