package controllers

import (
	"errors"
	"file_management_tcc/auth"
	"file_management_tcc/database"
	"file_management_tcc/models"
	"file_management_tcc/utils"
	"io"
	"net/http"
	"os"
	"path/filepath"
	"strconv"
	"strings"
	"syscall"
	"time"

	"github.com/gin-gonic/gin"
)

func obterCaminhoArmazenamento(caminhoRelativo string) (string, error) {
	storageRoot := filepath.Join("files", "storage")
	rootAbs, err := filepath.Abs(storageRoot)
	if err != nil {
		return "", err
	}

	caminhoAlvo := filepath.Join(rootAbs, filepath.FromSlash(caminhoRelativo))
	rel, err := filepath.Rel(rootAbs, caminhoAlvo)
	if err != nil || rel == ".." || strings.HasPrefix(rel, ".."+string(os.PathSeparator)) {
		return "", errors.New("caminho fora da área de armazenamento permitida")
	}

	return caminhoAlvo, nil
}

func AdicionarArquivo(c *gin.Context) {
	db := database.GetDatabase()
	
	userID, ok := auth.UserIDFromContext(c)
	if !ok {
		c.JSON(http.StatusUnauthorized, gin.H{"error": "Usuário não autenticado"})
		return
	}
	header, err := c.FormFile("arquivo")
	if err != nil {
		c.JSON(http.StatusBadRequest, gin.H{
			"error": "Arquivo não enviado: " + err.Error(),
		})
		return
	}

	nome := strings.TrimSpace(c.PostForm("nome"))

	if nome == "" || !filepath.IsLocal(nome) ||
		filepath.Base(nome) != nome ||
		strings.ContainsAny(nome, `/\`) {
		c.JSON(400, gin.H{
			"error": "Nome de arquivo inválido",
		})
		return
	}

	pasta := strings.TrimSpace(c.PostForm("caminho"))
	pasta = strings.ReplaceAll(pasta, "\\", "/")

	if pasta != "" && !filepath.IsLocal(pasta) {
		c.JSON(400, gin.H{
			"error": "Caminho de pasta inválido",
		})
		return
	}

	pasta = filepath.Clean(filepath.FromSlash(pasta))

	if pasta == "." {
		pasta = ""
	}

	descricao := strings.TrimSpace(c.PostForm("descricao"))
	if descricao == "" {
		c.JSON(400, gin.H{
			"error": "Descrição não pode ser vazia",
		})
		return
	}

	categoriaID, err := strconv.ParseUint(
		c.PostForm("categoria_id"), 10, 32,
	)

	if err != nil || categoriaID == 0 {
		c.JSON(400, gin.H{
			"error": "Categoria inválida",
		})
		return
	}

	var categoria models.Categoria

	if err := db.First(&categoria, uint(categoriaID)).Error; err != nil {
		c.JSON(400, gin.H{
			"error": "Categoria não encontrada",
		})
		return 
	}
	if categoria.UsuarioID != userID {
		c.JSON(http.StatusNotFound, gin.H{"error": "Categoria não encontrada"})
		return
	}

	storageRoot := filepath.Join("files", "storage")

	if err := os.MkdirAll(storageRoot, 0755); err != nil {
		c.JSON(500, gin.H{
			"error": "Erro ao criar armazenamento",
		})
		return
	}

	rootAbs, err := filepath.Abs(storageRoot)
	if err != nil {
		c.JSON(500, gin.H{
			"error": "Erro ao identificar armazenamento",
		})
		return
	}

	rootReal, err := filepath.EvalSymlinks(rootAbs)
	if err != nil {
		c.JSON(500, gin.H{
			"error": "Erro ao acessar armazenamento",
		})
		return
	}

	destinoPasta := filepath.Join(rootReal, pasta)

	if err := os.MkdirAll(destinoPasta, 0755); err != nil {
		c.JSON(500, gin.H{
			"error": "Não foi possível criar a pasta",
		})
		return
	}

	pastaReal, err := filepath.EvalSymlinks(destinoPasta)
	if err != nil {
		c.JSON(500, gin.H{
			"error": "Erro ao acessar a pasta",
		})
		return
	}

	rel, err := filepath.Rel(rootReal, pastaReal)

	if err != nil || rel == ".." ||
		strings.HasPrefix(rel, ".."+string(os.PathSeparator)) ||
		filepath.IsAbs(rel) {
		c.JSON(400, gin.H{
			"error": "Acesso fora do armazenamento permitido",
		})
		return
	}

	caminhoCompleto := filepath.Join(pastaReal, nome)

	destino, err := os.OpenFile(
		caminhoCompleto,
		os.O_WRONLY|os.O_CREATE|os.O_EXCL,
		0644,
	)

	if err != nil {
		if os.IsExist(err) {
			c.JSON(409, gin.H{
				"error": "Já existe um arquivo com esse nome nessa pasta",
			})
			return
		}

		c.JSON(500, gin.H{
			"error": "Não foi possivel criar o arquivo: " + err.Error(),
		})
		return
	}

	arquivoRecebido, err := header.Open()
	if err != nil {
		destino.Close()
		os.Remove(caminhoCompleto)

		c.JSON(500, gin.H{
			"error": "Erro ao abrir arquivo recebido",
		})
		return
	}
	defer arquivoRecebido.Close()

	tamanho, err := io.Copy(destino, arquivoRecebido)

	closeErr := destino.Close()

	if err != nil || closeErr != nil {
		os.Remove(caminhoCompleto)

		c.JSON(500, gin.H{
			"error": "Erro ao gravar arquivo no armazenamento",
		})
		return
	}

	caminhoBanco := filepath.ToSlash(
		filepath.Join(pasta, nome),
	)

	agora := time.Now()

	arquivo := models.Arquivo{
		Nome:          nome,
		Caminho:       caminhoBanco,
		Descricao:     descricao,
		Tamanho:       uint64(tamanho),
		CategoriaID:   uint(categoriaID),
		UsuarioID:     userID,
		DataCriacao:   agora,
		DataAlteracao: agora,
	}

	if err := db.Create(&arquivo).Error; err != nil {
		os.Remove(caminhoCompleto)

		c.JSON(500, gin.H{
			"error": "Erro ao registrar arquivo no banco de dados",
		})
		return
	}

	utils.GerarLog("Arquivo '"+nome+"' enviado com sucesso", int(userID), "UPLOAD")

	c.JSON(http.StatusCreated, gin.H{
		"message": "Arquivo armazenado com sucesso",
		"data":    arquivo,
	})

}

func BuscarArquivo(c *gin.Context) {
	userID, ok := auth.UserIDFromContext(c)
	if !ok {
		c.JSON(http.StatusUnauthorized, gin.H{"error": "Usuário não autenticado"})
		return
	}
	id := c.Param("id")

	newid, error := strconv.Atoi(id)
	if error != nil {
		c.JSON(400, gin.H{
			"error": error.Error(),
		})
		return
	}

	db := database.GetDatabase()
	var arquivo models.Arquivo

	error = db.First(&arquivo, newid).Error
	if error != nil {
		c.JSON(400, gin.H{
			"error": error.Error(),
		})
		return
	}
	if arquivo.UsuarioID != userID {
		c.JSON(http.StatusNotFound, gin.H{"error": "Arquivo não encontrado"})
		return
	}

	c.JSON(200, arquivo)
}

func BuscarTodosOsArquivos(c *gin.Context) {
	userID, ok := auth.UserIDFromContext(c)
	if !ok {
		c.JSON(http.StatusUnauthorized, gin.H{"error": "Usuário não autenticado"})
		return
	}
	if param := c.Param("usuario_id"); param != "" {
		id, err := strconv.ParseUint(param, 10, 64)
		if err != nil || id == 0 {
			c.JSON(http.StatusBadRequest, gin.H{"error": "Usuário inválido"})
			return
		}
	if uint64(userID) != id {
		c.JSON(http.StatusForbidden, gin.H{"error": "Acesso negado"})
		return
	}
	}
	var arquivos []models.Arquivo
	if err := database.GetDatabase().
	Where("usuario_id = ?", userID).
	Find(&arquivos).Error; err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"error": err.Error()})
		return
	}
	c.JSON(http.StatusOK, arquivos)
}

func DownloadArquivo(c *gin.Context) {
	userID, ok := auth.UserIDFromContext(c)
	if !ok {
		c.JSON(http.StatusUnauthorized, gin.H{"error": "Usuário não autenticado"})
		return
	}
	id := c.Param("id")
	newid, err := strconv.Atoi(id)
	if err != nil || newid <= 0 {
		c.JSON(http.StatusBadRequest, gin.H{
			"error": "ID inválido",
		})
		return
	}

	db := database.GetDatabase()
	var arquivo models.Arquivo

	if err := db.First(&arquivo, newid).Error; err != nil {
		c.JSON(http.StatusNotFound, gin.H{
			"error": "Arquivo não encontrado",
		})
		return
	}
	if arquivo.UsuarioID != userID {
		c.JSON(http.StatusNotFound, gin.H{"error": "Arquivo não encontrado"})
		return
	}

	caminhoFisico, err := obterCaminhoArmazenamento(arquivo.Caminho)
	if err != nil {
		c.JSON(http.StatusBadRequest, gin.H{
			"error": "Caminho do arquivo inválido",
		})
		return
	}

	if _, err := os.Stat(caminhoFisico); os.IsNotExist(err) {
		c.JSON(http.StatusNotFound, gin.H{
			"error": "Arquivo físico não encontrado no servidor",
		})
		return
	}

	if c.Query("inline") == "true" {
		c.File(caminhoFisico)
	} else {
		c.FileAttachment(caminhoFisico, arquivo.Nome)
	}
}

func AtualizarArquivo(c *gin.Context) {
	userID, ok := auth.UserIDFromContext(c)
	if !ok {
		c.JSON(http.StatusUnauthorized, gin.H{"error": "Usuário não autenticado"})
		return
	}
	
	id := c.Param("id")

	newid, err := strconv.Atoi(id)
	if err != nil || newid <= 0 {
		c.JSON(400, gin.H{
			"error": "ID inválido",
		})
		return
	}
	db := database.GetDatabase()
	var arquivo models.Arquivo

	err = db.First(&arquivo, newid).Error

	if err != nil {
		c.JSON(404, gin.H{
			"error": "Arquivo não encontrado",
		})
		return
	}
	if arquivo.UsuarioID != userID {
		c.JSON(404, gin.H{"error": "Arquivo não encontrado"})
		return
	}

	var novosDados models.AtualizarArquivoInput

	err = c.ShouldBindJSON(&novosDados)
	if err != nil {
		c.JSON(400, gin.H{
			"error": err.Error(),
		})
		return
	}

	var categoria models.Categoria

	err = db.First(&categoria, novosDados.CategoriaID).Error
	if err != nil {
		c.JSON(404, gin.H{
			"error": "Categoria não encontrada",
		})
		return
	}
	if categoria.UsuarioID != userID {
		c.JSON(404, gin.H{"error": "Categoria não encontrada"})
		return
	}

	err = db.Model(&arquivo).Updates(map[string]interface{}{
		"descricao":      novosDados.Descricao,
		"categoria_id":   novosDados.CategoriaID,
		"data_alteracao": time.Now(),
	}).Error

	if err != nil {
		c.JSON(500, gin.H{
			"error": "Erro ao atualizar arquivo",
		})
		return
	}

	err = db.First(&arquivo, newid).Error
	if err != nil {
		c.JSON(500, gin.H{
			"error": "Erro ao recuperar arquivo atualizado",
		})
		return
	}

	c.JSON(200, arquivo)
}

func DeletarArquivo(c *gin.Context) {
	userID, ok := auth.UserIDFromContext(c)
	if !ok {
		c.JSON(http.StatusUnauthorized, gin.H{"error": "Usuário não autenticado"})
		return
	}
	id := c.Param("id")

	newid, err := strconv.Atoi(id)
	if err != nil || newid <= 0 {
		c.JSON(http.StatusBadRequest, gin.H{
			"error": "ID inválido",
		})
		return
	}

	db := database.GetDatabase()
	var arquivo models.Arquivo

	if err := db.First(&arquivo, newid).Error; err != nil {
		c.JSON(http.StatusNotFound, gin.H{
			"error": "Arquivo não encontrado",
		})
		return
	}
	if arquivo.UsuarioID != userID{
		c.JSON(http.StatusNotFound, gin.H{"error": "Arquivo não encontrado"})
		return
	}

	caminhoFisico, err := obterCaminhoArmazenamento(arquivo.Caminho)
	if err == nil {
		if err := os.Remove(caminhoFisico); err != nil && !os.IsNotExist(err) {
			c.JSON(http.StatusInternalServerError, gin.H{
				"error": "Erro ao deletar arquivo do sistema",
			})
			return
		}
	}

	if err := db.Delete(&models.Arquivo{}, newid).Error; err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{
			"error": "Erro ao deletar arquivo do banco de dados",
		})
		return
	}

	db.Create(&models.Log{
		Action:  "DELETE",
		Message: "Arquivo '" + arquivo.Nome + "' excluído com sucesso",
		UserID:  int(arquivo.UsuarioID),
	})

	c.Status(http.StatusNoContent)
}

func ObterEspacoArmazenamento(c *gin.Context) {
	if _, ok := auth.UserIDFromContext(c); !ok {
		c.JSON(http.StatusUnauthorized, gin.H{"error": "Usuário não autenticado"})
		return
	}

	storageRoot := filepath.Join("files", "storage")
	if err := os.MkdirAll(storageRoot, 0755); err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{
			"error": "Erro ao acessar armazenamento",
		})
		return
	}

	var stat syscall.Statfs_t
	if err := syscall.Statfs(storageRoot, &stat); err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{
			"error": "Erro ao consultar espaço em disco: " + err.Error(),
		})
		return
	}

	blockSize := uint64(stat.Bsize)
	totalBytes := stat.Blocks * blockSize
	disponivelBytes := stat.Bavail * blockSize
	livreTotalBytes := stat.Bfree * blockSize

	var utilizadoBytes uint64
	if totalBytes > livreTotalBytes {
		utilizadoBytes = totalBytes - livreTotalBytes
	}

	c.JSON(http.StatusOK, gin.H{
		"disponivel_bytes": disponivelBytes,
		"total_bytes":      totalBytes,
		"utilizado_bytes":  utilizadoBytes,
	})
}
