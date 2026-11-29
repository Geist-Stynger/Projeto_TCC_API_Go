package controllers

import (
	"file_management_tcc/auth"
	"file_management_tcc/database"
	"file_management_tcc/models"
	"file_management_tcc/utils"
	"github.com/gin-gonic/gin"
	"strconv"
)

func CriarCategoria(c *gin.Context) {
	userID, ok := auth.UserIDFromContext(c)
	if !ok {
		c.JSON(401, gin.H{"error": "Usuário não autenticado"})
		return
	}
	db := database.GetDatabase()
	var categoria models.Categoria

	if err := c.ShouldBindJSON(&categoria); err != nil {
		c.JSON(400, gin.H{
			"error": err.Error(),
		})
		return
	}

	if err := categoria.Validate(); err != nil {
		c.JSON(400, gin.H{
			"error": err.Error(),
		})
		return
	}

	categoria.UsuarioID = userID
	if err := db.Create(&categoria).Error; err != nil {
		c.JSON(400, gin.H{
			"error": err.Error(),
		})
		return
	}

	_ = utils.GerarLog("Categoria criada com sucesso", 0, "CriarCategoria")
	c.JSON(201, categoria)
}

func BuscarCategoria(c *gin.Context) {
	userID, ok := auth.UserIDFromContext(c)
	if !ok {
		c.JSON(401, gin.H{"error": "Usuário não autenticado"})
		return
	}

	id, err := strconv.Atoi(c.Param("id"))
	if err != nil || id <= 0 {
		c.JSON(400, gin.H{"error": "ID inválido"})
		return
	}

	var categorias models.Categoria
	if err := database.GetDatabase().
	Where("id = ? AND usuario_id = ?", id, userID).
	First(&categorias).Error; err != nil {
		c.JSON(404, gin.H{"error": "Categoria não encontrada"})
		return
	}
	c.JSON(200, categorias)
}

func BuscarTodasAsCategorias(c *gin.Context) {
	userID, ok := auth.UserIDFromContext(c)
	if !ok {
		c.JSON(401, gin.H{"error": "Usuário não autenticado"})
		return
	}

	var categorias []models.Categoria

	if err := database.GetDatabase().
	Where("usuario_id = ?", userID).
	Find(&categorias).Error; err != nil {
		c.JSON(500, gin.H{
			"error": err.Error(),
		})
		return
	}
	c.JSON(200, categorias)
}

func AtualizarCategoria(c *gin.Context) {
	userID, ok := auth.UserIDFromContext(c)
	if !ok {
		c.JSON(401, gin.H{"error": "Usuário não autenticado"})
		return
	}
	id, err := strconv.Atoi(c.Param("id"))
	if err != nil || id <= 0 {
		c.JSON(400, gin.H{"error": "ID inválido"})
		return
	}

	var dados struct {
		Nome      string `json:"nome" binding:"required"`
		Descricao string `json:"descricao" binding:"required"`
	}

	if err := c.ShouldBindJSON(&dados); err != nil {
		c.JSON(400, gin.H{"error": err.Error()})
		return
	}

	db := database.GetDatabase()

	alteracao := db.Model(&models.Categoria{}).
		Where("id = ? AND usuario_id = ?", id, userID).
		Updates(map[string]interface{}{
			"nome":      dados.Nome,
			"descricao": dados.Descricao,
		})
	if alteracao.Error != nil {
		c.JSON(500, gin.H{"error": alteracao.Error.Error()})
		return
	}

	if alteracao.RowsAffected == 0 {
		c.JSON(404, gin.H{"error": "Categoria não encontrada"})
		return
	}
	c.JSON(200, gin.H{"message": "Categoria atualizada com sucesso"})
}

func DeletarCategoria(c *gin.Context) {
	userID, ok := auth.UserIDFromContext(c)
	if !ok {
		c.JSON(401, gin.H{"error": "Usuário não autenticado"})
		return
	}
	id, err := strconv.Atoi(c.Param("id"))
	if err != nil || id <= 0 {
		c.JSON(400, gin.H{"error": "ID inválido"})
		return
	}

	
	resultado := database.GetDatabase(). 
	Where("id = ? AND usuario_id = ?", id, userID).
	Delete(&models.Categoria{})

	if resultado.Error != nil {
		c.JSON(500, gin.H{"error": resultado.Error.Error()})
		return
	}

	if resultado.RowsAffected == 0 {
		c.JSON(404, gin.H{"error": "Categoria não encontrada"})
		return
	}
	c.JSON(200, gin.H{"message": "Categoria deletada com sucesso"})
}
