# Quickstart — F01: semântica de atualização e qualidade dos dados bancários

**Feature**: `specs/003-bank-data-freshness`
**Objetivo**: validar a implementação da F01 de ponta a ponta, sem usar dados
reais, sem contatar a Pluggy real e sem editar migrations antigas.

## Pré-requisitos

- Java 25 (Temurin) e Maven Wrapper do repositório.
- Docker disponível para Testcontainers/PostgreSQL 18.
- Node.js 24 e npm 11 no `client/`.
- Nenhuma credencial real da Pluggy em variáveis, fixtures ou logs.
- Branch de trabalho: `feature/roadmap-f01-bank-freshness`.
- Feature dir: `specs/003-bank-data-freshness/`.

## 1. Validar o contrato e o modelo antes de codar

Leia, nesta ordem:

1. [`spec.md`](./spec.md)
2. [`plan.md`](./plan.md)
3. [`research.md`](./research.md)
4. [`data-model.md`](./data-model.md)
5. [`contracts/connection-quality.md`](./contracts/connection-quality.md)

Confirme no código atual:

- `PluggyModels.PluggyItem` já tem `lastUpdatedAt`, `resourcesCollectedAt`,
  `hasResourcesPendingAuthorization`, `nextAutoSyncAt`.
- `PluggyDataClient.listItemResources` existe.
- `PluggyConnection.defaultWindowFrom` usa `lastSyncAt` para 12 meses/7 dias.
- `InvestmentImportService` já grava `provider_investment_sync`.
- O último número de migration é `V019`.

## 2. Migration

Depois de implementar a V020:

```bash
cd server
./mvnw -B --no-transfer-progress -Dit.test=MigrationIT failsafe:verify
```

Esperado:

- banco vazio migra até V020;
- banco migrado até V019 aceita V020;
- reaplicação não deixa pendências;
- `connection_product_status` existe com unique/FK/checks;
- colunas de qualidade existem em `pluggy_connection`;
- nenhuma migration antiga foi alterada.

## 3. Testes unitários da política e normalização

```bash
cd server
./mvnw -B --no-transfer-progress \
  -Dtest=ConnectionQualityPolicyTest,ConnectionCoverageNormalizerTest,PluggyConnectionQualityTest \
  test
```

Esperado:

- matriz de estados/precedência;
- `nextAutoSyncAt=null` não gera erro;
- timestamp do provedor ausente não vira `clock.now()`;
- lista de recursos vazia + `resourcesCollectedAt` nulo = `UNKNOWN`;
- lista vazia + página completa + `resourcesCollectedAt` preenchido =
  `NOT_SHARED`;
- página truncada/endpoint não suportado = `UNKNOWN`, não `NOT_SHARED`;
- saúde da conexão e qualidade não se sobrescrevem.

## 4. Testes de integração de qualidade e regressão de sync

```bash
cd server
./mvnw -B --no-transfer-progress \
  -Dit.test=ConnectionQualityIT,SyncRecoveryIT,ConnectionStateIT,SyncJobIT,ImportIntegrityIT,InvestmentImportIT \
  failsafe:integration-test failsafe:verify
```

Esperado:

- `GET /connections` retorna `quality` com os timestamps distintos;
- `GET /connections/{id}/quality` retorna 200 para titular, 404 para outro
  usuário e 401 sem sessão;
- cobertura accounts/cards/investments/transactions com estados
  available/pending/unavailable/unknown/not-shared;
- falha/lista vazia/leitura truncada preservam dados financeiros e cobertura
  anterior;
- job ativo → `IMPORT_PENDING`;
- rate limit → `TEMPORARY_ERROR`;
- segunda sync não duplica linhas de status;
- investimentos continuam funcionando sem alteração de comportamento.

## 5. Contrato OpenAPI e tipos

```bash
cd client
npm run openapi:lint
npm run openapi:types
npm run openapi:check
```

Esperado:

- `GET /connections/{id}/quality` presente no contrato;
- `Connection.quality`, `ConnectionQualityDetail`, `ConnectionProductQuality` e
  `SyncStatus.overallQuality` documentados;
- `client/src/lib/api/schema.d.ts` regenerado sem diff pendente;
- `ContractSurfaceIT` verde.

## 6. Frontend

```bash
cd client
npm run test -- ConnectionsList SyncStatus ConnectionQualityDrawer
npm run typecheck
npm run lint
npm run format:check
```

Esperado:

- três timestamps com rótulos “Sincronização no provedor”, “Consulta do Delta” e
  “Importação local concluída”;
- campos nulos como “não informado”; `nextAutoSyncAt` nulo como “não se aplica”;
- saúde e qualidade em badges separados;
- CTA “Verificar dados disponíveis” com helper text que não promete refresh;
- drawer com cobertura por produto, contagens, ações e transações como produto
  dependente;
- `expectNoA11yViolations` no drawer/cards;
- nenhuma mensagem “Atualizado” baseada apenas em sucesso local.

## 7. E2E e screenshots

