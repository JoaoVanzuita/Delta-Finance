# Plano de implementação · E01 — Proventos de conta de investimento

**Branch Git** `feature/investment-income-from-account` · **Diretório Spec Kit** `010-proventos-conta-investimento` · **Data** 04/12/2026 · [Especificação clarificada](spec.md)

## Resumo

Os créditos da categoria `rendimentos` em conta marcada como investimento passam a aparecer como proventos com origem `BANK`. A transação continua sendo a única fonte de verdade. Um novo `InvestmentIncomeAggregationService` monta, a cada leitura, o livro de proventos resolvido do titular: instituição (`INTEREST`), manual e conta. A deduplicação um-para-um fica em uma regra pura (`BankIncomeMatcher`), e instituição e manual prevalecem. `income`, `overview` e `holdings` passam a consumir esse livro. Na interface, a origem aparece em cada item e o lançamento abre em Transações. A origem também é usada na decisão de registrar um manual. Os avisos gerais saem. Não há migration, mudança de sync nem chamada ao provedor.

## Contexto técnico

| Dimensão | Escolha |
| --- | --- |
| Plataforma | Java 25, Spring Boot 4.1.2, JPA, PostgreSQL 18; React 19, TypeScript 6, Vite 8, TanStack Query; tipos gerados do OpenAPI canônico. |
| Armazenamento | Sem mudança de esquema. Leitura de `transaction`, `account`, `category`, `provider_investment`, `provider_investment_transaction` e `investment_income`, com decifragem em memória via `EncryptedValueReader`/serviços existentes. |
| Reuso obrigatório | `TransactionQueryService.listForReporting` (por conta marcada, `CREDIT`, `rendimentos`, `POSTED`/`RECONCILED`); `CategoryService.predefinedCategoryId(userId, "rendimentos")`; `AccountQueryService.list`/`connectionIdsByAccount`; `InvestmentIncomeService`; padrão de leitura derivada de `InvestmentContributionService`. |
| Moeda e calendário | `BigDecimal`/`Money`, 2 casas, BRL apenas; `Clock`/`America/Sao_Paulo`; datas ISO-8601. |
| Volume e desempenho | Uma leitura por conta marcada, com os filtros principais no banco. Pareamento por posição em janela de 5 dias. IT de volume com 1.000 créditos em 24 meses mede `/income` e `/overview` (SC-007). |
| Verificação | JUnit e Spring Boot IT com Testcontainers, ArchUnit; Vitest, Testing Library, Playwright e axe. |
| Dependências externas | Nenhuma nova. A instituição fica indisponível sem efeito sobre os itens `BANK`. |

Não há itens `NEEDS CLARIFICATION`; a [pesquisa](research.md) registra as decisões R1–R14.

## Portão constitucional

Avaliado contra a [Constituição 2.0.0](../../.specify/memory/constitution.md), antes e depois do desenho.

