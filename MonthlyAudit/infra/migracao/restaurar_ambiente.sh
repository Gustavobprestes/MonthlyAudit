#!/usr/bin/env bash
set -euo pipefail

# ==============================================================================
# Restauração Cifrada do Ambiente Softlan TI (PostgreSQL + .env)
# Uso: bash infra/migracao/restaurar_ambiente.sh /caminho/pacote_migracao_softlan_*.tar.gz.enc [docker-compose.yml]
# ==============================================================================

if [[ $# -lt 1 ]]; then
  echo "Uso: bash infra/migracao/restaurar_ambiente.sh <caminho_do_pacote.tar.gz.enc> [arquivo_compose]"
  exit 1
fi

ARCHIVE_ENC="$1"
COMPOSE_FILE="${2:-docker-compose.yml}"

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
PROJECT_ROOT="$(cd "${SCRIPT_DIR}/../.." && pwd)"
ENV_TARGET="${PROJECT_ROOT}/.env"

if [[ ! -f "${ARCHIVE_ENC}" ]]; then
  echo "[ERRO] Pacote cifrado não encontrado: ${ARCHIVE_ENC}"
  exit 1
fi

if [[ ! -f "${PROJECT_ROOT}/${COMPOSE_FILE}" ]]; then
  echo "[ERRO] Arquivo ${COMPOSE_FILE} não encontrado em ${PROJECT_ROOT}."
  exit 1
fi

if [[ -f "${ARCHIVE_ENC}.sha256" ]]; then
  echo "==> Validando integridade SHA-256 do pacote..."
  ARCHIVE_DIR="$(cd "$(dirname "${ARCHIVE_ENC}")" && pwd)"
  (cd "${ARCHIVE_DIR}" && sha256sum -c "$(basename "${ARCHIVE_ENC}.sha256")")
fi

TMP_WORK="$(mktemp -d 2>/dev/null || mktemp -d -t 'softlan_rest')"
cleanup() {
  rm -rf "${TMP_WORK}"
}
trap cleanup EXIT INT TERM

chmod 700 "${TMP_WORK}"

echo "==> [1/4] Descriptografando pacote (informe a senha definida na exportação):"
openssl enc -d -aes-256-cbc -pbkdf2 -iter 200000 -in "${ARCHIVE_ENC}" | \
  tar -xzf - -C "${TMP_WORK}"

if [[ ! -f "${TMP_WORK}/.env.producao" || ! -f "${TMP_WORK}/db_backup.sql" ]]; then
  echo "[ERRO] Conteúdo do pacote inválido ou corrompido."
  exit 1
fi

if [[ -f "${ENV_TARGET}" ]]; then
  BACKUP_ENV="${ENV_TARGET}.bak.$(date +%Y%m%d_%H%M%S)"
  cp "${ENV_TARGET}" "${BACKUP_ENV}"
  chmod 600 "${BACKUP_ENV}"
  echo "    Backup do .env anterior salvo em: ${BACKUP_ENV}"
fi

echo "==> [2/4] Restaurando arquivo .env..."
cp "${TMP_WORK}/.env.producao" "${ENV_TARGET}"
chmod 600 "${ENV_TARGET}"

read_env_var() {
  local key="$1"
  local fallback="$2"
  local val
  val="$(grep -E "^${key}=" "${ENV_TARGET}" | tail -n 1 | cut -d '=' -f2- | tr -d '\r' | sed -E 's/^["'\'']|["'\'']$//g' || true)"
  if [[ -n "${val}" ]]; then
    printf '%s' "${val}"
  else
    printf '%s' "${fallback}"
  fi
}

PG_USER="$(read_env_var "POSTGRES_USER" "postgres")"
PG_DB="$(read_env_var "POSTGRES_DB" "monthly_audit")"

echo "==> [3/4] Iniciando PostgreSQL e aguardando disponibilidade..."
cd "${PROJECT_ROOT}"
docker compose -f "${COMPOSE_FILE}" up -d db

READY=0
for _ in {1..20}; do
  if docker compose -f "${COMPOSE_FILE}" exec -T db pg_isready -U "${PG_USER}" -d "${PG_DB}" >/dev/null 2>&1; then
    READY=1
    break
  fi
  sleep 2
done

if [[ "${READY}" -ne 1 ]]; then
  echo "[ERRO] O container PostgreSQL não respondeu a tempo."
  exit 1
fi

echo "==> [4/4] Importando banco de dados '${PG_DB}'..."
docker compose -f "${COMPOSE_FILE}" exec -T db \
  psql -v ON_ERROR_STOP=1 -U "${PG_USER}" -d "${PG_DB}" < "${TMP_WORK}/db_backup.sql"

echo ""
echo "[CONCLUÍDO] Banco de dados e .env restaurados com sucesso."
echo "Para subir toda a aplicação nesta máquina, execute:"
echo "  docker compose -f ${COMPOSE_FILE} up -d --build"