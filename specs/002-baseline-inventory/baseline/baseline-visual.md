# Baseline visual

**Commit**: `a6eef76310483596b8be504a909191811ec31b50`
**Data**: `2026-11-22`
**Referências**: FR-017–FR-021; US4 AC1–US4 AC5
**Manifesto**: [`visual/manifest.json`](./visual/manifest.json)
**Evidências**: [`evidence/visual/`](./evidence/visual/)

## Resultado da execução

```bash
cd client && npm run screenshots
```

| Métrica | Valor |
| --- | --- |
| Planejadas | 230 |
| Geradas | 230 |
| Falhas | 0 |
| Duração | 238 s |
| Viewports | desktop 1280, desktop-wide 1440, tablet 768, mobile-sm 360, mobile 390 |
| Temas | light (todas), dark (desktop, entradas marcadas) |
| Filtrado | não |
| Manifesto original SHA-256 | `b881b7e88347ec0a23be01d24270b86be9543ec5004459e3f40cf101fb5e0d43` |

Detalhes: [`evidence/visual/run.md`](./evidence/visual/run.md). Matriz:
[`evidence/visual/matrix.md`](./evidence/visual/matrix.md). Fixtures:
[`evidence/visual/fixtures.md`](./evidence/visual/fixtures.md).

## Curadoria versionada

O manifesto sanitizado registra as 230 capturas (hash de cada uma); 29 imagens
de 10 famílias são versionadas em `baseline/visual/`. Lista e hashes da
curadoria em [`evidence/visual/curation.md`](./evidence/visual/curation.md).
Matriz completa arquivada fora do Git:

| Campo | Valor |
| --- | --- |
| Arquivo | `/tmp/opencode/delta-f00-screenshots-a6eef76.tar.gz` |
| SHA-256 | `3a36dd8c51ad8f7f4e42835f151380d088eace4406462f4d48fe7692f7528013` |
| Retenção | Local temporário / artefato de CI (7 dias) |

## Problemas observados (`fixStatus: not_applied`)

| ID | Rota | Viewport | Tema | Estado | Problema | Severidade | Evidência | Status |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| `VIS-001` | `/transactions` | desktop | light | normal | Data do cabeçalho de grupo duplicada na mesma linha (`20/10/2026  20/10/2026`) | minor | `visual/22-transactions.png` | observed |
| `VIS-002` | `/transactions` | mobile | light | normal | Descrições truncadas em 390 px (`Compra pendente no ...`, `Transferência para ...`, `Entrada da transferê...`) | major | `visual/22-transactions--390-light.png` | confirmed |
| `VIS-003` | `/investments` | mobile | light | normal | Rótulos do eixo X do gráfico de evolução minúsculos/ilegíveis | minor | `visual/26-investments--390-light.png` | observed |
| `VIS-004` | `/dashboard` | desktop | light | normal | Texto de referência do card “Saldo em contas” quebra em várias linhas; “desatualizado” isolado | minor | `visual/10-dashboard.png` | observed |
| `VIS-005` | `/reconciliation` | desktop | light | normal | Sugestão de pagamento de fatura com pernas “Transação não disponível” e confirmação desabilitada (fixture sem transações vinculadas) | observation | `visual/25-reconciliation.png` | observed |
| `VIS-006` | `/invoices/inv-open` | mobile | light | normal | Descrição da compra pendente truncada em “Compras pendentes neste ciclo” | minor | `visual/20-invoice-open--390-light.png` | observed |

Nenhum problema foi corrigido, redigido ou redesenhado.

## Exceções

| Rota | Motivo | Próximo passo |
| --- | --- | --- |
| `/register` | Harness não marca `dark` | Avaliar tema escuro em F03/F05 |
| `/cards/acc-card` | Harness não marca `dark` | Avaliar tema escuro em F03/F05 |
| `/cards/acc-card/invoices` | Harness não marca `dark` | Avaliar tema escuro em F03/F05 |
| `/invoices/inv-paid` | Harness não marca `dark` | Avaliar tema escuro em F03/F05 |
| `/categories` | Harness não marca `dark` | Avaliar tema escuro em F03/F05 |
| `/reconciliation` | Harness não marca `dark` | Avaliar tema escuro em F03/F05 |
| `/transactions/new` | Harness não marca `dark` | Avaliar tema escuro em F03/F05 |
| `/accounts/acc-cash` | Harness não marca `dark` | Avaliar tema escuro em F05 |
| `/accounts/acc-bank` | Harness não marca `dark` | Avaliar tema escuro em F05 |
| `/accounts/new` | Harness não marca `dark` | Avaliar tema escuro em F05 |
| `/accounts/acc-cash/edit` | Harness não marca `dark` | Avaliar tema escuro em F05 |

As exceções estão em `visual/manifest.json` (`exceptions`). A F00 não alterou o
harness nem a UI.

## Estado vazio, erro e carregamento

Cobertos pelo harness: `10-dashboard-loading`, `10-dashboard-empty`,
`10-dashboard-error`, `26-investments-empty`, `27-wealth-empty`,
`02-login-validation`, `02-login-submitting`, diálogos e drawers.

## Sanitização

[`evidence/visual/redaction.md`](./evidence/visual/redaction.md) registra a
revisão de PII/segredos. Nenhum dado real, credencial ou Item ID foi encontrado.

## Validação do contrato

[`evidence/visual/schema-validation.md`](./evidence/visual/schema-validation.md)
registra a checagem contra `contracts/visual-baseline.schema.json`.
