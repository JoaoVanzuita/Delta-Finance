# Verificação — Limpeza técnica

**F18 · 024-limpeza-tecnica** · [Linha de base](baseline.md) · [Validação](../quickstart.md)

Preencher durante a implementação, um bloco por incremento. Um incremento só é declarado concluído com a comparação registrada e os gates verdes.

## Escopo desta execução

Decisão do responsável do produto em 2026-12-08: **executar US3 (telas antigas com endereços preservados) e US5 (documentação alinhada aos seis destinos)**. As demais áreas da especificação foram consideradas desnecessárias nesta entrega e **não foram executadas**:

| Área | Situação | Consequência registrada |
| --- | --- | --- |
| US1 — rotinas de manutenção aposentadas | Não executada por decisão do responsável | As nove rotinas e os nove serviços de reparo continuam no código, e `docs/operations.md` mantém a seção "Manutenção histórica". Nenhum ADR de aposentadoria é publicado. |
| US2 — um banco por titular | Não executada por decisão do responsável | `CONNECTION_DUPLICATE_INSTITUTION` não é criado, não há migração `V040` e o cadastro de um segundo item da mesma instituição continua aceito. |
| US4 — módulo `banking` e operações obsoletas | Não executada por decisão do responsável | `integrations` e `connections` continuam separados, os seis adaptadores e os dois eventos internos permanecem, e as quatro operações `deprecated` continuam no contrato. |

Por isso, os critérios de sucesso SC-001, SC-002, SC-005 (parcialmente), SC-006 e as contagens de manutenção, módulos e operações obsoletas **permanecem como estavam** e estão fora do resultado desta execução. SC-003, SC-004, SC-007 e SC-009 são atendidos pelos incrementos entregues.

## Contagens antes e depois

| Item | Antes | Depois | Situação |
| --- | --- | --- | --- |
| Classes em `com.deltafinance.maintenance` | 9 | 9 | Fora do escopo (US1 não executada) |
| Serviços de reparo associados | 9 | 9 | Fora do escopo (US1 não executada) |
| Propriedades de manutenção | 9 | 9 | Fora do escopo (US1 não executada) |
| Classes adaptadoras entre integração e conexão | 6 | 6 | Fora do escopo (US4 não executada) |
| Eventos internos entre integração e conexão | 2 | 2 | Fora do escopo (US4 não executada) |
| Módulos de negócio em `ModuleBoundaryTest` | 16 | 16 | Fora do escopo (US4 não executada) |
| Operações `deprecated: true` no contrato | 4 | 4 | Fora do escopo (US4 não executada) |
| Telas legadas no cliente | 2 | **0** | Entregue em US3 |
| Exportações em `app/lazy-pages.ts` | 2 | **0** | Entregue em US3 |
| Testes das telas legadas | 2 | **0** | Entregue em US3 |

## US3 — Telas antigas removidas e endereços preservados

Telas removidas: `client/src/features/reconciliation/pages/ReconciliationPage.tsx` e `client/src/features/invoices/pages/InvoicesPage.tsx`, com os respectivos testes e as exportações `ReconciliationPage` e `InvoicesPage` de `client/src/app/lazy-pages.ts`. O diretório `features/reconciliation/` deixou de existir; de `features/invoices/` saíram apenas a página e seu teste, e os componentes consumidos por `CardDetailPage` e `InvoiceLegacyRedirect` foram preservados.

Os três adaptadores passaram a viver juntos em `client/src/app/legacy-redirects.tsx`: `ReconciliationRedirect` (novo, extraído da rota inline) ao lado de `CardInvoicesRedirect` e `InvoiceLegacyRedirect`. Nenhuma rota nova foi criada: a tabela continua com as mesmas 29 entradas.

| Endereço | Resolve para | Resultado |
| --- | --- | --- |
| `/reconciliation` | `/transactions?toConfirm=true` | ✅ Coberto por `legacy-redirects.test.tsx` |
| `/cards` | `/accounts#cartoes`, preservando a busca | ✅ Inalterado (`CardsRedirect`) |
| `/cards/:accountId/invoices` com `tab=settings` | `/cards/:accountId?month=...&tab=settings` | ✅ Coberto |
| `/cards/:accountId/invoices` com `tab=transactions` | `/cards/:accountId?month=...&tab=transactions` | ✅ Coberto |
| `/invoices/:id` com `itemId`, `paymentId`, `returnTo` | `/cards/:accountId?month=<vencimento>&invoiceId=...` | ✅ Coberto |
| `/invoices/:id` inexistente | Estado de não encontrado, com caminho de volta | ✅ Coberto (sem redirecionamento arbitrário) |
| `/cards/:accountId/invoices` com mês inválido | Mês civil corrente | ✅ Coberto |

`router.test.tsx` ganhou a asserção de que os três endereços antigos são servidos por adaptadores, e não por tela própria. `client/e2e/auditRoutes.ts` passou a usar a nomenclatura atual ("contas fixas" em vez de "previsões") e a rotular os caminhos legados como adaptadores.

## Decisão sobre os gráficos

`TimeSeriesChart` e `CategoryChart` **permanecem** em "Ver análise" no Início. Decisão tomada em 2026-12-08 sem medição de uso por componente no produto (não existe telemetria de acesso a componente); remover sem evidência contradiria o requisito de decidir com base em uso observado. **Data de revisão: 2027-06-08**, quando a decisão deve ser revista com a medição de acessos do período, e a remoção só acontece se o uso registrado for zero.

## US5 — Documentação alinhada aos seis destinos

