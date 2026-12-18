# CONTEXT.md — Portal Corporativo de Auditoria Mensal (Softlan TI)

- **Versão Atual:** `v2.10.0` (Atualizado em 18/12/2026)
- **Repositório:** `Gustavobprestes/MonthlyAudit` (Privado)
- **Domínio:** Automação de auditoria técnica mensal, proteção cibernética EDR, continuidade de backups B2/Zabbix, adequação normativa CNJ (Provimento 243/2026) e governança LGPD (Lei nº 13.709/2018).

---

## 1. Stack Tecnológica e Topologia

- **Backend (`backend/`):** Python 3.12, FastAPI Async, SQLAlchemy Async (`asyncpg`), PostgreSQL 16 (`JSONB`), Pydantic v2 (`extra="forbid"`), WeasyPrint + Jinja2 (`@page` CSS A4), APScheduler (`America/Sao_Paulo`), PyJWT, Cryptography (`Fernet`), HTTPX Async.
- **Frontend (`frontend/`):** React 18, TypeScript, Vite, Tailwind CSS, Design System de 13 temas na proporção 60-30-10 com blindagem WCAG 2.2 AA, Three.js (WebGL GLSL Shader), GSAP + ScrollTrigger, Lenis e Framer Motion.
- **Builds de Produção Fechados (Proteção de IP):**
  - `backend/Dockerfile.prod` + `backend/build_prod.py`: compila `app/services/*.py` em binários nativos `.so` via Cython (`strip --strip-unneeded`), converte os demais módulos para bytecode `.pyc` sem código-fonte `.py` e executa com usuário não-root (`appuser`, UID `10001`).
  - `frontend/Dockerfile.prod` + `frontend/nginx.prod.conf`: gera bundle estático minificado sem *source maps* (`*.map` removidos) e serve via Nginx 1.27 Alpine com `server_tokens off` e headers defensivos.

---

## 2. Módulos e Integrações Externas

1. **Google Workspace SSO & Gmail API (`security.py`, `gmail_service.py`):**
   - Login restrito ao domínio `@softlanti.com.br` com sessão JWT em cookie `HttpOnly` (`softlan_session`, `SameSite=Lax`, 12h).
   - Envio OAuth2 com escopo mínimo `gmail.send`, `refresh_token` cifrado em repouso e validação ativa de revogação em `/api/v1/gmail/status`.
2. **GLPI REST API (`glpi_service.py`):**
   - Coleta de chamados abertos/concluídos, cumprimento de SLA, inventário de hardware, acionamentos de Plantão do Óbito, evolução do Provimento 243/2026 CNJ e extração cadastral de titulares.
3. **Bitdefender GravityZone EDR Multi-Entidade (`bitdefender_service.py`, `bitdefender_aggregator.py`):**
   - Suporte a 1 ou N entidades GravityZone por cliente via coluna `bitdefender_company_ids` (`JSONB`), com coleta paralela (`asyncio.gather`), isolamento de falhas por entidade, deduplicação de estações/quarentena e detecção contra duplicação de pool global MSP.
4. **Zabbix 7.0 & Backblaze B2 v2 (`zabbix_service.py`):**
   - Integração alinhada ao motor `b2ClientLogs` e aos dashboards Grafana `B2` / `B2Client X-Ray`.
   - Leitura dos códigos `BackupStatus (0..7)`: `0` Falha, `1` Funcional, `2` Sem Alterações (0 B), `3` Fim de Semana (isento de SLA), `4` Standby Rodízio Air-Gap (isento de SLA), `5` Alerta de Rodízio HD, `6` Inativo/Legado (>30d) e `7` Não Possui (oculto).
   - Coleta de `backup.audit.summary[{#CLIENTE}]`, `backup.rotation.status[{#CLIENTE}]`, `backup.rotation.days[{#CLIENTE}]` e volumes `disk.space.pct` / `disk.space.status` nos limiares `90% / 95% / 99%`.
