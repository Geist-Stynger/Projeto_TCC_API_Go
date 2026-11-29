package controllers

import (
	"file_management_tcc/auth"
	"file_management_tcc/database"
	"file_management_tcc/models"
	"net/http"
	"strconv"

	"github.com/gin-gonic/gin"
)

func BuscarLogs(c *gin.Context) {
	userID, ok := auth.UserIDFromContext(c)
	if !ok {
		c.JSON(http.StatusUnauthorized, gin.H{"error": "Usuário não autenticado"})
		return
	}
	db := database.GetDatabase()
	var logs []models.Log

	if err := db.Where("user_id = ?", userID).Find(&logs).Error; err != nil {
		c.JSON(500, gin.H{"error": err.Error()})
		return
	}
	c.JSON(200, logs)
}
func BuscarTodosLogsPorUsuario(c *gin.Context) {
	userID, ok := auth.UserIDFromContext(c)
	if !ok {
		c.JSON(401, gin.H{"error": "Usuário não autenticado"})
		return
	}

	id := c.Param("id")
	
	

	newid, error := strconv.Atoi(id)
	if error != nil || newid <= 0 {
		c.JSON(400, gin.H{
			"error": "ID inválido",
		})
		return
	}
	if uint(userID) != uint(newid) {
		c.JSON(http.StatusForbidden, gin.H{"error": "Acesso negado"})
		return
	}

	var logs []models.Log

	resultado := database.GetDatabase().Where("user_id = ?", newid).Find(&logs)
	if resultado.Error != nil {
		c.JSON(500, gin.H{
			"error": resultado.Error.Error(),
		})
		return
	}
	c.JSON(200, logs)

}