| Princípios | Decisão no desenho | Prova exigida na entrega |
| --- | --- | --- |
| I · integridade | `BigDecimal`, BRL apenas, valor efetivo da transação. Cada item `BANK` carrega `transactionId`, rastreável até a transação. | Unitários de arredondamento (85% `HALF_EVEN`) e IT de moeda estrangeira. |
| II · não duplicação | Pareamento um-para-um em ponto único; instituição e manual prevalecem. Dashboard, aportes, patrimônio e metas não somam renda de investimentos (verificado em R10). | IT-2, IT-3, IT-6, IT-8 do [roteiro](quickstart.md). |
| III · isolamento | Todas as leituras recebem `userId` da sessão; `listForReporting`, posições e manuais já são escopados. `PATCH`/`DELETE` com ID de transação → 404. | IT-7 com dois titulares e tickers iguais. |
| IV, XIV · cifra e logs | Decifragem só em memória, sem persistir texto claro, sem log de descrição, valor ou ticker. | Revisão do diff e `SecretHandlingIT` sem regressão. |
| V · módulos | O serviço fica em `investments/application` e depende apenas de serviços de aplicação de `transactions`, `accounts` e `categories`, como o relatório de aportes já faz. | `ModuleBoundaryTest` sem nova exceção. |
| VI · persistência | Sem migration. | `git diff` sem `db/migration`. |
| VII · contrato | Enums com `BANK`, `investmentId` anulável, `transactionId` e `possibleDuplicate` ([api.md](contracts/api.md)). | `npm run openapi:check`. |
| VIII, IX · reuso e integração | Sync, fila, scheduler, retry, importação e idempotência intocados (G1/G3, FLOW-SYNC-CONNECTION, INV-FIN-023). | `git diff --stat` no escopo, `SyncJobIT`/`InvestmentImportIT` verdes. |
| X · automação explicável | Regra determinística e documentada; nada é gravado; a correção acontece no lançamento de origem. | Unitários de desempate e IT-5 (recategorização e correção). |
| XI · backend calcula | Totais, `byAsset` (valor, contagem, participação e ordem), supressão, tipo, atribuição e `possibleDuplicate` vêm da API. Sai do cliente a agregação por ativo atual (`addDecimals` e `Number` em `InvestmentIncomeSection`). O cliente só filtra a resposta da janela por posição para escolher o aviso. | IT de `byAsset`; teste de componente que exibe `byAsset` sem recalcular; revisão sem `addDecimals`/`Number(` sobre valores no componente. |
| XII, XIII · UX e testes | Matriz de copy fechada com asserts de presença e ausência ([interface.md](contracts/interface.md)); axe, teclado e breakpoints. | `npm run verify`, Playwright. |
| XV · documentação | ADR-0015 com a projeção em leitura, a precedência, as heurísticas de ticker/JCP, as tolerâncias e o adiamento do caixa ocioso. `docs/screens.md` e `docs/features.md` §14 refletem as três origens; sai a frase de `screens.md` que diz que proventos não entram no Dashboard. | `docs/adr/0015-proventos-conta-investimento.md`; revisão em `docs/review-checklist.md`. |

**Resultado** · Atendido no desenho, sem exceção constitucional, antes e depois da Fase 1.

## Riscos e tratamento

| Risco | Tratamento | Teste |
| --- | --- | --- |
| JCP líquido no banco e bruto na instituição ou no manual | Referências net, bruto e 85% do bruto para JCP. JCP é detectado no manual, na descrição da instituição ou no próprio crédito (R6). | Unitário de pareamento e cenário US2-5. |
| Dois proventos iguais no mesmo dia | Pares ordenados por `Δdias`, data e `transactionId`; seleção gulosa um-para-um (R6). | Unitário “1 referência × 2 créditos”. |
| Ticker ausente ou posição encerrada | Sem código → sem posição, sem pareamento, entra no total do período. Posições encerradas entram no índice; a ativa é preferida na mesma conexão (R4). | Unitários de atribuição; IT com crédito sem ticker. |
| Conta não marcada | Fora da leitura. O vazio descreve só o período, sem ação inexistente: a aba não tem filtro de período (FR-029). | IT-4; teste do vazio do período. |
| Copy que depende de controles inexistentes ou de outra tela | Verificado no código: sem filtro de período, formulário só no drawer, retorno de Transações com texto de Orçamentos. FR-024 a FR-026, FR-029 e FR-036 refletem isso. | Asserts de presença e ausência de [interface.md §7](contracts/interface.md). |
| Stub do cliente sem `BANK` | O stub recalcula a origem só com instituição e manual e ignora o período. Uma task amplia o stub antes dos testes de interface. | Fixture de tela preenchida ([interface.md §6](contracts/interface.md)). |
| Dupla contagem com o Dashboard | Cálculo do Dashboard intocado. Proventos de investimentos não alimentam Dashboard, aportes, patrimônio, metas nem snapshots. O tooltip `BANK` informa o efeito. | IT-8. |
| Mudança de categorização (F04) | Leitura em tempo de consulta. `invalidateDashboard` passa a invalidar `investments` no cliente (R11). | IT-5; teste de `invalidation.test.ts`. |
| Custo de `holdings()` chamado por patrimônio e metas | Medido no IT-9; agregação preguiçosa como contingência (R14). | IT-9. |

## Fase 0 · Pesquisa

Em [research.md](research.md): estado atual verificado no código e as decisões R1–R14, cada uma com alternativas.

## Fase 1 · Desenho e entregas