5. **Digisac WhatsApp & Justiça Aberta CNJ (`digisac_service.py`, `justica_aberta_routes.py`):**
   - Disparo de relatórios PDF via WhatsApp sem abertura de chamado na fila e consulta cadastral oficial de serventias extrajudiciais por código CNS.

---

## 3. Motor Documental PDF A4 e Placeholders (`pdf_service.py`, `report_softlan.html`)

- **Carimbo Oficial BRT:** Emissão sempre formatada em `America/Sao_Paulo` (`UTC-3`), independente do timezone UTC do container.
- **Integridade e Segurança:** Bloqueio anti-SSRF/LFI via `_safe_url_fetcher` no WeasyPrint e selo criptográfico `SHA-256` persistido em `audit_report_history`.
- **Textos Editáveis por Numeração (`section_texts`):** Cada modelo de relatório (`ReportTemplate`) e sessão do Estúdio permite personalizar os parágrafos de todas as seções numeradas (ex.: `Objetivo`, `Segurança`, `Backups`, `Suporte`, `Plantão do Óbito`, `Provimento CNJ`, `Inventário`, `Conclusão` e `Termo de Conformidade`).
- **Placeholders Dinâmicos Suportados:** `{cliente}`, `{titular}`, `{razao_social}`, `{cns}`, `{documento}`, `{classe}`, `{atribuicao}`, `{endereco}`, `{emails}`, `{whatsapps}`, `{competencia}`, `{codigo_relatorio}`, `{data_emissao}`, `{responsavel_tecnico}`, `{hash}`, `{total_estacoes}`, `{estacoes_protegidas}`, `{indice_seguranca}`, `{ameacas_bloqueadas}`, `{vigencia_antivirus}`, `{sla_backups}`, `{rodizio_hd_status}`, `{rodizio_hd_dias}`, `{resumo_b2}`, `{chamados_abertos}`, `{chamados_concluidos}`, `{sla_suporte}`, `{progresso_cnj}`, `{titulo_cnj}`.

---

## 4. Segurança Cibernética e Governança LGPD (`lgpd_service.py`, `LgpdPrivacyModal.tsx`)

- **Aviso em Camadas (*Layered Privacy Notice*):** Modal estruturado em Resumo Executivo ("Em poucas palavras"), Documento Contínuo com Sumário Lateral Navegável, Matriz de Tratamento (Art. 7º) e Rodapé de Ciência Interna (`2026.1-LGPD`).
- **Proteção de Credenciais em Repouso:** Criptografia Fernet com separação de chaves (`TOKEN_ENCRYPTION_KEY` dedicada e fallback para `SECRET_KEY`). **Atenção em migrações:** ambas as chaves precisam ser preservadas ao mover o banco PostgreSQL entre máquinas/VMs.
- **Trilha Auditável Sanitizada (`security_audit_logs`):** Descarta chaves sensíveis (`FORBIDDEN_LOG_KEYS`) e registra apenas volumetria de destinatários, evitando PII bruto em logs.
- **Direitos do Titular e Retenção:** Endpoints RBAC Admin para portabilidade JSON (Art. 18), anonimização irreversível e expurgo por janela de retenção (padrão 24 meses).

---

## 5. Regras Operacionais Críticas (Git e Deploy)

1. **Higiene Git em `C:/Systems`:** O diretório `.git` na estação original fica um nível acima de `MonthlyAudit/`. Utilize sempre stage explícito por pasta (`git add backend/ frontend/ infra/ docs/ CONTEXT.md .gitignore`) e verifique `git status -s` antes de commitar para nunca incluir `.env` ou projetos irmãos.
2. **Isolamento de Rede na VM:** Em produção (`docker-compose.prod.yml`), o PostgreSQL roda exclusivamente em rede Docker `internal: true` sem porta publicada, e o Nginx faz bind apenas em `127.0.0.1:8080:80` atrás do proxy reverso HTTPS (Caddy), evitando o bypass do Docker sobre regras do UFW.