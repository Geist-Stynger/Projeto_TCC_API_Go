package routes

import (
	"file_management_tcc/auth"
	"file_management_tcc/controllers"
	"log"
	"net/http"
	"os"
	"path/filepath"
	"strings"

	"github.com/gin-gonic/gin"
)

func ConfigRoutes(router *gin.Engine) *gin.Engine {
	main := router.Group("api/v1")
	{
		// Rota pública de usuário (login; conta única gerenciada via .env)
		usuariosPublico := main.Group("usuarios")
		{
			usuariosPublico.POST("/login", controllers.Login)
		}

		// Rotas protegidas por autenticação JWT
		protegido := main.Group("")
		protegido.Use(auth.AuthMiddleware())
		{
			// Arquivos
			arquivo := protegido.Group("arquivos")
			{
				arquivo.POST("/create", controllers.AdicionarArquivo)
				arquivo.GET("/espaco", controllers.ObterEspacoArmazenamento)
				arquivo.GET("/read/:id", controllers.BuscarArquivo)
				arquivo.GET("/read_all", controllers.BuscarTodosOsArquivos)
				arquivo.GET("/read_all/:usuario_id", controllers.BuscarTodosOsArquivos)
				arquivo.GET("/download/:id", controllers.DownloadArquivo)
				arquivo.PUT("/update/:id", controllers.AtualizarArquivo)
				arquivo.DELETE("/delete/:id", controllers.DeletarArquivo)
			}

			// Usuários autenticados
			usuario := protegido.Group("usuarios")
			{
				usuario.GET("/read/:id", controllers.BuscarUsuario)
				usuario.PUT("/update/:id", controllers.AlterarUsuario)
			}

			// Categorias
			categoria := protegido.Group("categorias")
			{
				categoria.POST("/create", controllers.CriarCategoria)
				categoria.GET("/read/:id", controllers.BuscarCategoria)
				categoria.GET("/read_all", controllers.BuscarTodasAsCategorias)
				categoria.PUT("/update/:id", controllers.AtualizarCategoria)
				categoria.DELETE("/delete/:id", controllers.DeletarCategoria)
			}

			// Logs
			logs := protegido.Group("logs")
			{
				logs.GET("/read_all", controllers.BuscarLogs)
				logs.GET("/read_all/:id", controllers.BuscarTodosLogsPorUsuario)
			}
		}
	}

	if distDir := resolveFrontendDistDir(); distDir != "" {
		log.Printf("Servindo front-end estático de: %s", distDir)
		configureFrontendSPA(router, distDir)
	}

	return router
}

func resolveFrontendDistDir() string {
	candidates := []string{}
	if custom := strings.TrimSpace(os.Getenv("FRONTEND_DIST_DIR")); custom != "" {
		candidates = append(candidates, custom)
	}
	candidates = append(candidates, "../front-end/dist", "front-end/dist")

	for _, dir := range candidates {
		indexPath := filepath.Join(dir, "index.html")
		if info, err := os.Stat(indexPath); err == nil && !info.IsDir() {
			return dir
		}
	}
	return ""
}

func configureFrontendSPA(router *gin.Engine, distDir string) {
	indexPath := filepath.Join(distDir, "index.html")

	router.NoRoute(func(c *gin.Context) {
		reqPath := c.Request.URL.Path
		if reqPath == "/api" || strings.HasPrefix(reqPath, "/api/") {
			c.JSON(http.StatusNotFound, gin.H{"error": "Rota não encontrada"})
			return
		}

		if c.Request.Method != http.MethodGet && c.Request.Method != http.MethodHead {
			c.Status(http.StatusNotFound)
			return
		}

		cleaned := filepath.Clean("/" + reqPath)
		relPath := strings.TrimPrefix(cleaned, "/")
		if relPath != "" && relPath != "index.html" {
			candidate := filepath.Join(distDir, relPath)
			if info, err := os.Stat(candidate); err == nil && !info.IsDir() {
				c.File(candidate)
				return
			}
		}

		htmlBytes, err := os.ReadFile(indexPath)
		if err != nil {
			c.Status(http.StatusInternalServerError)
			return
		}
		c.Data(http.StatusOK, "text/html; charset=utf-8", htmlBytes)
	})
}
