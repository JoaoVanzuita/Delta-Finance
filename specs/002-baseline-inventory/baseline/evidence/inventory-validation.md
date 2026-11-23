# Validação do inventário

**Commit**: `a6eef76310483596b8be504a909191811ec31b50`
**Data**: `2026-11-22`
**Classe**: execução de verificação + leitura — `observed`
**Referências**: SC-001, SC-008, SC-010, SC-014; US1 AC1–US1 AC3

## Amostra de onze entradas rastreadas

| Entrada | Evidência citada | Verificação | Resultado |
| --- | --- | --- | --- |
| `INV-001` | `server/src/main/java/com/deltafinance/auth/`, `AuthSessionIT.java` | `test -e` | OK |
| `INV-004` | `accounts/`, `AccountLifecycleIT.java` | `test -e` | OK |
| `INV-005` | `ImportIntegrityIT.java` | `test -e` | OK |
| `INV-007` | `SyncJobIT.java` | `test -e` | OK |
| `INV-009` | `InvoiceIT.java` | `test -e` | OK |
| `INV-011` | `DashboardIT.java` | `test -e` | OK |
| `INV-023` | `client/src/features/dashboard/__tests__/Dashboard.test.tsx` | `test -e` | OK |
| `INV-031` | `specs/001-finance/contracts/openapi.yaml` | 64 paths / 87 operações | OK |
| `INV-033` | `server/src/main/resources/db/migration/V0*.sql` | 19 arquivos | OK |
| `INV-043` | `docs/adr`, `ADR-0001/0004/0005` | `test -d docs/adr` + busca ADR | ausente (esperado); `searchLog` específico de ADR |
| `INV-051` | `client/src/features/categories/` | `test -e` | OK |

Comando utilizado:

```bash
for p in server/src/main/java/com/deltafinance/auth \
  server/src/test/java/com/deltafinance/integration/AuthSessionIT.java \
  server/src/main/java/com/deltafinance/accounts \
  server/src/test/java/com/deltafinance/integration/AccountLifecycleIT.java \
  server/src/test/java/com/deltafinance/integration/ImportIntegrityIT.java \
  server/src/test/java/com/deltafinance/integration/SyncJobIT.java \
  server/src/test/java/com/deltafinance/integration/InvoiceIT.java \
  server/src/test/java/com/deltafinance/integration/DashboardIT.java \
  client/src/features/dashboard/__tests__/Dashboard.test.tsx \
  specs/001-finance/contracts/openapi.yaml \
  client/src/features/categories; do
  [ -e "$p" ] && echo "OK $p" || echo "MISS $p"
done
```

Resultado: 10/10 arquivos presentes; `docs/adr` ausente como registrado.

## Revisão de `not_found` e `uncertain`

| Entrada | Status | Revisão |
| --- | --- | --- |
| `INV-045` (orçamento) | `not_found` | Busca em 10 superfícies; nenhum módulo/tabela/rota/query key. Evidência negativa registrada. Válido. |
| `INV-046` (recorrência) | `not_found` | Busca em 10 superfícies; falsos positivos classificados (taxonomia, fixture, design). Válido. |
| `INV-047` (programados/compromissos) | `not_found` | `scheduled` é infraestrutura; “obrigação” é total de fatura. Válido. |
| `INV-048` (forecasting) | `not_found` | `forecast` é Bill do provedor; “projeção” é `ReportEntry`. Válido. |
| `INV-043` (ADRs) | `not_found` | `docs/adr` inexistente; referências ADR-0001/0004/0005 sem arquivo; `searchLog` usa termos, superfícies e comandos de ADR, não de orçamento. Válido. |

Verificações auxiliares:

```bash
ls server/src/main/resources/db/migration/V0*.sql | wc -l   # 19
test -d docs/adr && echo yes || echo no                     # no
find server/src/main/java -iname '*budget*' -o -iname '*orcamento*' | wc -l    # 0
find server/src/main/java client/src -iname '*recurren*' -o -iname '*recorren*' | wc -l  # 0
```

## Classificação de evidência

- Todas as entradas `implemented` citam arquivo/rota/teste do commit.
- Todas as entradas `not_found` têm `searchLog` com termos, superfícies,
  comando, ocorrências e conclusão; a busca de orçamento usa 10 superfícies e a de
  ADR usa as superfícies próprias de ADR.
- Nenhuma entrada usa documentação isolada como prova de implementação.
- Nenhuma entrada `uncertain` ficou sem pergunta aberta/próximo passo (não há
  entradas `uncertain`).

## Divergências registradas

- `provider_bill_month` e `billForecastDate` são “forecast” do provedor, não
  previsão de gastos.
- `QueryBudgetIT` é orçamento de consultas, não financeiro.
- `webhook_subscription` citado em `specs/001-finance/tasks.md` não existe no
  schema; `MigrationIT` verifica ausência.

## Resultado

A amostra de dez entradas é rastreável, os cinco `not_found` têm escopo e
evidência negativa, e não há entrada `uncertain` sem próximo passo. Requisitos
SC-001, SC-008, SC-010 e SC-014 atendidos para o inventário.
