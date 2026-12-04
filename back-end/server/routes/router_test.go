package routes

import (
	"net/http"
	"net/http/httptest"
	"os"
	"path/filepath"
	"strings"
	"testing"

	"github.com/gin-gonic/gin"
)

func TestFrontendSPAServing(t *testing.T) {
	gin.SetMode(gin.TestMode)

	distDir := t.TempDir()
	assetsDir := filepath.Join(distDir, "assets")
	if err := os.MkdirAll(assetsDir, 0755); err != nil {
		t.Fatalf("erro ao criar diretório de assets: %v", err)
	}

	indexHTML := "<!doctype html><html><title>MPS</title></html>"
	if err := os.WriteFile(filepath.Join(distDir, "index.html"), []byte(indexHTML), 0644); err != nil {
		t.Fatalf("erro ao criar index.html: %v", err)
	}
	if err := os.WriteFile(filepath.Join(assetsDir, "app.js"), []byte("console.log('mps');"), 0644); err != nil {
		t.Fatalf("erro ao criar app.js: %v", err)
	}

	t.Setenv("FRONTEND_DIST_DIR", distDir)
	router := ConfigRoutes(gin.New())

	t.Run("root serves index.html", func(t *testing.T) {
		req := httptest.NewRequest(http.MethodGet, "/", nil)
		w := httptest.NewRecorder()
		router.ServeHTTP(w, req)

		if w.Code != http.StatusOK {
			t.Fatalf("esperava 200, recebeu %d", w.Code)
		}
		if !strings.Contains(w.Body.String(), "<title>MPS</title>") {
			t.Fatalf("corpo inesperado: %s", w.Body.String())
		}
	})

	t.Run("spa route falls back to index.html", func(t *testing.T) {
		req := httptest.NewRequest(http.MethodGet, "/arquivos", nil)
		w := httptest.NewRecorder()
		router.ServeHTTP(w, req)

		if w.Code != http.StatusOK {
			t.Fatalf("esperava 200, recebeu %d", w.Code)
		}
		if !strings.Contains(w.Body.String(), "<title>MPS</title>") {
			t.Fatalf("esperava fallback SPA para index.html, recebeu %s", w.Body.String())
		}
	})

	t.Run("static asset is served directly", func(t *testing.T) {
		req := httptest.NewRequest(http.MethodGet, "/assets/app.js", nil)
		w := httptest.NewRecorder()
		router.ServeHTTP(w, req)

		if w.Code != http.StatusOK {
			t.Fatalf("esperava 200, recebeu %d", w.Code)
		}
		if !strings.Contains(w.Body.String(), "console.log('mps')") {
			t.Fatalf("esperava conteúdo do asset, recebeu %s", w.Body.String())
		}
	})

	t.Run("unknown api route returns 404 json instead of html", func(t *testing.T) {
		req := httptest.NewRequest(http.MethodGet, "/api/v1/nao-existe", nil)
		w := httptest.NewRecorder()
		router.ServeHTTP(w, req)

		if w.Code != http.StatusNotFound {
			t.Fatalf("esperava 404, recebeu %d", w.Code)
		}
		if !strings.Contains(w.Body.String(), "Rota não encontrada") {
			t.Fatalf("esperava JSON de erro 404, recebeu %s", w.Body.String())
		}
	})

	t.Run("path traversal does not escape distDir", func(t *testing.T) {
		req := httptest.NewRequest(http.MethodGet, "/../.env", nil)
		w := httptest.NewRecorder()
		router.ServeHTTP(w, req)

		if strings.Contains(w.Body.String(), "JWT_SECRET") {
			t.Fatalf("path traversal não pode vazar arquivos externos")
		}
	})
}