| Arquivo | Ajuste |
| --- | --- |
| `docs/features.md` | §10 passa a descrever a classificação na importação, sem instrução de backfill; §12 registra que não existe tela de reconciliação e que o endereço antigo resolve por adaptador; §15 registra que Patrimônio é aba de Investimentos. |
| `docs/screens.md` | Removida a seção da tela de faturas excluída; nota de remoção futura retirada do endereço legado; mapa telas ↔ funcionalidades reescrito por destino (`/dashboard`, `/transactions`, `/accounts`, `/budgets`, `/investments`, `/settings`) com as abas de cada um, as telas com endereço próprio e os endereços antigos por adaptador. |
| `README.md` | Seção Funcionalidades descreve os seis destinos, cartão e fatura em uma página, correspondências automáticas, rendimento mensal, metas com fonte única, tags, ignorar nas análises e os gates. |

Verificação de US5: `grep -n "ReconciliationPage\|InvoicesPage\|delta\.categories\|delta\.transactions\.pending-dedup\|delta\.cards\.backfill\|delta\.invoices\.payment-allocation-repair" README.md docs/features.md docs/screens.md` não retorna nada.

## Rotinas de manutenção — evidência levantada (fora do escopo)

Levantamento feito em 2026-12-08 na base de desenvolvimento (Flyway até `V039`, versão `0.2.0-beta.2`) executando cada rotina em modo simulado (`dry-run=true`), sem alterar dados. Registrado aqui porque a evidência não existia em nenhum log do repositório e continua válida para uma futura execução de US1.

| Rotina | Execução simulada na base dev | Serviço pendente |
| --- | --- | --- |
| `SalaryCategoryBackfillRunner` | 0 reclassificações | Nenhum |
| `InternalTransferCategoryBackfillRunner` | 3 reclassificações | **3 lançamentos** |
| `CardPaymentCategoryBackfillRunner` | 0 reclassificações | Nenhum |
| `CategoryConsolidationRunner` | 0 categorias, 0 transações | Nenhum |
| `InvestmentCategoryRenameRunner` | Sem modo simulado (não executável em verificação) | Não medido |
| `PendingDuplicateCleanupRunner` | 0 limpezas | Nenhum |
| `CurrencyConversionRepairRunner` | 0 reparos | Nenhum |
| `PendingCardBackfillRunner` | 163 + 154 compras promovidas | **317 compras** |
| `PaymentAllocationRepairRunner` | 9 + 1 + 1 pagamentos realocados | **11 pagamentos** |

Não há registro de execução em produção no repositório. O responsável do produto confirmou em 2026-12-08 que as nove rotinas já foram executadas nas bases existentes; essa confirmação não pôde ser confrontada com log de produção.

## Invariantes financeiras

Nenhuma tarefa executada nesta entrega toca cálculo financeiro: US3 remove telas e mantém o roteamento, US5 altera apenas documentação. Não há, portanto, mudança possível em saldo, fatura, patrimônio, proventos ou totais.

| Número | Antes | Depois | Diferença |
| --- | --- | --- | --- |
| Saldo por conta | Não alterado | Não alterado | zero |
| Total por fatura | Não alterado | Não alterado | zero |
| Patrimônio líquido | Não alterado | Não alterado | zero |
| Proventos do mês | Não alterado | Não alterado | zero |
| Início: entrou, saiu, sobrou | Não alterado | Não alterado | zero |
| Orçamento por categoria | Não alterado | Não alterado | zero |
| Transações: totais do filtro | Não alterado | Não alterado | zero |

Os valores numéricos da base de desenvolvimento não puderam ser capturados nesta sessão: toda coluna monetária é cifrada em repouso (princípio IV), então `psql` não soma nada, e não há credencial do titular das bases `delta` e `teste` disponível para consultar a API. A captura exige sessão autenticada de um titular; o roteiro está em [quickstart.md](../quickstart.md).

## Gates

| Gate | Resultado |
| --- | --- |
| `./mvnw verify` — linha de base, antes de qualquer alteração | ✅ `BUILD SUCCESS`, 657 testes, 0 falhas, 1 ignorado (`SearchPerformanceIT`), 10 min 20 s |
| `npm run verify` — linha de base, antes de qualquer alteração | ✅ saída 0 (typecheck, lint, teste, build e `openapi:check`) |
| `./mvnw verify` após a entrega | A preencher — nenhum arquivo de `server/` foi alterado nesta execução |
| `npm run verify` após a entrega | Ver abaixo |
| `npm run openapi:check` | ✅ Sem diff: o contrato não foi tocado |
| `npm run test -- src/app/__tests__` | ✅ 25 testes, 5 arquivos |
| `npm run test:e2e` — `navigation`, `invoices` e `reconciliation` | ✅ 26 testes, incluindo o favorito antigo de fatura preservando mês, item e retorno ao orçamento, o favorito antigo chegando à lista "A confirmar" e `/cards` redirecionando com a busca preservada |
| `npm run test:e2e` — suíte completa | Ver abaixo |
| Subida do Compose de desenvolvimento sem propriedade de manutenção | Fora do escopo: as propriedades continuam existindo |

## Acessibilidade

Larguras 320, 375, 768 e 1280 px, temas claro e escuro, máscara ativa e navegação por teclado. As telas removidas não deixam componente novo; os adaptadores renderizam apenas o redirecionamento ou o alerta de fatura não encontrada, que já existia. A matriz de `client/e2e/auditRoutes.ts` cobre os endereços legados com o mesmo harness de axe usado antes da remoção. Resultado da execução: a preencher no ambiente com a stack completa.
