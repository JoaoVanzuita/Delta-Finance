# Roteiro de validação · E01 — Proventos de conta de investimento

Referências: [spec](spec.md), [contrato HTTP](contracts/api.md), [interface e copy](contracts/interface.md), [modelo](data-model.md).

## Pré-requisitos

- Docker com Testcontainers, para os ITs com PostgreSQL. Node conforme `client/package.json`.
- Fixtures sintéticas: dois titulares, A e B. Usar tickers públicos com valores fictícios; nenhuma descrição ou valor real (G6/G10).
- Pluggy sempre via `PluggyStub`/`MockWebServer` (G3).

## 1. Backend — regras puras (unitários)

`cd server && ./mvnw -Dtest='BankIncome*Test,ResolvedIncomeLedger*Test,InvestmentIncomeAggregation*Test' test`

| Cenário | Esperado |
| --- | --- |
| Extração: “Rendimento AAAA11”, “jcp itsa4”, “PETR4F”, “AAAA11 e CCCC11”, “TED recebida” | `AAAA11`, `ITSA4`, `PETR4`, nulo (dois códigos), nulo |
| Tipo: JCP explícito com código `…11`, `…11`, `…3`, sem código | `JCP`, `RENT`, `DIVIDEND`, `OTHER` |
| Atribuição: mesma conexão × outra; duas posições fora da conexão; ativa × encerrada na mesma conexão | Mesma conexão; sem posição; ativa |
| Pareamento: net, bruto, 85% para JCP; Δ = 5 casa e Δ = 6 não casa; dif. R$ 0,01 casa e R$ 0,02 não | Conforme FR-008 |
| Um-para-um: 1 referência × 2 créditos iguais no mesmo dia | Suprime só o de menor `transactionId` |
| `possibleDuplicate` em manual com valor divergente; nunca em PROVIDER/BANK | Conforme R7 |
| `byAsset`: grupos por posição, por código e sem código; 1/3 e 2/3 do total; total zero; empate de valor | “33.3” e “66.7” (`HALF_EVEN`); “0.0”; ordem por nome e código; soma = total |

## 2. Backend — integração

`cd server && ./mvnw -Dtest='InvestmentIncomeIT,InvestmentDashboardIT,InvestmentBankIncomeIT' verify`

| ID | Fixture | Verificação |
| --- | --- | --- |
| IT-1 (SC-001) | Conta sintética marcada, cinco créditos `rendimentos` em 16/11/2026 (BBBB11, DDDD11, EEEE11, CCCC11, AAAA11) e posições correspondentes | `/investments/income?from=2026-11-01&to=2026-11-30`: 5 itens `BANK`, total = soma dos fixtures, `transactionId` presente, `editable=false`, códigos corretos, `source=BANK`; `byAsset` com cinco grupos, contagem 1 e soma igual ao total |
| IT-1b | Crédito sem posição com código, outro sem código e uma posição com dois créditos | `byAsset` agrupa por posição, por código e em um grupo sem código; ordem por valor; `sharePercent` com 1 casa |
| IT-2 | IT-1 + `INTEREST` compatível no stub para CCCC11 (resincronizar) | 4 `BANK` + 1 `PROVIDER`; `source=MIXED`; total sem dupla contagem |
| IT-3 | IT-1 + manual compatível para BBBB11; depois manual divergente para EEEE11 | BBBB11 só MANUAL; EEEE11 MANUAL com `possibleDuplicate` + BANK |
| IT-4 (SC-003) | Créditos em conta não marcada, outra categoria, `PENDING`, `REFUND`, `CHARGEBACK`, `MATCHED`, conta USD | Nenhum aparece |
| IT-5 | Recategorizar um crédito via API de transações; corrigir o valor de outro; desmarcar a conta | Cada efeito aparece na próxima leitura |
| IT-6 | Overview e holding com custo conhecido | `incomeLast12Months`, `incomeTotal` e `estimatedProfit` incluem BANK atribuído, sem duplicar |
| IT-7 (SC-004) | Titulares A e B com tickers iguais | B não vê itens, totais nem `transactionId` de A; `PATCH/DELETE` de manual com `transactionId` de A → 404 |
| IT-8 (FR-014) | Mesmo fixture | `/dashboard/summary` com receitas iguais antes e depois; todo `transactionId` `BANK` está entre as receitas do Dashboard (tooltip verdadeiro); snapshot de patrimônio inalterado |
| IT-10 (Edge Cases) | Mesmo fixture com o `PluggyStub` falhando na próxima sincronização; e um crédito `PENDING` que vira `POSTED` | Os itens `BANK` continuam na leitura; o crédito aparece só depois de efetivado |
| IT-9 (SC-007) | 1.000 créditos em 24 meses | Tempo de `/investments/income` e `/overview` registrado e comparado ao baseline sem créditos |

Gate completo: `cd server && ./mvnw verify` (ArchUnit, isolamento, cobertura).

## 3. Contrato

`cd client && npm run openapi:types && npm run openapi:check`. Sem diff pendente em `client/src/lib/api/schema.d.ts`.

## 4. Frontend

`cd client && npm run verify && npm run format:check`. Os asserts de presença e de ausência estão em [interface.md §7](contracts/interface.md).

## 5. E2E e acessibilidade

`cd client && npx playwright test e2e/investments.spec.ts`. Inclui: item BANK → “Abrir lançamento” → detalhe → “Voltar para Investimentos” → aba Proventos; vazio do período; axe e navegação por teclado na aba Proventos; screenshots em 375, 768 e 1280 px com o fixture de tela preenchida ([interface.md §6](contracts/interface.md)).

## 6. Verificação na instalação real (SC-001)

1. Com a sessão autenticada no navegador, consultar `GET /api/v1/investments/income?from&to` no mês dos créditos observados: cada crédito como `BANK`, `transactionId` preenchido e `editable=false`, com total igual ao do extrato. A aba não tem filtro de período, por isso a consulta do mês é feita pela API.
2. Abrir Investimentos → Proventos (últimos 12 meses) e conferir os itens “Conta de investimento” desses créditos, com “Abrir lançamento” levando a cada transação e “Voltar para Investimentos” retornando à aba.
3. Registrar a evidência só com: data da verificação, contagem de itens e resultado OK/NOK. Sem tickers, valores, totais, descrições ou screenshots com dados reais.

## 7. Não regressão de fluxo

Confirmar por `git diff --stat` que não há alteração em `PluggySyncService`, `SyncScheduler`, fila, retry, importadores, `db/migration` nem no cálculo do Dashboard.
