#!/usr/bin/env bash
set -euo pipefail

# ==============================================================================
# Script de Instalação Automática do Docker e Docker Compose
# Uso: sudo ./install_docker.sh  (ou ./install_docker.sh se tiver sudo configurado)
# ==============================================================================

GREEN='\033[0;32m'
YELLOW='\033[1;33m'
RED='\033[0;31m'
NC='\033[0m' # Sem cor

info()  { echo -e "${GREEN}[INFO]${NC} $*"; }
warn()  { echo -e "${YELLOW}[AVISO]${NC} $*"; }
error() { echo -e "${RED}[ERRO]${NC} $*" >&2; }

# Define prefixo sudo caso o script não esteja rodando como root
SUDO=""
if [ "$(id -u)" -ne 0 ]; then
  if command -v sudo >/dev/null 2>&1; then
    SUDO="sudo"
  else
    error "Este script precisa ser executado como root ou com 'sudo'."
    exit 1
  fi
fi

TARGET_USER="${SUDO_USER:-$USER}"

# ------------------------------------------------------------------------------
# 1. Verifica se o Docker já está instalado
# ------------------------------------------------------------------------------
if command -v docker >/dev/null 2>&1; then
  info "Docker já está instalado: $(docker --version)"

  if docker compose version >/dev/null 2>&1; then
    info "Docker Compose já está instalado: $(docker compose version)"
  else
    warn "Docker encontrado, mas o plugin 'docker compose' não foi detectado."
    info "Tentando instalar o plugin docker-compose-plugin..."
    if command -v apt-get >/dev/null 2>&1; then
      $SUDO apt-get update -y
      $SUDO apt-get install -y docker-compose-plugin
    elif command -v dnf >/dev/null 2>&1; then
      $SUDO dnf install -y docker-compose-plugin
    fi
  fi

  # Garante que o serviço esteja ativo
  if command -v systemctl >/dev/null 2>&1; then
    $SUDO systemctl enable --now docker >/dev/null 2>&1 || true
  fi

  info "Tudo pronto! Nenhuma reinstalação necessária."
  exit 0
fi

# ------------------------------------------------------------------------------
# 2. Identifica a distribuição Linux e instala o Docker Engine + Compose
# ------------------------------------------------------------------------------
info "Docker não encontrado. Iniciando instalação..."

if [ ! -f /etc/os-release ]; then
  error "Não foi possível identificar o sistema operacional (/etc/os-release ausente)."
  exit 1
fi

# shellcheck disable=SC1091
. /etc/os-release
DISTRO_ID="${ID:-}"
DISTRO_LIKE="${ID_LIKE:-}"

install_debian_ubuntu() {
  local repo_distro="$1"
  local codename="$2"

  info "Instalando dependências iniciais..."
  $SUDO apt-get update -y
  $SUDO apt-get install -y ca-certificates curl gnupg lsb-release

  info "Adicionando chave GPG oficial do Docker..."
  $SUDO install -m 0755 -d /etc/apt/keyrings
  curl -fsSL "https://download.docker.com/linux/${repo_distro}/gpg" | \
    $SUDO gpg --dearmor --yes -o /etc/apt/keyrings/docker.gpg
  $SUDO chmod a+r /etc/apt/keyrings/docker.gpg

  info "Configurando repositório oficial do Docker (${repo_distro} - ${codename})..."
  echo \
    "deb [arch=$(dpkg --print-architecture) signed-by=/etc/apt/keyrings/docker.gpg] https://download.docker.com/linux/${repo_distro} ${codename} stable" | \
    $SUDO tee /etc/apt/sources.list.d/docker.list >/dev/null

  info "Instalando Docker Engine, CLI, containerd e Docker Compose..."
  $SUDO apt-get update -y
  $SUDO apt-get install -y docker-ce docker-ce-cli containerd.io docker-buildx-plugin docker-compose-plugin
}

case "$DISTRO_ID" in
  ubuntu|pop|linuxmint|zorin|elementary)
    CODENAME="${UBUNTU_CODENAME:-${VERSION_CODENAME:-}}"
    if [ -z "$CODENAME" ] && command -v lsb_release >/dev/null 2>&1; then
      CODENAME="$(lsb_release -cs)"
    fi
    install_debian_ubuntu "ubuntu" "$CODENAME"
    ;;
  debian)
    CODENAME="${VERSION_CODENAME:-}"
    if [ -z "$CODENAME" ] && command -v lsb_release >/dev/null 2>&1; then
      CODENAME="$(lsb_release -cs)"
    fi
    install_debian_ubuntu "debian" "$CODENAME"
    ;;
  fedora)
    info "Instalando Docker via DNF (Fedora)..."
    $SUDO dnf -y install dnf-plugins-core
    $SUDO dnf-3 config-manager --add-repo https://download.docker.com/linux/fedora/docker-ce.repo 2>/dev/null || \
      $SUDO dnf config-manager --add-repo https://download.docker.com/linux/fedora/docker-ce.repo
    $SUDO dnf -y install docker-ce docker-ce-cli containerd.io docker-buildx-plugin docker-compose-plugin
    ;;
  centos|rhel|rocky|almalinux)
    info "Instalando Docker via DNF/YUM (${DISTRO_ID})..."
    $SUDO dnf -y install dnf-plugins-core || $SUDO yum -y install yum-utils
    $SUDO dnf config-manager --add-repo https://download.docker.com/linux/centos/docker-ce.repo 2>/dev/null || \
      $SUDO yum-config-manager --add-repo https://download.docker.com/linux/centos/docker-ce.repo
    $SUDO dnf -y install docker-ce docker-ce-cli containerd.io docker-buildx-plugin docker-compose-plugin
    ;;
  *)
    warn "Distribuição '${DISTRO_ID}' não mapeada diretamente. Tentando script oficial get.docker.com..."
    if command -v curl >/dev/null 2>&1; then
      curl -fsSL https://get.docker.com | $SUDO sh
    elif command -v wget >/dev/null 2>&1; then
      wget -qO- https://get.docker.com | $SUDO sh
    else
      error "Instale 'curl' ou 'wget' para continuar."
      exit 1
    fi
    ;;
esac

# ------------------------------------------------------------------------------
# 3. Habilita o serviço e configura permissões do usuário
# ------------------------------------------------------------------------------
if command -v systemctl >/dev/null 2>&1; then
  info "Habilitando e iniciando o serviço do Docker..."
  $SUDO systemctl enable --now docker
fi

if [ -n "$TARGET_USER" ] && [ "$TARGET_USER" != "root" ]; then
  if getent group docker >/dev/null 2>&1; then
    if ! id -nG "$TARGET_USER" | grep -qw docker; then
      info "Adicionando o usuário '${TARGET_USER}' ao grupo 'docker'..."
      $SUDO usermod -aG docker "$TARGET_USER"
      warn "Para usar o Docker sem 'sudo', faça logout/login ou execute: newgrp docker"
    fi
  fi
fi

# ------------------------------------------------------------------------------
# 4. Validação final
# ------------------------------------------------------------------------------
echo ""
info "Instalação concluída com sucesso!"
docker --version
docker compose version || true
echo ""
info "Para subir a instância do projeto, execute:"
echo "  docker compose up -d --build"
