# Inventário — CI, documentação e referências a ADR

**Commit**: `a6eef76310483596b8be504a909191811ec31b50`
**Data**: `2026-11-22`
**Classe**: estática (leitura) — `observed`
**Referências**: FR-002, FR-024, FR-027; US1 AC4

## Workflows (detalhamento de jobs em [`../qa/ci.md`](../qa/ci.md))

| Workflow | Gatilhos | Jobs |
| --- | --- | --- |
| `.github/workflows/ci.yml` | push `main`, pull_request, workflow_dispatch | `versions`, `backend`, `frontend`, `compose` |
| `.github/workflows/security.yml` | push `main`, pull_request, schedule semanal, workflow_dispatch | `secret-scan`, `dependency-scan`, `container-scan` |
| `.github/workflows/release.yml` | push de tag `v*` | `version`, `backend`, `frontend`, `e2e`, `container-scan`, `images`, `release` |

## Documentação

| Documento | Linhas | Uso na baseline |
| --- | --- | --- |
| `docs/arquitetura-distribuicao-delta-finance-simplificada.md` | 774 | Arquitetura de distribuição, TLS/`lan-http`, Compose, backup |
| `docs/operations.md` | 486 | Operação, sync, faturas, retenção, backup |
| `docs/security.md` | 234 | Sessão, CSRF, criptografia, segredos, headers |
| `docs/accessibility.md` | 131 | Critérios WCAG e teclado |
| `docs/features.md` | 630 | Descrição das funcionalidades implementadas |
| `docs/screens.md` | 656 | Telas e estados |
| `docs/review-checklist.md` | 55 | Checklist de revisão |
| `docs/release-checklist.md` | 133 | Checklist de release |
| `docs/roadmap/plano-implementacao-delta-finance.md` | 184 | Snapshot do roadmap |
| `docs/roadmap/guia-speckit-delta-finance.md` | 2 408 | Guia operacional F00–F09 |
| `client/docs/design-direction.md` | 733 | Direção visual |
| `docs/runbooks/*.md` | 1 126 (12 arquivos) | Backup, restore, conexão, reconexão, deleção, rotação de chave, reset de senha, incidente, aceite Pluggy, update/rollback, release |
| `docs/plans/`, `docs/reviews/` | — | Relatórios comparativos e revisões |

## Referências a ADR

| ADR citado | Onde aparece | Arquivo presente? |
| --- | --- | --- |
| ADR-0001 | `reporting/application/ReportEntryAssembler.java:104`, `docs/reviews/regras-financeiras.md`, `docs/reviews/analise-comparativa-mobills-delta.md` | **Não** |
| ADR-0004 | `connections/application/SyncJobService.java:103`, `SyncProperties.java:40`, `shared/sync/SyncCancellationRegistry.java:8`, `docs/operations.md:99`, `specs/001-finance/data-model.md:200`, `integration/SyncCancellationIT.java:33` | **Não** |
| ADR-0005 | `docs/operations.md:208` | **Não** |

`docs/adr/` não existe. A lacuna é registrada; a F00 **não** inventa as decisões
originais (FR-027, assumptions da spec).

## Divergências documentais registradas

| Divergência | Evidência | Resolução na F00 |
| --- | --- | --- |
| README de migrations diz “próxima migração é `V019`”, mas `V019` existe | `server/src/main/resources/db/migration/README.md`; `V019__provider_bill_finance_charges.sql` | Registrada; próxima livre é `V020`; README não foi alterado |
| Arquitetura marca TLS como “em implementação” na branch `feat/tls-producao`, mas o código/`application.yml` já usa `tls` como padrão e `lan-http` como compatibilidade | `docs/arquitetura...md:3-9`; `server/src/main/resources/application.yml:103`; `SecurityConfig` | Registrada; a decisão vigente é o código |
| `specs/001-finance/tasks.md` registra webhooks (`webhook_subscription`, `webhook_event`) como concluídos; o schema atual não os tem | `specs/001-finance/tasks.md:207-209`; `MigrationIT` verifica ausência | Registrada; o código prevalece |
| Roadmap termina na seção 2.3; guia operacional complementa F00 | `docs/roadmap/plano-implementacao-delta-finance.md` | Registrada; guia é a fonte operacional |

## CI vs execução local

- `gitleaks`, `trivy`, `actionlint` e `age` não estão instalados localmente;
  verificações correspondentes são **CI-only** ou não aplicáveis (ver
  [`../environment.md`](../environment.md)).
- `release.yml` só roda em tag `v*`; não é reproduzível localmente sem simular a
  tag.
- O histórico de execuções de CI não foi consultado; o inventário usa a
  definição dos workflows (`evidence: not_available`).
