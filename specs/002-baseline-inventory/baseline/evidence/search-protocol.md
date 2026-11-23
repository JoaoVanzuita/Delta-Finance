# Protocolo de busca

**Commit**: `a6eef76310483596b8be504a909191811ec31b50`
**Data**: `2026-11-22`
**Referências**: FR-006, FR-007; `spec.md` (Protocolo de busca)

## Superfícies obrigatórias

| # | Superfície | Caminho | O que prova |
| --- | --- | --- | --- |
| S1 | Backend | `server/src/main/java/com/deltafinance` | Módulos, entidades, serviços, endpoints |
| S2 | Testes backend | `server/src/test/java/com/deltafinance` | Cobertura e comportamento esperado |
| S3 | Frontend | `client/src` | Rotas, páginas, componentes, hooks, API |
| S4 | E2E | `client/e2e` | Fluxos de navegador |
| S5 | Harness visual | `client/screenshots` | Fixtures e estados |
| S6 | Especificação base | `specs/001-finance` | Escopo aprovado e OpenAPI |
| S7 | Migrations | `server/src/main/resources/db/migration` | Schema real, constraints, índices |
| S8 | CI | `.github/workflows` | Portões automáticos |
| S9 | Documentação | `docs/` | Arquitetura, operação, segurança, UX |
| S10 | Configuração | `.env.example`, `compose*.yaml`, `application*.yml`, `Dockerfile*` | Comportamento e limites |

## Termos e sinônimos (PT/EN)

| Conceito | Termos |
| --- | --- |
| Orçamento | `orçamento`, `orcamento`, `budget`, `budgeting`, `limite de gastos`, `spending limit` |
| Recorrência | `recorrência`, `recorrencia`, `recurring`, `recorrente`, `repetição`, `repeating`, `subscription`, `assinatura` |
| Lançamento programado | `lançamento programado`, `lancamento programado`, `scheduled transaction`, `agendamento`, `agendado`, `programado` |
| Compromisso | `compromisso`, `commitment`, `obrigação`, `obligation`, `bill due`, `conta a pagar` |
| Forecasting / projeção | `forecast`, `forecasting`, `previsão`, `previsao`, `projeção`, `projecao`, `projection` |

## Comando canônico

```bash
rg -n -i --glob '!client/node_modules/**' --glob '!server/target/**' \
  --glob '!client/dist/**' --glob '!backups/**' \
  'or[cç]amento|budget|budgeting|spending limit|limite de gastos|recorr[êe]ncia|recurring|recorrente|repeating|subscription|assinatura|lan[cç]amento programado|scheduled|agendad|programad|compromisso|commitment|obligation|bill due|conta a pagar|forecast|forecasting|proje[cç][ãa]o|projection|previs[ãa]o' \
  server client specs docs .github .env.example compose*.yaml deploy
```

Buscas complementares (uma por conceito) para reduzir falso negativo:

```bash
rg -n -i 'budget|or[cç]amento' server client specs docs .github --glob '!**/node_modules/**' --glob '!**/target/**'
rg -n -i 'recorr|recurr|subscription|assinatura' server client specs docs .github --glob '!**/node_modules/**' --glob '!**/target/**'
rg -n -i 'scheduled|agendad|programad' server client specs docs .github --glob '!**/node_modules/**' --glob '!**/target/**'
rg -n -i 'forecast|proje[cç]|projection|previs' server client specs docs .github --glob '!**/node_modules/**' --glob '!**/target/**'
```

## Interpretação

1. Ocorrência em infraestrutura de agendamento (`@Scheduled`, `SyncScheduler`,
   `WealthSnapshotJob`, `RetentionJob`) **não** é feature de usuário.
2. `QueryBudgetIT` e “orçamento de queries” são qualidade de leitura, não
   orçamento financeiro.
3. `billForecastDate`/`provider_bill_month` são metadados do provedor para
   alocação de fatura, não forecasting de gastos.
4. Só é `not_found` quando as dez superfícies foram pesquisadas e a conclusão é
   registrada em `SearchLog`. Busca parcial produz `uncertain`.
5. A ausência de um módulo com o nome esperado nunca é evidência isolada.

## Registro

Cada execução registra: termos, superfícies, comandos, ocorrências relevantes,
data/hora, commit e conclusão. Ver
[`inventory/search-budget-recurrence.md`](./inventory/search-budget-recurrence.md).