```bash
cd client
npm run test:e2e -- integration-setup.spec.ts
npm run test:e2e -- a11y.spec.ts
npm run screenshots
```

Esperado:

- cenário de conexão com provedor/Delta/importação distintos;
- cobertura pendente/desconhecida visível;
- drawer acessível por teclado;
- CTA manual sem promessa de atualização bancária;
- screenshots atualizados nos breakpoints afetados;
- axe sem violações críticas.

## 8. Gates completos

```bash
cd server
./mvnw verify

cd ../client
npm run verify
npm run format:check
```

Esperado:

- `KF-001`–`KF-003` continuam sendo as únicas falhas de `InvoiceIT`, com os
  mesmos valores do snapshot 2026-11-22;
- nenhuma falha nova;
- `ContractSurfaceIT`, `MigrationIT`, `ConnectionQualityIT`,
  `SyncRecoveryIT`, `SyncJobIT`, `ConnectionStateIT` verdes;
- `npm run verify` e `format:check` verdes;
- `openapi:check` verde.

Se `InvoiceIT` falhar de forma diferente, **não** classificar como preexistente:
comparar com [`baseline-qa.md`](../002-baseline-inventory/baseline/baseline-qa.md)
e [`evidence/qa/backend.md`](../002-baseline-inventory/baseline/evidence/qa/backend.md)
antes de qualquer conclusão.

## 9. Validação manual restante (não automatizável)

Quando houver acesso a uma instalação com Item proxy Meu Pluggy real:

1. Abrir a conexão e conferir:
   - “Sincronização no provedor” (se `lastUpdatedAt` vier);
   - “Consulta do Delta”;
   - “Importação local concluída”;
   - “Lista de recursos” (provedor/Delta), quando aplicável.
2. Confirmar que `nextAutoSyncAt=null` aparece como “não se aplica”.
3. Conferir cobertura de contas/cartões/investimentos e a nota de transações.
4. Simular falha do provedor e confirmar que saldos/transações anteriores
   permanecem e o resumo fica erro/parcial/desconhecido.
5. Confirmar que a ação manual diz que apenas consulta/importa dados já
   disponibilizados.
6. Registrar payload sanitizado (sem itemId, token, valor ou descrição) e a data
   em `docs/runbooks/pluggy-acceptance.md`/ticket do proprietário.

**Limitação**: sem essa validação, a semântica de `lastUpdatedAt` permanece
documentada como “sincronização no provedor”, não como atualização bancária; e a
cobertura de conectores não-Open-Finance pode ficar `UNKNOWN`.

## 10. Critérios de aceite da validação

- [ ] Migração V020 em banco vazio e migrado.
- [ ] Política de qualidade testada (nulos, futuros, antigos, parciais,
      desconhecidos).
- [ ] Cobertura por produto sem inferir `NOT_SHARED` de página incompleta.
- [ ] `nextAutoSyncAt=null` sem erro.
- [ ] Nenhum timestamp de origem fabricado.
- [ ] Falha/lista vazia/parcial preserva dados e cobertura anterior.
- [ ] Dois usuários isolados (404 para terceiro).
- [ ] OpenAPI/schema.d.ts sincronizados.
- [ ] UI acessível e sem promessa de refresh.
- [ ] `KF-001`–`KF-003` comparados e registrados.
- [ ] Documentação/ADR/runbook atualizados.

## 11. Execução da implementação (2026-11-23)

Executado nesta branch:

```bash
(cd server && ./mvnw -q -DskipTests compile)
(cd server && ./mvnw -q test)                                  # 133 unit/API/arch, 0 falhas
(cd server && ./mvnw -q -Dit.test=MigrationIT failsafe:integration-test failsafe:verify)
(cd server && ./mvnw -q -Dit.test=ContractSurfaceIT failsafe:integration-test failsafe:verify)
(cd server && ./mvnw -q -Dit.test=ConnectionQualityIT,ConnectionCoverageIT,ConnectionQualityStatesIT failsafe:integration-test failsafe:verify)
(cd server && ./mvnw -q -Dit.test=ItemIdChangeIT,ExportIT failsafe:integration-test failsafe:verify)
(cd client && npm run typecheck && npm run lint && npm run test)
```

Resultados: os gates acima passaram. `npm run openapi:check` localmente acusa
diff esperado porque `openapi.yaml` e `schema.d.ts` regenerado ainda não foram
commitados. `./mvnw verify` completo terminou com exatamente as três falhas
preexistentes `KF-001`–`KF-003` de `InvoiceIT` e nenhuma falha nova. A validação
manual do Item proxy real permanece pendente.

**Validação de usabilidade (SC-003/SC-007)**: não houve recrutamento de 5
participantes nesta execução. Nenhum dos dois critérios é declarado cumprido; a
limitação fica registrada para uma validação futura com os rótulos “sincronização
no provedor”, “importação local” e “desconhecido”.

**Gates executados**: `npm run test:e2e` (91/91) e `npm run screenshots`
(230/230) passaram após a implementação; `npm run test` (222/222),
`npm run format:check`, `npm run typecheck` e `npm run lint` passaram.
