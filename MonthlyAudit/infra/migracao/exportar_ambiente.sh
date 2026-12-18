#!/usr/bin/env bash
set -euo pipefail

# ==============================================================================
# Exportação Cifrada do Ambiente Softlan TI (PostgreSQL + .env)
# Compatível com Linux, macOS, WSL2 e Git Bash no Windows
# ==============================================================================

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
PROJECT_ROOT="$(cd "${SCRIPT_DIR}/../.." && pwd)"
ENV_FILE="${PROJECT_ROOT}/.env"
COMPOSE_FILE="${1:-docker-compose.yml}"

if [[ ! -f "${PROJECT_ROOT}/${COMPOSE_FILE}" ]]; then
  echo "[ERRO] Arquivo ${COMPOSE_FILE} não encontrado em ${PROJECT_ROOT}."
  exit 1
fi

if [[ ! -f "${ENV_FILE}" ]]; then
  echo "[ERRO] Arquivo .env não encontrado em ${PROJECT_ROOT}."
  exit 1
fi

for cmd in docker openssl tar sha256sum; do
  if ! command -v "${cmd}" >/dev/null 2>&1; then
    echo "[ERRO] Utilitário '${cmd}' não encontrado no PATH."
    exit 1
  fi
done

read_env_var() {
  local key="$1"
  local fallback="$2"
  local val
  val="$(grep -E "^${key}=" "${ENV_FILE}" | tail -n 1 | cut -d '=' -f2- | tr -d '\r' | sed -E 's/^["'\'']|["'\'']$//g' || true)"
  if [[ -n "${val}" ]]; then
    printf '%s' "${val}"
  else
    printf '%s' "${fallback}"
  fi
}

PG_USER="$(read_env_var "POSTGRES_USER" "postgres")"
PG_DB="$(read_env_var "POSTGRES_DB" "monthly_audit")"
SECRET_CHECK="$(read_env_var "SECRET_KEY" "")"

if [[ -z "${SECRET_CHECK}" ]]; then
  echo "[AVISO] SECRET_KEY parece vazia no .env. Verifique antes de prosseguir se tokens cifrados dependem dela."
fi

TIMESTAMP="$(date +%Y%m%d_%H%M%S)"
OUT_DIR="$(cd "${PROJECT_ROOT}/.." && pwd)"
ARCHIVE_ENC="${OUT_DIR}/pacote_migracao_softlan_${TIMESTAMP}.tar.gz.enc"
ARCHIVE_SHA="${ARCHIVE_ENC}.sha256"

TMP_WORK="$(mktemp -d 2>/dev/null || mktemp -d -t 'softlan_mig')"
cleanup() {
  rm -rf "${TMP_WORK}"
}
trap cleanup EXIT INT TERM

chmod 700 "${TMP_WORK}"

echo "==> [1/4] Verificando container PostgreSQL (${COMPOSE_FILE})..."
cd "${PROJECT_ROOT}"
if ! docker compose -f "${COMPOSE_FILE}" ps --status running | grep -q "db"; then
  echo "    Subindo serviço 'db' para extração consistente..."
  docker compose -f "${COMPOSE_FILE}" up -d db
  sleep 4
fi

echo "==> [2/4] Exportando dump completo do banco '${PG_DB}' (usuário '${PG_USER}')..."
docker compose -f "${COMPOSE_FILE}" exec -T db \
  pg_dump -U "${PG_USER}" -d "${PG_DB}" --clean --if-exists --no-owner --no-privileges \
  > "${TMP_WORK}/db_backup.sql"

if [[ ! -s "${TMP_WORK}/db_backup.sql" ]]; then
  echo "[ERRO] O dump gerado está vazio. Abortando exportação."
  exit 1
fi

echo "==> [3/4] Copiando .env e metadados de verificação..."
tr -d '\r' < "${ENV_FILE}" > "${TMP_WORK}/.env.producao"
chmod 600 "${TMP_WORK}/.env.producao"

cat <<EOF > "${TMP_WORK}/manifest.txt"
project=softlan-monthly-audit
version=2.10.0
exported_at=${TIMESTAMP}
postgres_db=${PG_DB}
postgres_user=${PG_USER}
EOF

echo "==> [4/4] Criptografando pacote com AES-256-CBC + PBKDF2 (defina uma senha forte):"
tar -czf - -C "${TMP_WORK}" db_backup.sql .env.producao manifest.txt | \
  openssl enc -aes-256-cbc -pbkdf2 -iter 200000 -salt -out "${ARCHIVE_ENC}"

(cd "${OUT_DIR}" && sha256sum "$(basename "${ARCHIVE_ENC}")" > "${ARCHIVE_SHA}")

echo ""
echo "[CONCLUÍDO] Pacote cifrado gerado com sucesso:"
echo "  Arquivo : ${ARCHIVE_ENC}"
echo "  SHA-256 : $(cat "${ARCHIVE_SHA}")"
echo ""
echo "Leve os dois arquivos (.enc e .sha256) para a outra máquina e transmita a senha por canal separado."