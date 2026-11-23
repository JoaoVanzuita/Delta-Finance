# F00 — Baseline, Inventário e Guardrails

**Status**: `complete_with_blockers` (auditoria concluída; ver Definition of Done em T073)

## Resumo executivo

- Inventário: **51 entradas** (46 `implemented`, 5 `not_found`), 26 invariantes
  (25 `covered`, 1 `partial`), 3 fluxos críticos documentados.
- Baseline visual: **230/230 capturas** geradas; 29 imagens curadas; 6 problemas
  observados sem correção.
- QA: frontend 210/210, E2E 91/91, contrato/Compose OK; backend 352/355 com
  **3 falhas preexistentes** em `InvoiceIT`.
- Segunda execução (SC-007): 210/210, 91/91 e 229/230 PNGs idênticos; uma
  captura varia por frame de animação (`RISK-013`).
- Nenhum ADR necessário; nenhuma alteração de produto.

## Snapshot

| Campo | Valor |
| --- | --- |
| Commit | `a6eef76310483596b8be504a909191811ec31b50` |
| Branch | `chore/roadmap-f00-baseline` |
| Estado da árvore | `dirty` — apenas `specs/002-baseline-inventory/` não rastreado (artefatos desta Feature); nenhum arquivo de produto modificado |
| Data/hora | `2026-11-22T21:13:55-03:00` |
| Schema da baseline | `1` |

Comandos usados para o snapshot:

```bash
git rev-parse HEAD
git branch --show-current
git status --porcelain
date -Iseconds
```

`git status --porcelain` no snapshot retornou apenas:

```text
?? specs/002-baseline-inventory/
```

O diretório não rastreado contém exclusivamente a especificação e a baseline da
F00. Ele não altera o comportamento auditado: nenhum arquivo de `server/`,
`client/`, `.github/`, `docs/` ou deployment foi modificado.

## Ambiente

Resumo (detalhes em [`evidence/environment.md`](./evidence/environment.md)):

| Ferramenta | Versão / estado |
| --- | --- |
| Java | Temurin 25.0.4.1+1 (LTS) |
| Maven | 3.9.16 (wrapper) |
| Node.js | v24.21.0 |
| npm | 11.19.0 |
| Docker | 29.8.0 (client) / 29.9.2 (server) |
| Playwright | 1.63.0 (Chromium) |
| gitleaks / trivy / actionlint / age | ausentes (CI-only ou não aplicável) |
| jq / python3 | presentes |

## Índice de artefatos

| Artefato | Conteúdo |
| --- | --- |
| [`baseline-feature-inventory.md`](./baseline-feature-inventory.md) | Inventário consolidado de backend, frontend, API, migrations, testes, CI e docs |
| [`baseline-flows.md`](./baseline-flows.md) | `SYNC_CONNECTION`, `RECONCILE` e `RECALCULATE_INVOICE` |
| [`baseline-invariants.md`](./baseline-invariants.md) | Matriz de invariantes financeiras |
| [`baseline-visual.md`](./baseline-visual.md) | Baseline visual, problemas por rota e exceções |
| [`baseline-qa.md`](./baseline-qa.md) | Build, testes, CI e bloqueios |
| [`baseline-guardrails.md`](./baseline-guardrails.md) | Restrições e riscos para F01–F09 |
| [`inventory.json`](./inventory.json) | Inventário legível por máquina |
| [`qa-baseline.json`](./qa-baseline.json) | Baseline de QA legível por máquina |
| [`visual/manifest.json`](./visual/manifest.json) | Manifesto da baseline visual |
| [`evidence/checksums.sha256`](./evidence/checksums.sha256) | Checksums dos artefatos versionados |
| [`evidence/`](./evidence/) | Evidências estáticas, de execução e de validação |

## Escopo

A F00 é uma auditoria de preparação. Ela produz evidência datada e rastreável do
estado atual e **não** implementa F01–F09, não refatora, não redesenha, não altera
schema, contrato OpenAPI, interface ou deployment. Ver
[`baseline-guardrails.md`](./baseline-guardrails.md).

## Bloqueios e riscos

