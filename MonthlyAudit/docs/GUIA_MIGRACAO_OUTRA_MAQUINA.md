# Guia de Migração do Projeto para Outra Máquina

Este roteiro descreve como transferir o **Portal de Auditoria Mensal (Softlan TI)** de uma estação de trabalho para outra preservando o banco PostgreSQL, os papéis timbrados A4, os modelos de relatório, o histórico de PDFs e as credenciais cifradas do Gmail OAuth2 e Digisac.

---

## 1. Pré-requisitos na Nova Máquina

- **Docker Desktop** (Windows/macOS) ou **Docker Engine + Compose Plugin** (Linux/WSL2) instalado e ativo.
- **Git** configurado com acesso SSH ou HTTPS autenticado à conta autorizada no repositório privado `Gustavobprestes/MonthlyAudit`.
- **Git Bash** ou **WSL2** (caso a máquina seja Windows) para executar os scripts `.sh` com `openssl` e `tar`.

---

## 2. Exportação na Máquina Atual (Origem)

1. Certifique-se de que suas alterações de código já foram enviadas ao GitHub privado (`git push`).
2. Abra o terminal (**Git Bash** no Windows ou terminal Linux) na pasta `MonthlyAudit`:
   ```bash
   cd /c/Systems/MonthlyAudit
   bash infra/migracao/exportar_ambiente.sh