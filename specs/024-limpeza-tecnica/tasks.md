# Tarefas — Limpeza técnica

**F18 · 024-limpeza-tecnica · 08/12/2026** · [Especificação](spec.md) · [Plano](plan.md) · [Pesquisa](research.md) · [Modelo](data-model.md) · [Contrato](contracts/api.md) · [Validação](quickstart.md) · [Linha de base](evidence/baseline.md)

Os caminhos partem da raiz do repositório. Cada fase é um incremento independente, publicado como commit próprio, reversível isoladamente e com os gates verdes sozinha. As fases seguem a prioridade da especificação: US1 e US2 são P1, US3 e US4 são P2, US5 é P3. Marcar as tarefas após execução e verificação.

**Ordem de execução:** Fase 1 → US1 → US2 → US3 → US4 → US5 → release. US3 pode ser antecipada em relação a US2; US4 fecha depois dos demais incrementos de backend.

## Escopo executado

Decisão do responsável do produto em 2026-12-08: executar **US3 (Fase 4)** e **US5 (Fase 6)**; US1, US2 e US4 foram consideradas desnecessárias nesta entrega e **não** foram executadas, junto das Fases 1 e 7 que dependem delas. As tarefas das áreas não executadas permanecem abertas e sem marcação. O resultado e a justificativa estão em [evidence/verification.md](evidence/verification.md#escopo-desta-execução).

## Fase 1 — Linha de base

- [ ] T001 Recompor e confirmar `specs/024-limpeza-tecnica/evidence/baseline.md`: contar classes em `server/src/main/java/com/deltafinance/maintenance`, serviços de reparo em `categories/application`, `transactions/application` e `invoices/application`, adaptadores e eventos entre `integrations` e `connections`, módulos em `server/src/test/java/com/deltafinance/architecture/ModuleBoundaryTest.java`, operações `deprecated: true` em `specs/001-finance/contracts/openapi.yaml` e telas legadas em `client/src/app/lazy-pages.ts`.
- [ ] T002 [P] Registrar em `specs/024-limpeza-tecnica/evidence/baseline.md` os números da invariante financeira com a base de desenvolvimento migrada: saldo por conta, total por fatura, patrimônio líquido, proventos do mês e totais de Início, Orçamento e Transações para os três recortes fixos.
- [ ] T003 [P] Levantar, nos logs de produção e de desenvolvimento, a execução **não simulada** de cada uma das nove propriedades listadas em `evidence/baseline.md` e anotar por base: data, versão e resultado. Rotina sem evidência em alguma base entra em T006.
- [ ] T004 Registrar em `evidence/baseline.md` o estado dos gates antes da entrega (`./mvnw verify` em `server/`, `npm run verify` e `npm run openapi:check` em `client/`), com as falhas conhecidas que o baseline já carrega.

## Fase 2 — US1 · Rotinas históricas aposentadas (P1)

**Entrega verificável:** subir a aplicação sem nenhuma propriedade de manutenção e não encontrar nenhuma classe de manutenção no artefato, com o ADR provando a execução prévia de cada rotina.

- [ ] T005 [US1] Publicar `docs/adr/0025-manutencao-historica-aposentada.md` com contexto, decisão, tabela por rotina (propriedade, serviço, base, data, versão, registros afetados, destino: aposentada ou convertida em migração) e a lista das operações permanentes que não são históricas (`KeyRotationRunner`, `AssistedPasswordResetRunner`). Conferir a numeração após `docs/adr/0024-simplificacoes-de-baixo-risco.md` no merge.
- [ ] T006 [US1] Para cada rotina sem evidência, criar migração Java Flyway idempotente em `server/src/main/java/db/migration/V041__<Reparo>.java` — o pacote `db.migration` é exigido por `spring.flyway.locations: classpath:db/migration` em `server/src/main/resources/application.yml`. Aplicar o predicado de defeito das linhas ainda não corrigidas e derivar dos dados os parâmetros que hoje vêm por propriedade (`accountReference`, `fromBillMonth`, `untilBillMonth`).
- [ ] T007 [P] [US1] Cobrir as migrações de reparo em `server/src/test/java/com/deltafinance/integration/MigrationIT.java`: banco vazio, banco já migrado, reaplicação sem efeito e dado corrigido pelo titular preservado.
- [ ] T008 [US1] Desacoplar `server/src/test/java/com/deltafinance/integration/TransferCategoryIT.java` do serviço de backfill: substituir o `@Autowired InternalTransferCategoryBackfillService` e a chamada `backfillUser(userId, false)` por cenário montado pelo fluxo de importação e correção, que é o caminho existente em produção.
- [ ] T009 [US1] Remover o pacote `server/src/main/java/com/deltafinance/maintenance/` inteiro, com as nove rotinas, e confirmar que nenhuma propriedade `delta.categories.*`, `delta.transactions.*`, `delta.cards.backfill` ou `delta.invoices.payment-allocation-repair` permanece referenciada.
- [ ] T010 [P] [US1] Remover `CategoryConsolidationService.java` e `InvestmentCategoryRenameService.java` de `server/src/main/java/com/deltafinance/categories/application/`, movendo para o ADR ou para `docs/features.md` apenas a descrição do efeito já aplicado.
- [ ] T011 [P] [US1] Remover de `server/src/main/java/com/deltafinance/transactions/application/`: `SalaryCategoryBackfillService.java`, `InternalTransferCategoryBackfillService.java`, `CardPaymentCategoryBackfillService.java` e `PendingDuplicateCleanupService.java`.
- [ ] T012 [P] [US1] Remover de `server/src/main/java/com/deltafinance/invoices/application/`: `CurrencyConversionRepairService.java`, `PaymentAllocationRepairService.java` e `PendingCardBackfillService.java`.
- [ ] T013 [US1] Retirar de `docs/operations.md` a seção "Manutenção histórica" e a tabela de propriedades, e de `docs/features.md` §10 a menção ao backfill interno de transferências, mantendo o texto sobre reconciliação de categorias que continua válido.
- [ ] T014 [US1] Verificar o incremento: `grep -rn "com.deltafinance.maintenance" server/src` sem resultado, `./mvnw verify` verde e `./mvnw -Dit.test=MigrationIT,TransferCategoryIT,ExportIT verify` verde.

## Fase 3 — US2 · Um banco por titular (P1)

**Entrega verificável:** cadastrar uma conexão de um banco e tentar cadastrar um segundo item do mesmo banco no mesmo titular; a segunda tentativa é recusada com 422 e a reconexão do item existente continua funcionando.

- [ ] T015 [P] [US2] Adicionar `CONNECTION_DUPLICATE_INSTITUTION` em `server/src/main/java/com/deltafinance/shared/errors/ErrorCode.java` e incorporar a recusa `422` ao contrato em `specs/001-finance/contracts/openapi.yaml`, conforme `contracts/api.md`, sem tocar na precedência de `ITEM_ALREADY_CONNECTED`, `CONNECTION_LIMIT_REACHED` e `INTEGRATION_INCOMPLETE`.
- [ ] T016 [US2] Criar a migração `server/src/main/resources/db/migration/V040__sync_run_quota_estimate.sql` com `sync_run.quota_estimate integer not null default 0` e o campo correspondente em `server/src/main/java/com/deltafinance/connections/domain/SyncRun.java`, preenchido a partir dos contadores já existentes ao final de cada execução em `server/src/main/java/com/deltafinance/connections/application/SyncJobService.java`.
- [ ] T017 [US2] Implementar a verificação de instituição duplicada em `server/src/main/java/com/deltafinance/connections/application/ConnectionService.java`: decifrar `institution_name_enc` das conexões do titular (via `EncryptedValueReader`), normalizar aparência, caixa e espaços, ignorar `ITEM_UNAVAILABLE` e lançar `ApiException(HttpStatus.UNPROCESSABLE_ENTITY, ErrorCode.CONNECTION_DUPLICATE_INSTITUTION, ...)` em `add(UUID, String, boolean)` e em `updateItemId(UUID, UUID, String)` quando a instituição já estiver ativa em **outro** item. Item sem instituição informada não bloqueia.
- [ ] T018 [US2] Escrever a mensagem da recusa nomeando o banco, explicando as cotas do Open Finance e indicando a reconexão do item existente como caminho correto, sem incluir itemId, credencial ou valor financeiro — `server/src/main/java/com/deltafinance/connections/application/ConnectionService.java` e o texto correspondente em `client/src/lib/labels.ts` se houver tratamento dedicado.
- [ ] T019 [US2] Criar `server/src/test/java/com/deltafinance/integration/ConnectionDuplicateInstitutionIT.java` cobrindo: cadastro duplicado recusado com 422; troca de itemId para instituição já ativa recusada; reconexão do mesmo item aceita com histórico preservado; conexão `ITEM_UNAVAILABLE` não bloqueando; instituição desconhecida não bloqueando; dois titulares com o mesmo banco convivendo; precedência de `ITEM_ALREADY_CONNECTED` e de `CONNECTION_LIMIT_REACHED`; dois cadastros simultâneos resultando em um aceito e um 422.
- [ ] T020 [P] [US2] Cobrir `quota_estimate` em `server/src/test/java/com/deltafinance/integration/SyncJobIT.java`: preenchido por execução, maior ou igual a zero, zerado em execução sem leitura de produto, sem itemId nem valor financeiro na resposta.
- [ ] T021 [US2] Verificar o incremento: `npm run openapi:check` sem diff em `client/`, `./mvnw -Dit.test=ConnectionDuplicateInstitutionIT,SyncJobIT,ConnectionLimitIT,ConnectionRemovalIT verify` e os totais da invariante inalterados.

## Fase 4 — US3 · Telas antigas removidas e endereços preservados (P2)

**Entrega verificável:** percorrer o inventário de endereços legados e chegar ao destino atual, sem nenhuma referência às telas removidas no cliente.

- [X] T022 [P] [US3] Cobrir em `client/src/app/__tests__/legacy-redirects.test.tsx` e `client/src/app/__tests__/router.test.tsx` o inventário de `evidence/baseline.md`: `/reconciliation`, `/cards`, `/cards/:accountId/invoices` com `tab=settings` e `tab=transactions`, `/invoices/:id` com `month`, `itemId`, `paymentId`, `returnTo` e o caso de fatura inexistente sem redirecionamento arbitrário.
- [X] T023 [US3] Remover `client/src/features/reconciliation/pages/ReconciliationPage.tsx` e `client/src/features/reconciliation/__tests__/ReconciliationPage.test.tsx`, e retirar a exportação `ReconciliationPage` de `client/src/app/lazy-pages.ts`. Manter a rota `reconciliation` em `client/src/app/router.tsx` apontando para o redirecionamento.
- [X] T024 [US3] Remover `client/src/features/invoices/pages/InvoicesPage.tsx` e `client/src/features/invoices/__tests__/InvoicesPage.test.tsx`, e retirar a exportação `InvoicesPage` de `client/src/app/lazy-pages.ts`. Preservar os demais blocos de `client/src/features/invoices/` consumidos por `CardDetailPage` e `InvoiceLegacyRedirect`.
- [X] T025 [US3] Confirmar em `client/src/app/router.tsx` e `client/src/app/legacy-redirects.tsx` que `cards/:accountId/invoices` e `invoices/:id` continuam como adaptadores, sem nova rota, e que `client/src/components/layout/navigation.ts` mantém `NAVIGATION_ITEMS` plano com os seis destinos.
- [X] T026 [US3] Registrar em `specs/024-limpeza-tecnica/evidence/verification.md` a decisão sobre `TimeSeriesChart` e `CategoryChart`: permanecem em "Ver análise" nesta entrega, com a data de revisão, salvo se houver uso registrado igual a zero no período.
- [X] T027 [P] [US3] Ajustar `docs/screens.md` removendo as seções das telas excluídas ("Faturas do cartão — componente legado" e a entrada correspondente em "Confirmar transferências") e mantendo a descrição dos endereços legados, que continuam resolvendo.
- [X] T028 [US3] Ajustar `client/e2e/auditRoutes.ts` para refletir a nomenclatura atual (contas fixas em vez de previsões) e manter os caminhos legados de `/cards/:accountId/invoices`, `/invoices/:id` e `/reconciliation` como cobertura dos adaptadores; conferir que `client/e2e/invoices.spec.ts`, `client/e2e/reconciliation.spec.ts` e `client/e2e/manual-reconciliation.spec.ts` já navegam por esses caminhos e continuam verdes sem alteração.
- [X] T029 [US3] Verificar o incremento: `grep -rn "ReconciliationPage\|InvoicesPage" client/src` sem resultado, `npm run test -- src/app/__tests__` e `npm run test:e2e -- e2e/navigation.spec.ts e2e/invoices.spec.ts e2e/reconciliation.spec.ts` verdes.

## Fase 5 — US4 · Módulo `banking` e operações obsoletas removidas (P2)

**Entrega verificável:** percorrer credenciais, cadastro, sincronização, qualidade, renomeação e remoção de conexão e obter respostas idênticas às da linha de base, com `ModuleBoundaryTest` verde sobre `banking` e as quatro operações obsoletas fora do contrato.

- [ ] T030 [P] [US4] Criar `server/src/main/java/com/deltafinance/banking/` com `api`, `application`, `domain` e `infrastructure`, e mover `integrations/{api,application,domain,infrastructure,web}` para `banking/{api,application,domain,infrastructure}` no primeiro commit do incremento, sem alterar código interno além de pacote e imports.
- [ ] T031 [US4] No segundo commit, distribuir `server/src/main/java/com/deltafinance/connections/`: `api`, `config` e `domain` vão para `banking/{api,config,domain}`; as classes de `connections/application` vão para `banking/connections` (conexão, item, qualidade de conexão), `banking/sync` (sincronização, execução e fila) e `banking/quality` (cobertura e frescor). `ConnectionController`, `SyncController` e `IntegrationController` mantêm caminho, payload e códigos.
- [ ] T032 [US4] Dissolver as classes adaptadoras: remover `banking/application/ConnectionCounterAdapter.java` e a porta `ConnectionCounter`, substituindo por chamada direta em `IntegrationService`; remover `ConnectionStatusAdapter`, `ConnectionNameAdapter`, `ConnectionReservedBalanceTreatmentAdapter`, `AccountBalanceQualityAdapter` e `CardBillImportQualityAdapter` fazendo o serviço de `banking` implementar diretamente as portas de `server/src/main/java/com/deltafinance/accounts/application/` — as portas permanecem, para não criar ciclo entre módulos.
- [ ] T033 [US4] Substituir `IntegrationDisconnectedEvent` e `IntegrationCredentialsUpdatedEvent` por chamadas diretas nos pontos que hoje publicam e nos `IntegrationDisconnectedListener`/`IntegrationCredentialsUpdatedListener`, removendo as classes de evento e os listeners.
- [ ] T034 [US4] Atualizar `server/src/test/java/com/deltafinance/architecture/ModuleBoundaryTest.java`: trocar `com.deltafinance.integrations..` e `com.deltafinance.connections..` por `com.deltafinance.banking..` em `BUSINESS_MODULES` e `FINANCIAL_MODULES`, mantendo as demais regras intactas e sem nova exceção.
- [ ] T035 [P] [US4] Mover `server/src/test/java/com/deltafinance/unit/integrations/PluggyDataClientTest.java` e os testes de `unit/connections/` para `unit/banking/`, e ajustar imports em `server/src/test/java/com/deltafinance/integration/*.java` que hoje referenciam `com.deltafinance.integrations..` ou `com.deltafinance.connections..` — inclusive `ContractSurfaceIT`.
- [ ] T036 [US4] Remover as quatro operações obsoletas: `GET /budgets/months/{month}/entries` em `server/src/main/java/com/deltafinance/budgets/api/`, `GET /investments/contributions` em `investments/api/`, `PUT /accounts/{id}/reserved-balance-treatment` em `accounts/api/AccountController.java` com o serviço correspondente, e `POST /invoices/{id}/reconcile-provider` em `invoices/api/`. Avaliar também `PUT /connections/{id}/reserved-balance-treatment`: o endpoint só aparece em `server/src/test/java/com/deltafinance/integration/ReservedBalanceIT.java` e em `client/src/features/integration/__tests__/ConnectionsList.test.tsx`, sem consumidor de produto. Se a decisão for removê-lo, ele entra no contrato, nos handlers e nos testes do mesmo incremento.
- [ ] T037 [US4] Remover as quatro operações de `specs/001-finance/contracts/openapi.yaml`, regenerar `client/src/lib/api/schema.d.ts` e confirmar `npm run openapi:check` sem diff. Antes de remover, buscar em `client/src` por chamadas fora de `schema.d.ts` e ajustar o que aparecer.
- [ ] T038 [US4] Atualizar `server/src/test/java/com/deltafinance/integration/ContractSurfaceIT.java`: substituir `operacoesObsoletasContinuamNoContratoMarcadasComoObsoletas` pela asserção de que as quatro operações não existem mais no contrato nem entre os handlers registrados.
- [ ] T039 [P] [US4] Ajustar os testes que chamam as operações removidas: `server/src/test/java/com/deltafinance/integration/ReservedBalanceIT.java`, `ReservedBalanceFallbackIT.java`, `WealthIT.java` e os testes de cliente `client/src/features/accounts/__tests__/AccountDetail.test.tsx` e `client/src/features/integration/__tests__/ConnectionsList.test.tsx`, que hoje simulam `PUT .../reserved-balance-treatment`.
- [ ] T040 [US4] Verificar o incremento: `./mvnw verify` verde (Spotless, SpotBugs, ArchUnit, Testcontainers), `./mvnw -Dit.test=PluggyIntegrationSetupIT,ConnectionQualityIT,ConnectionStateIT,SyncJobIT,ImportIntegrityIT,ContractSurfaceIT verify` verde e `npm run verify` verde.

## Fase 6 — US5 · Documentação alinhada aos seis destinos (P3)

**Entrega verificável:** a documentação cita apenas destinos existentes e o mapa telas ↔ funcionalidades fecha com as rotas do produto.

- [X] T041 [P] [US5] Atualizar `docs/features.md`: remover a seção "Manutenção histórica" de `operations.md` já tratada em T013, corrigir §12 (reconciliação agora confirmação automática com "A confirmar"), §15 (patrimônio dentro de Investimentos) e §10 (sem backfill), e conferir os seis destinos.
- [X] T042 [P] [US5] Atualizar `docs/screens.md` além de T027: mapa telas ↔ funcionalidades com `/dashboard`, `/transactions`, `/accounts`, `/budgets`, `/investments`, `/settings` e suas abas; cada endereço citado resolve no produto.
- [X] T043 [P] [US5] Atualizar a seção Funcionalidades de `README.md` para descrever o produto atual: seis destinos, cartão e fatura em uma página, correspondências automáticas, rendimento mensal, metas com fonte única, tags, ignorar nas análises e ausência de manutenção manual.
- [X] T044 [US5] Verificar a documentação: nenhum dos três arquivos cita `ReconciliationPage`, `InvoicesPage`, `delta.categories.*`, `delta.transactions.pending-dedup`, `delta.cards.backfill` ou `delta.invoices.payment-allocation-repair`.

## Fase 7 — Release e transversais

- [ ] T045 Preencher `specs/024-limpeza-tecnica/evidence/verification.md` com a comparação antes/depois: contagem de rotinas, serviços de reparo, adaptadores, eventos, módulos e operações obsoletas; resultado da verificação dos endereços legados; decisão sobre os gráficos; e os números da invariante financeira ao centavo.
- [ ] T046 [P] Confirmar isolamento entre titulares em `server/src/test/java/com/deltafinance/integration/` para as operações tocadas: conexão, integração, sincronização, qualidade e as operações removidas respondendo 404 quando existirem.
- [ ] T047 [P] Rodar a matriz de acessibilidade das telas tocadas em 320, 375, 768 e 1280 px, temas claro e escuro, com a máscara ativa e navegação por teclado, registrando o resultado em `evidence/verification.md`.
- [ ] T048 Rodar os gates completos: `./mvnw verify` em `server/`, `npm run verify` e `npm run openapi:check` em `client/`, `npm run test:e2e` e uma subida limpa do Compose de desenvolvimento sem propriedade de manutenção.
- [ ] T049 Confirmar os critérios de sucesso da especificação (SC-001 a SC-009) e atualizar `specs/024-limpeza-tecnica/checklists/requirements.md` com o resultado da revisão.

## Dependências

```text
Fase 1 (T001–T004)
  └── US1 (T005–T014)
        ├── US2 (T015–T021) ── precisa de T015 (contrato e código de erro) antes de T017
        │     └── US3 (T022–T028)  [independente de T017; pode correr em paralelo por arquivos distintos]
        └── US4 (T030–T040) ── depende de T036–T037 (contrato) e de T013 (docs de operações)
              └── US5 (T041–T044) ── depende de T013, T027 e T036
                    └── Release (T045–T049)
```

## Oportunidades de paralelismo

- `T002`, `T003`, `T004` em paralelo com `T001`.
- `T010`, `T011`, `T012` em paralelo: pacotes distintos, sem arquivos compartilhados.
- `T007` em paralelo com `T009`–`T012`: teste e remoção em arquivos diferentes.
- `T020` e `T019` em paralelo; `T021` só depois dos dois.
- `T022` em paralelo com `T023`/`T024`: teste e remoção de arquivos distintos.
- `T035` e `T039` em paralelo com `T034` e `T038`.
- `T041`, `T042` e `T043` em paralelo: três arquivos de documentação distintos.

## Escopo mínimo (MVP)

US1 sozinha já entrega o maior valor da fase: o produto deixa de carregar nove rotinas e nove serviços de reparo, com prova documentada de que cada base recebeu o que precisava. Se o incremento for publicado isolado, os demais continuam válidos, porque nenhum depende de código removido em US1.

## Notas

- Nenhuma tarefa altera cálculo financeiro. Se alguma alterar um número, a tarefa está errada e deve ser revista antes de seguir.
- Migração de reparo só existe para rotina sem evidência de execução (T003 → T006), e a exceção de manter a rotina é documentada no ADR, conforme a governança da constituição.
- As portas declaradas em `accounts/application` não são removidas: `banking` depende de `accounts` para importar contas, e a dependência inversa criaria ciclo vedado pelo princípio V.
- Nenhuma tabela, coluna ou dado existente é apagado nesta entrega. A remoção física de colunas que perderam uso pertence a uma fase posterior, com migração própria.