Ver [`baseline-guardrails.md`](./baseline-guardrails.md#6-blockers-e-riscos) e o
sumário em [`baseline-qa.md`](./baseline-qa.md#bloqueios-e-riscos). Bloqueio
principal: `./mvnw verify` falha em 3 testes preexistentes de `InvoiceIT`
(`RISK-010`).

## Reuso por F01–F09

As respostas a cinco perguntas representativas estão em
[`evidence/reuse-validation.md`](./evidence/reuse-validation.md). O roteiro de
reprodução está em [`../quickstart.md`](../quickstart.md).

## Definition of Done (auditoria T073)

| Critério | Status | Evidência |
| --- | --- | --- |
| Pacote com índice, commit, data, ambiente e links | PASS | este README |
| Inventário cobre backend, frontend, API, migrations, testes, CI e docs | PASS | [51 entradas](./inventory.json); `INV-001`–`INV-051` |
| Busca por orçamento/recorrência/forecasting com termos e conclusão | PASS | [`search-conclusion.md`](./evidence/inventory/search-conclusion.md) |
| Três fluxos críticos completos e rastreáveis | PASS | [`baseline-flows.md`](./baseline-flows.md) |
| Invariantes com status, evidência, risco e extensão | PASS | [`baseline-invariants.md`](./baseline-invariants.md) |
| Baseline visual com matriz, manifesto e problemas | PASS | [`baseline-visual.md`](./baseline-visual.md); 230/230 |
| Baseline de QA com comandos, resultados, falhas e bloqueios | PASS | [`baseline-qa.md`](./baseline-qa.md) |
| Nenhum dado sensível/PII/segredo | PASS | [`evidence/validation-redaction.md`](./evidence/validation-redaction.md) |
| Schemas e links válidos | PASS (com ressalva de validador) | [`evidence/validation-schemas.md`](./evidence/validation-schemas.md); [`evidence/validation-links.md`](./evidence/validation-links.md) |
| Diff apenas documentação/evidência/ADRs | PASS | [`evidence/validation-no-code-change.md`](./evidence/validation-no-code-change.md) |
| F01–F09 citam a baseline sem repetir auditoria | PASS | [`evidence/reuse-validation.md`](./evidence/reuse-validation.md) |

### Success Criteria

| Critério | Status | Nota |
| --- | --- | --- |
| SC-001 | PASS | 51 entradas; 100% dos módulos/áreas/suítes inventariados |
| SC-002 | PASS | 87/87 operações mapeadas |
| SC-003 | PASS | Busca reproduzível com comandos |
| SC-004 | PASS | 3 fluxos + caminho real explícito |
| SC-005 | PASS | 26/26 invariantes; 1 `partial` explícita |
| SC-006 | PASS | 230/230 capturas; manifesto e hash |
| SC-007 | PASS (com falha preexistente) | Frontend/E2E verdes; segunda execução registrada; backend 3 falhas documentadas; `RISK-013` |
| SC-008 | PASS | Evidências classificadas |
| SC-009 | PASS | Nenhum arquivo de produto alterado |
| SC-010 | PASS | 5 perguntas respondidas |
| SC-011 | PASS | Commit, data e ambiente registrados |
| SC-012 | PASS | Varredura sem PII/segredos |
| SC-013 | PASS | Blockers com impacto/evidência/próximo passo |
| SC-014 | PASS | 5 `not_found` com busca; 0 `uncertain` |
| SC-015 | PASS | 3 workflows inventariados |
| SC-016 | PASS | 10 guardrails + mapeamento |
| SC-017 | PASS | “Nenhum ADR necessário” justificado |

### Ressalvas

1. `./mvnw verify` não fica verde por 3 falhas preexistentes de `InvoiceIT`
   (`RISK-010`); não foram corrigidas.
2. `jsonschema` não está instalado; a validação de schema é estrutural/manual.
3. O histórico de CI não foi consultado (`RISK-011`).
4. A segunda execução de screenshots manteve 229/230 PNGs idênticos; somente
   `02-login-submitting.png` variou por frame de animação (`RISK-013`), sem
   alteração de dados ou layout.
5. Checksums gerados em
   [`evidence/checksums.sha256`](./evidence/checksums.sha256) (98 arquivos,
   excluindo o próprio arquivo) e verificados com `sha256sum -c` (exit 0). O
   estado final é `complete_with_blockers`.
