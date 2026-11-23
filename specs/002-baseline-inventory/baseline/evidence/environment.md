# Evidência — Ambiente

**Commit**: `a6eef76310483596b8be504a909191811ec31b50`
**Data**: `2026-11-22T21:13:55-03:00`
**Snapshot anterior**: `git status --porcelain` = `?? specs/002-baseline-inventory/`
**Classe**: execução (comandos no ambiente registrado)

## Ferramentas presentes

| Ferramenta | Comando | Resultado |
| --- | --- | --- |
| Java | `java -version` | `openjdk 25.0.4.1 2026-08-18 LTS` — Temurin-25.0.4.1+1 |
| Maven | `server/mvnw -v` | Apache Maven 3.9.16; Java 25.0.4.1; `linux 7.2.9-1-cachyos` amd64 |
| Node.js | `node --version` | `v24.21.0` |
| npm | `npm --version` | `11.19.0` |
| Docker (client) | `docker --version` | `29.8.0`, build `88096ef` |
| Docker (server) | `docker info --format '{{.ServerVersion}}'` | `29.9.2` |
| Playwright | `cd client && npx playwright --version` | `Version 1.63.0` |
| `jq` | `command -v jq` | `/usr/bin/jq` |
| `python3` | `command -v python3` | `/usr/bin/python3` |

Sistema operacional: Linux (`7.2.9-1-cachyos`), arquitetura `amd64`, locale do
Maven `en_US`, encoding `UTF-8`.

## Ferramentas ausentes

| Ferramenta | Estado | Impacto na F00 |
| --- | --- | --- |
| `gitleaks` | ausente (`MISSING`) | Varredura de segredos é CI-only (`security.yml`); a F00 usa busca textual e revisão manual |
| `trivy` | ausente (`MISSING`) | Scan de vulnerabilidades é CI-only (`security.yml`); não executado localmente |
| `actionlint` | ausente (`MISSING`) | Validação de workflows é CI-only/ausente; workflows lidos estaticamente |
| `age` | ausente (`MISSING`) | Não é necessário para a F00; script de release exige apenas em operação real |
| `shellcheck` | ausente (`MISSING`) | Auditoria de scripts de deploy não faz parte dos comandos da baseline |

## Interpretação

As ferramentas centrais para build, testes, screenshots e Compose estão
presentes. As ausências acima são registradas como limitação de execução local e
não autorizam declarar as verificações correspondentes como aprovadas
(FR-022, FR-023, FR-025; SC-011).