1. **Regra pura (FR-004 a FR-012, FR-035).** `BankIncomeMatcher`, com extração de ticker, tipo, atribuição e pareamento, sem Spring. Os unitários vêm primeiro (TDD). Ver [data-model.md](data-model.md).
2. **Agregação (FR-001 a FR-003, FR-013, FR-032 a FR-034).** `InvestmentIncomeAggregationService.ledger(userId)` lê as três fontes uma vez, aplica o matcher e devolve `ResolvedIncomeLedger`. `InvestmentQueryService.income`, `overview`, `holdingsAll` e `holding` passam a consumi-lo. `flows()` deixa de somar `INTEREST` em `income`, porque a renda vem do livro, e mantém compras e vendas.
3. **Contrato (FR-016 a FR-019, FR-023).** `InvestmentIncomeView.Item` ganha `transactionId` e `possibleDuplicate`; `investmentId` aceita nulo. `InvestmentIncomeView` ganha `byAsset`. Atualizar `InvestmentIncomeResponse`, o OpenAPI e os tipos gerados.
4. **Interface (FR-020 a FR-031, FR-035, FR-036).** Ampliar os stubs de teste para `BANK`. Ajustar `InvestmentSummary`, `InvestmentIncomeSection`, `InvestmentIncomeForm` (aviso via `GET /investments/income` na janela ±5 dias, com chave de cache própria), a descrição do drawer em `InvestmentsPage`, `TransactionsPage` (`returnTo` codificado para `/investments` e rótulo “Voltar para Investimentos”) e `lib/invalidation.ts`. `InvestmentHoldingDrawer` fica sem mudança de texto. Copy e asserts seguem [interface.md](contracts/interface.md).
5. **Aceitação.** Executar o [roteiro de validação](quickstart.md): unitários (inclusive `byAsset`), IT-1 a IT-10 e IT-1b, contrato, frontend, E2E e verificação real do SC-001. Atualizar a documentação.

## Estrutura do projeto

| Local | Responsabilidade |
| --- | --- |
| `server/src/main/java/com/deltafinance/investments/application/` | Novos `InvestmentIncomeAggregationService`, `BankIncomeMatcher` e `ResolvedIncomeLedger`; ajustes em `InvestmentQueryService` e `InvestmentIncomeView`. |
| `server/src/main/java/com/deltafinance/investments/api/` | `InvestmentIncomeResponse`, para mapear os novos campos. |
| `server/src/test/java/com/deltafinance/unit/investments/` | Unitários do matcher (novo pacote). |
| `server/src/test/java/com/deltafinance/integration/` | `InvestmentBankIncomeIT` (novo); ajustes em `InvestmentIncomeIT` e `InvestmentDashboardIT`. |
| `specs/001-finance/contracts/openapi.yaml`, `client/src/lib/api/schema.d.ts` | Contrato e tipos gerados. |
| `client/src/features/investments/components/` | `InvestmentSummary`, `InvestmentIncomeSection`, `InvestmentIncomeForm`, além de `labels.ts` para os rótulos de origem. |
| `client/src/features/transactions/pages/TransactionsPage.tsx`, `client/src/lib/invalidation.ts` | Retorno a Investimentos e invalidação. |
| `client/src/features/investments/__tests__/`, `client/e2e/investments.spec.ts` | Asserts de copy, interação, axe e teclado. |
| `client/src/test/investmentsApiStub.ts`, `client/src/features/investments/pages/InvestmentsPage.tsx` | Stub com `BANK` e fixture de tela preenchida; remoção da descrição do drawer. |
| `docs/adr/0015-proventos-conta-investimento.md` (novo), `docs/screens.md`, `docs/features.md`, `docs/roadmap/` | ADR da feature; origens dos proventos, regra de deduplicação e follow-ups. |

**Fora desta entrega** · `PluggySyncService`, `SyncScheduler`, fila, retry, importadores, `db/migration`, cálculo do Dashboard, `InvestmentContributionService` (follow-up do caixa ocioso), orçamento e recorrência.

## Artefatos desta fase

`plan.md`, `research.md`, `data-model.md`, `contracts/api.md`, `contracts/interface.md` e `quickstart.md`, em `specs/010-proventos-conta-investimento/`. A decomposição em tarefas fica para `/speckit-tasks`.
