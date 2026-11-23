# Implementation Plan: F02 — Jornada de instituições conectadas

**Branch**: `004-connected-institutions-journey` | **Date**: 2026-11-23 | **Spec**: [`spec.md`](./spec.md)

**Input**: Feature specification from `specs/004-connected-institutions-journey/spec.md`

**Nota**: este plano não implementa código. Ele define fluxo, componentes,
contrato, segurança, erros, testes, evidências visuais e compatibilidade da F02.

## Summary

A F02 transforma a área de integração existente em uma jornada centrada em
**instituições conectadas**. A pessoa começa em Contas, Cartões ou no Dashboard
vazio, entende que a autorização acontece no Meu Pluggy, configura as
credenciais apenas quando necessário, informa o código da conexão (Item ID),
valida o Item e vê o resultado sem esperar a importação inicial terminar.

A solução é prioritariamente frontend e reutiliza o backend atual:

1. evolui `IntegrationSetupPage` para a página central “Instituições
   conectadas”, mantendo `/settings/integration`;
2. adiciona um wizard de página inteira em
   `/settings/integration/connect`, retomável por `from`/`step` na URL, sem
   persistir Client Secret ou Item ID;
3. adiciona `Conectar instituição` como CTA primária em Contas, Cartões e
   Dashboard vazio;
4. reutiliza credenciais, validação, fila, scheduler, qualidade/cobertura da F01
   e operações existentes;
5. adiciona um parâmetro opcional `enqueueInitialImport=true` em
   `POST /connections` para validar o Item, persistir a conexão, enfileirar
   `SYNC_CONNECTION` e responder sem importar contas/transações na requisição;
6. mantém o comportamento síncrono como padrão para compatibilidade;
7. exibe contagens separadas de contas/cartões, cobertura, sincronização no
   provedor e conclusão da importação local;
8. preserva a distinção entre desativar (histórico preservado) e excluir
   (transações importadas apagadas; notas/categorizações em metadados
   históricos com `V021` aditiva);
9. cobre entradas, wizard, resultado e administração com testes de componente,
   integração, contrato, E2E, acessibilidade e screenshots.

## Technical Context

**Language/Version**: Java 25; Spring Boot 4.1.2; Spring Security; Spring Data
JPA; TypeScript 6.0; React 19.3; Vite 8.3; Tailwind CSS 4.3.

**Primary Dependencies**: PostgreSQL 18.6 + Flyway; TanStack Query 5; React
Router 8; OpenAPI 3.1; JUnit 5; Testcontainers 2; MockWebServer/`PluggyStub`;
Vitest; Testing Library; Playwright; axe.

**Storage**: PostgreSQL. Nova migration aditiva `V021` para
`connection_deletion_metadata` (metadados históricos de exclusão); nenhuma
migration existente pode ser editada. `MigrationIT` cobre banco vazio e banco
migrado até `V020`.

**Testing**: testes unitários de estado/mapeamento; testes de componente
(Vitest/Testing Library); integração backend com Testcontainers e
`PluggyStub`/`MockWebServer`; contrato OpenAPI; E2E Playwright; acessibilidade
axe; screenshots responsivos.

**Target Platform**: aplicação web self-hosted via Docker Compose; SPA
responsiva em desktop/tablet/mobile; instalação familiar/LAN, sem finalidade
comercial.

**Project Type**: aplicação web existente, monólito modular Spring Boot
(`server/`) + SPA React (`client/`).

**Performance Goals**:

- `POST /connections?enqueueInitialImport=true` responde depois da validação do
  Item, sem executar a importação de contas/transações e sem coletar a lista de
  recursos/cobertura na requisição;
- a pessoa consegue navegar imediatamente após o `201`;
- a importação inicial e a coleta de cobertura usam a fila/worker existentes,
  sem novo worker ou broker;
- a página central não cria N+1: o detalhe de qualidade é buscado somente para
  o resultado da conexão recém-criada e sob demanda ao expandir um card;
- atualização de estado da importação por refetch das query keys existentes
  enquanto houver job ativo, sem WebSocket/SSE e sem promessa de tempo real.

**Constraints**:

- não presumir Pluggy Connect comercial, Connect Token, descoberta automática de
  Items ou criação de Item por endpoint;
- reutilizar o fluxo pessoal Meu Pluggy baseado em Item ID;
- Client Secret write-only; nunca em URL, storage, log, telemetria ou screenshot;
- Item ID mascarado em todas as respostas e telas após a gravação;
- uma única CTA primária por contexto;
- manter rotas existentes e compatibilidade de `POST /connections` sem o novo
  parâmetro;
- não alterar cálculos financeiros, faturas, reconciliação, scheduler, retry,
  deduplicação ou semântica de `sync_job`/`sync_run`;
- não prometer atualização bancária imediata ou em tempo real;
- WCAG 2.1 AA, teclado, leitor de tela e alvos de 44 px no mobile;
- não criar endpoint de listagem/descoberta de Items;
- contrato OpenAPI explícito e `schema.d.ts` regenerado.

**Scale/Scope**: instalação familiar, limite padrão de 5 conexões por usuário
(`delta.pluggy.connection-limit`), múltiplos usuários independentes, sem
compartilhamento de conexões. A F02 é uma jornada de UI + uma opção de execução
assíncrona na API existente; não cria domínio financeiro novo.

## Baseline e evidência

Snapshot: `specs/002-baseline-inventory/baseline/`, commit
`a6eef76310483596b8be504a909191811ec31b50`, data 2026-11-22. A branch corrente
foi conferida no commit `e77b669ae9f030f058db5164b96d7c86941ae905` (F01
aplicada), com OpenAPI de 65 paths/88 operações.

| ID | Relação com a F02 | Uso no plano |
| --- | --- | --- |
| `INV-007` | Conexões, fila durável, scheduler, estados e limite | Reutilizar `SyncJobService`, `SyncScheduler`, `PluggySyncService`, estados e retry; nenhuma reescrita. |
| `INV-008` | Credenciais Meu Pluggy, validação, cliente HTTP, cache/rate limit | Reutilizar `IntegrationService`, `PluggyAuthClient`, `PluggyDataClient`, `PluggyRateLimiter`; preservar validação antes de substituir. |
| `INV-030` | Frontend `integration`: página, formulário, lista, limite, status | Evoluir `IntegrationSetupPage`, `ConnectionForm`, `ConnectionsList`, `ConnectionLimitNotice`, `SyncStatusPanel`; não duplicar. |
| `INV-031` | OpenAPI 64/87 no snapshot; 65/88 na branch com F01 | Adicionar apenas o parâmetro opcional; regenerar tipos; não criar path de descoberta. |
| `FLOW-SYNC-CONNECTION` | Cadastro, importação, idempotência, retry, cancelamento e estados | A importação inicial assíncrona usa o mesmo fluxo; não cria pipeline paralelo. |
| `evidence/flows/sync-connection.md` | `ConnectionService.add` importa de forma síncrona; estados e testes | Evidência da lacuna e da regressão obrigatória ao introduzir o modo assíncrono. |
| `G3` | Preservar importação bancária e mocks | Nenhuma chamada real à Pluggy; usar `PluggyStub`/`MockWebServer`; idempotência e dedup preservadas. |
| `G4` | Migrations imutáveis | `V021` aditiva para `connection_deletion_metadata`; `MigrationIT`; nenhuma migration antiga editada. |
| `G5` | Isolamento por usuário | Todas as leituras/ações continuam escopadas; testes com dois usuários, incluindo rename/update/delete cross-user. |
| `G6` | Proteção de dados e segredos | Client Secret write-only; Item ID mascarado; nada sensível em URL/storage/logs/screenshots. |
| `G7` | Contrato explícito | Atualizar OpenAPI, regenerar `schema.d.ts`, `openapi:check`. |
| `G8` | Evidência antes de reescrita | Reutilizar página, endpoints, fila e qualidade F01; decisões em `research.md`. |
| `G9` | Snapshot datado | Registrar o delta F01/F02 sem reescrever a baseline de 2026-11-22. |

### Fatos confirmados na branch corrente

- `ConnectionService.add` valida credenciais/Item/duplicidade/limite e executa
  `AccountImportService`, `InvestmentImportService` e
  `TransactionImportService.importInitial` antes de responder.
- `SyncJobService.enqueueConnection` já enfileira `SYNC_CONNECTION`, com job
  ativo idempotente, claim atômico e retry.
- `PluggySyncService.sync` marca `SYNCING`, importa e grava `SYNCED`/falha;
  `ConnectionQualityPolicy` deriva `IMPORT_PENDING` com job ativo.
- `IntegrationService.saveCredentials` valida antes de substituir; erro mantém
  a configuração anterior.
- `ConnectionView.itemIdMasked` e `SecretField` garantem máscara/write-only.
- `ConnectionView.accountCount` é agregado; `ConnectionQualityDetail.products`
  expõe `resourceCount` de `ACCOUNTS` e `CREDIT_CARDS`.
- `IntegrationView.connectionLimit/connectionLimitCheckedAt` e
  `ConnectionLimitIT` definem o limite do conector.
- `ConnectionsList` já distingue desativar de excluir; `ConnectionRemovalIT`
  cobre o comportamento.
- Entradas atuais: Contas “Nova conta manual” primária + “Configurar
  integração” secundária; Cartões “Adicionar conexão” secundária; Dashboard sem
  estado vazio dedicado.
- A rota `/settings/integration` e os componentes de integração existem; não há
  wizard nem CTA “Conectar instituição”.

## Constitution Check

*GATE: Must pass before Phase 0 research. Re-check after Phase 1 design.*

| Princípio | Status | Como o plano cumpre |
| --- | --- | --- |
| I. Integridade Financeira | PASS | Nenhum cálculo, saldo, fatura ou total é recalculado ou reescrito por esta feature. Contagens/cobertura são metadados de leitura; a desativação e a exclusão explícita seguem o comportamento existente, com consequências informadas antes da confirmação. |
| II. Não Duplicação Econômica | PASS | A importação inicial usa a fila e a deduplicação existentes; nenhum novo pipeline. Retry/reprocessamento continuam idempotentes. |
| III. Isolamento por Usuário | PASS | Todas as operações reutilizadas são escopadas; wizard, resultado e administração usam endpoints autenticados; testes com dois usuários cobrem leitura, ação e cross-user 404. |
| IV. Proteção Criptográfica e Segredos | PASS | Client Secret write-only; Item ID cifrado no servidor e mascarado na API; notas históricas cifradas; nenhum segredo/ID integral em URL, storage, logs ou screenshots. |
| V. Arquitetura Modular | PASS | Mudanças backend em `connections/api` e `connections/application`; frontend em `features/integration`; sem controller→repository, sem ciclo novo. |
| VI. Persistência Imutável e Evolutiva | PASS | `V021` aditiva para `connection_deletion_metadata`, com `MigrationIT`, retenção/expurgo documentados; nenhuma migration antiga editada. |
| VII. Contrato OpenAPI | PASS | Apenas parâmetro opcional em operação existente; OpenAPI e `schema.d.ts` atualizados; `openapi:check` no gate. |
| VIII. Reuso e Evolução Incremental | PASS | Reutiliza página, componentes, credenciais, endpoints, fila, scheduler, retry, qualidade F01 e remoção existente. |
| IX. Integração Bancária com Semântica de Atualização | PASS | Fluxo pessoal Meu Pluggy/Item ID; sem Connect/discovery; frescor do provedor separado de importação local; sem promessa de refresh. |
| X. Automação Explicável, Auditável e Reversível | PASS | Importação inicial é estado visível, idempotente e recuperável; sem nova automação financeira; histórico preservado na desativação. |
| XI. Backend como Autoridade de Cálculo | PASS | Contagens, cobertura, estados e timestamps vêm da API; frontend apenas formata, rotula e decide apresentação. |
| XII. UX, Acessibilidade e Baixa Carga Cognitiva | PASS | Uma CTA primária, divulgação progressiva, estados explícitos, foco/teclado/axe, 44 px, responsividade. |
| XIII. Testes como Parte da Implementação | PASS | Testes unitários, componente, integração, contrato, E2E, a11y e screenshots previstos nos work packages. |
| XIV. Observabilidade sem Vazamento | PASS | Nenhum segredo/Item ID em log; reutiliza métricas/auditoria de sync; erros sanitizados. |
| XV. Documentação, ADRs e Evidência | PASS | OpenAPI, quickstart, docs de feature/tela, ADR-0007 (importação assíncrona), ADR-0008 (metadados de exclusão) e screenshots datados. |

**Resultado**: sem violações. A opção assíncrona é uma evolução compatível, não
uma exceção constitucional.

## Project Structure

### Documentation (this feature)

```text
specs/004-connected-institutions-journey/
├── plan.md
├── research.md
├── data-model.md
├── quickstart.md
├── contracts/
│   ├── connections-api.md
│   └── onboarding-ui.md
├── checklists/
│   └── requirements.md
└── spec.md
```

`tasks.md` será criado por `/speckit.tasks`; não faz parte desta saída.

### Source Code (repository root)

```text
server/src/main/java/com/deltafinance/
├── connections/
│   ├── api/
│   │   ├── ConnectionController.java          # parâmetro opcional
│   │   └── ConnectionCreateRequest.java       # inalterado
│   └── application/
│       ├── ConnectionService.java             # sync/async + remoção com metadados
│       ├── SyncJobService.java                # reutilizado
│       ├── PluggySyncService.java             # reutilizado
│       └── ConnectionQualityService.java      # reutilizado
├── integrations/
│   ├── api/IntegrationController.java         # reutilizado
│   └── application/IntegrationService.java    # reutilizado
├── privacy/application/
│   ├── ExportDatasetCatalog.java              # exporta metadados históricos
│   └── AccountDeletionService.java            # expurga metadados históricos
└── shared/                                    # erros, auditoria, crypto existentes

server/src/main/resources/db/migration/
└── V021__connection_deletion_metadata.sql     # nova, aditiva

server/src/test/java/com/deltafinance/
├── api/IntegrationApiTest.java                # parâmetro/default
├── integration/ConnectionInitialImportIT.java # novo
├── integration/ConnectionRemovalIT.java       # remoção/metadados/cross-user
├── integration/ExportIT.java                  # exporta metadados
├── integration/AccountLifecycleIT.java        # expurgo com a conta
├── integration/MigrationIT.java               # V021
├── integration/PluggyIntegrationSetupIT.java  # regressão
├── integration/ConnectionLimitIT.java         # regressão
├── integration/CredentialLifecycleIT.java     # regressão
├── integration/SecretHandlingIT.java          # regressão
└── integration/ConnectionQualityIT.java       # regressão F01

client/src/
├── app/
│   ├── router.tsx                             # rota filha do wizard
│   └── lazy-pages.ts                          # lazy import
├── components/layout/
│   ├── navigation.ts                          # rótulo "Instituições"
│   └── SettingsNav.tsx                        # rótulo "Instituições"
├── features/integration/
│   ├── pages/
│   │   ├── IntegrationSetupPage.tsx           # evoluir para página central
│   │   └── ConnectionOnboardingPage.tsx       # novo wizard (rota)
│   ├── components/
│   │   ├── ConnectionOnboardingWizard.tsx     # novo
│   │   ├── OnboardingStepIndicator.tsx        # novo
│   │   ├── AdvancedPluggyCredentialsSection.tsx # extraído
│   │   ├── ConnectionForm.tsx                 # absorvido por ConnectionCodeStep
│   │   ├── ConnectionCodeStep.tsx             # novo
│   │   ├── ConnectionResultSummary.tsx        # novo
│   │   ├── InstitutionConnectionCard.tsx      # extraído/evoluído
│   │   ├── ConnectionCreatedBanner.tsx        # novo
│   │   ├── ConnectInstitutionLink.tsx         # novo
│   │   ├── ConnectionIssueAction.tsx          # novo
│   │   ├── ConnectionsList.tsx                # reutilizado/ajustado
│   │   ├── ConnectionLimitNotice.tsx          # variante compacta
│   │   ├── SyncStatusPanel.tsx                # reutilizado
│   │   ├── CredentialsDialog.tsx              # reutilizado
│   │   ├── SecretField.tsx                    # reutilizado
│   │   └── ConnectionQualityDrawer.tsx        # reutilizado
│   ├── journeyState.ts                        # novo mapeamento puro
│   ├── syncLabels.ts                          # reutilizado/estendido
│   └── __tests__/                             # novos/ajustados
├── features/accounts/pages/AccountsPage.tsx   # CTA primária
├── features/cards/pages/CardsPage.tsx         # CTA primária
├── features/dashboard/
│   ├── pages/DashboardPage.tsx                # estado vazio
│   └── components/DashboardEmptyOnboarding.tsx # novo
└── lib/
    ├── api/domains/integrations.ts            # opção do POST
    ├── query-keys.ts                          # reutilizado
    └── invalidation.ts                        # reutilizado

client/e2e/
├── integration-onboarding.spec.ts             # novo
├── integration-setup.spec.ts                  # ajustado
└── a11y.spec.ts                               # cobertura

client/screenshots/
├── captures.ts                                # novas capturas
├── db.ts                                      # fixtures sintéticas
└── mockApi.ts                                 # API stubada
```

**Structure Decision**: manter o monólito modular e a feature frontend
existente. Não criar projeto, módulo de backend, worker ou página paralela. A
única nova rota é filha da área de integração.

## Decisões de pesquisa

Resumo; detalhes em [`research.md`](./research.md).

| # | Decisão | Alternativas rejeitadas |
| --- | --- | --- |
| 1 | `enqueueInitialImport` opcional em `POST /connections`, padrão `false`; `true` valida, persiste, enfileira `SYNC_CONNECTION` e responde sem importar. | Mudar o padrão para assíncrono; novo endpoint; fire-and-forget no frontend; novo tipo de job. |
| 2 | Wizard em `/settings/integration/connect`, com `from`/`step` na URL; segredo e Item ID só em memória React. | Modal multi-etapas; `localStorage`/`sessionStorage`; rascunho no servidor; rota principal nova. |
| 3 | Evoluir `IntegrationSetupPage` para “Instituições conectadas”, mantendo `/settings/integration`. | Nova página `/institutions`; duas páginas; manter a tela técnica. |
| 4 | CTA “Conectar instituição” primária em Contas/Cartões; Dashboard só vazio. | CTA só em vazios; sempre secundária; nova entrada na navegação principal. |
| 5 | Contagens separadas via `GET /connections/{id}/quality` da F01; `accountCount` é agregado. | Adicionar campos em `Connection`; buscar qualidade de todas as conexões; calcular com `/accounts`. |
| 6 | Estados canônicos derivados por função pura, sem enum persistido. | Novo enum/coluna; rótulos ad hoc; usar apenas `ConnectionStatus`. |
| 7 | Reutilizar formulário/`SecretField` de credenciais. | Novo formulário; dialog dentro do wizard; pedir credenciais sempre. |
| 8 | Mapear códigos existentes; checar limite no início e no servidor. | Adicionar ID ao erro de duplicidade; confiar só no cliente/servidor. |
| 9 | Wizard de página inteira com foco/`aria-live`; `Dialog` para ações destrutivas. | Modal multi-etapas; só testes manuais; screenshots só desktop. |
| 10 | Testes unitários + componente + integração + contrato + E2E + a11y + screenshots. | Só E2E; só unitários; não atualizar screenshots. |
| 11 | Compatibilidade por parâmetro opcional; rollback removendo o parâmetro. | Mudança de padrão; feature flag de ambiente. |
| 12 | Atualizar OpenAPI/docs e registrar ADR-0007/ADR-0008. | Só comentário no código; ADR por componente. |

## Design

### 1. Fluxo de entrada

```text
Contas / Cartões / Dashboard vazio
  -> ConnectInstitutionLink
  -> /settings/integration/connect?from=<contexto>&step=intro
  -> intro: explicação da autorização no Meu Pluggy + código necessário
  -> credenciais (somente se ausentes)
  -> código da conexão
  -> POST /connections?enqueueInitialImport=true
  -> 201 (ACTIVE + IMPORT_PENDING/SYNCING/SYNCED)
  -> /settings/integration?connected=1&from=<contexto>
  -> resultado + lista + importação em segundo plano
```

Regras:

- A CTA primária é a mesma em todos os contextos; o `from` preserva a origem.
- O Dashboard só exibe o estado vazio quando não há conexões nem dados
  importados.
- A página central é o destino após o cadastro; não há uma segunda página de
  resultado.
- A conexão recém-criada pode ser identificada por `location.state` (ID interno,
  não sensível) para o resumo; se o estado não existir após reload, a lista
  continua sendo a fonte de verdade.
- Nenhum segredo ou Item ID é colocado na URL ou em storage.

### 2. Wizard

**Etapas**:

1. **Intro** — o que acontece, o que é o Meu Pluggy, que o Delta lê dados
   autorizados, que não executa pagamentos, que a atualização ocorre na cadência
   do provedor e que será necessário o código da conexão.
2. **Credenciais** — somente se `clientIdMasked` estiver ausente. Reutiliza
   `AdvancedPluggyCredentialsSection`; valida antes de salvar; erro preserva a
   configuração anterior; segredo write-only.
3. **Código** — instrução curta para autorizar no Meu Pluggy, copiar o código e
   não usar o ID da conta. Verifica limite antes do envio. Campo com erro
   acessível.
4. **Submitting** — estado transitório; `POST /connections` com o parâmetro
   assíncrono. A pessoa pode navegar; a requisição não espera a importação.

**Retomada**:

- `step` e `from` na URL; `step=credentials` só se necessário; `step=code` só
  com credenciais configuradas.
- `Client Secret` e `Item ID` nunca são restaurados; ao recarregar, a etapa é
  mantida, mas os campos sensíveis são redigitados.
- `submitting` não é persistido; se a conexão já tiver sido criada, a lista
  central a mostra e um novo envio recebe `ITEM_ALREADY_CONNECTED`.

**Foco/acessibilidade**:

- `h1` por etapa; `OnboardingStepIndicator` com `aria-current="step"`.
- Foco no heading da etapa após avançar/voltar; `aria-live` para validação.
- Erros de campo com `aria-invalid`/`aria-describedby`; foco no primeiro erro.
- Um CTA primário por etapa; “Voltar” é secundário.
- Layout responsivo; alvos de 44 px; teclado e leitor de tela.

### 3. Página central

Evolução de `IntegrationSetupPage`:

- `PageHeader` “Instituições conectadas” + CTA “Conectar instituição”.
- `ConnectionCreatedBanner` quando `?connected=1`.
- `ConnectionResultSummary` para a conexão recém-criada (via `location.state`)
  ou selecionada.
- `ConnectionsList`/`InstitutionConnectionCard` com nome, código mascarado,
  estado, cobertura, timestamps, limite e ações.
- `SyncStatusPanel` existente, mantendo fila/histórico.
- `AdvancedPluggyCredentialsSection` recolhível com Client ID mascarado,
  status, limite/data de referência e revisão.
- `ConnectionLimitNotice` compacto, informativo e datado.
- `ConnectionIssueAction` para consentimento/autorização/credencial/Item.

`ConnectionForm.tsx` deixa de ser o formulário inline da página central: seu
campo/validação são absorvidos por `ConnectionCodeStep` no wizard. A página
central usa a CTA e a lista; não mantém dois formulários concorrentes de Item ID.

**Query keys**: `integration`, `connections`, `syncStatus`, `syncRuns`,
`connectionQuality(id)`. Invalidação por `invalidateIntegrationViews`.
**Polling**: enquanto `IMPORT_PENDING`/job ativo, refetch das queries de conexão,
qualidade e status em intervalo curto e ao focar a janela; parar em estado
terminal. Não prometer tempo real.

### 4. Resultado

`ConnectionResultSummary` busca `GET /connections/{id}/quality` e exibe:

- instituição e nome local, quando houver;
- `resourceCount` de `ACCOUNTS` e `CREDIT_CARDS` separadamente, com “encontradas
  no provedor” e `importStatus` separado;
- cobertura (`COMPLETE`, `PARTIAL`, `UNKNOWN`, `ERROR`) e resumo por produto;
- “Sincronização no provedor” (`providerLastUpdatedAt`), “Consulta do Delta”
  (`metadataCheckedAt`) e “Importação local” (`lastImportCompletedAt/Status`);
- estado canônico e próximo passo.

Regras:

- `accountCount` não é exibido como “contas”; é “contas e cartões importados”.
- Enquanto `IMPORT_PENDING`, mostrar “importação inicial em andamento” e não
  zero/ausência.
- `NO_DATA` mostra “sem dados encontrados até agora”, não “instituição sem
  produtos”.
- `UNKNOWN` mostra “não informado”; nenhuma data local substitui a do provedor.
- `PARTIAL` explica que parte dos produtos foi importada; não apaga dados.
- Falha de detalhe de qualidade mostra o resumo disponível e um aviso, sem
  inventar contagens.

### 5. Administração

Mantém e reutiliza `ConnectionsList`:

- renomear/restaurar nome local;
- atualizar autorização/Item ID na mesma conexão, validando antes de substituir,
  preservando histórico e sem duplicar;
- verificar dados disponíveis sem prometer refresh;
- ver qualidade/cobertura no drawer;
- desativar: para novas sincronizações, retira contas dos saldos correntes,
  preserva histórico e relatórios históricos; conexão visível como indisponível;
- excluir: confirmação explícita; apaga transações importadas e histórico
  operacional; preserva contas/categorias/lançamentos manuais e demais
  conexões; notas/categorizações ficam apenas como metadados históricos;
- limite: aviso do conector, data de referência, ação de administrar/remover;
- reautorização de conexão desativada reativa a mesma conexão.

### 6. API e backend

**Mudança**: parâmetro opcional `enqueueInitialImport` em
`POST /api/v1/connections`.

**Caminho `true`**:

1. valida credenciais/Item/duplicidade/limite;
2. persiste conexão e metadados;
3. registra `observeItem`, sem coletar a lista de recursos/cobertura no request;
4. marca integração ativa;
5. enfileira `SYNC_CONNECTION` via `SyncJobService.enqueueConnection`;
6. responde `201` com `ConnectionView` (`status=ACTIVE`; `quality.state`
   tipicamente `IMPORT_PENDING`, podendo ser `SYNCING`/`SYNCED` se o worker já
   iniciou; `coverageState=UNKNOWN` até o worker coletar; `accountCount=0` antes
   da importação).

O cadastro assíncrono não cria `SyncRun` de importação; a execução é criada
pelo worker `PluggySyncService.sync`. Isso evita duas execuções para a mesma
importação.

**Caminho `false`**: atual, síncrono, inalterado.

**Contrato**: [`contracts/connections-api.md`](./contracts/connections-api.md).
**Semântica**: `FLOW-SYNC-CONNECTION` permanece a única máquina de importação.
**Migração**: `V021` aditiva para `connection_deletion_metadata`, com `MigrationIT`;
notas/categorizações são arquivadas antes da exclusão e incluídas na exportação
de privacidade/expurgo com a conta.

**Consistência**: se o enfileiramento falhar depois do save, a conexão não pode
ficar em estado “pronta” sem job. A implementação deve tratar a falha de forma
transacional/compensatória e cobrir com teste; nenhuma conexão órfã.

### 7. Segurança

- Client Secret write-only; sem reidratação, storage, URL, log ou telemetria.
- Item ID integral nunca retorna; `itemIdMasked` em todas as respostas/telas.
- Nenhum `accountId` é aceito como código da conexão.
- Nenhum Connect Token, API Key ou payload bruto em código/teste/log.
- Wizard usa apenas `from`/`step` na URL; segredo/Item ID em memória React.
- Sessão expirada limpa o estado sensível e leva ao login.
- Ações escopadas pelo usuário; 404 para outro titular.
- Testes de segurança verificam DOM, URL, `localStorage`, `sessionStorage` e
  logs do E2E.

### 8. Erros e estados

- `INTEGRATION_INCOMPLETE/REQUIRED` → etapa de credenciais.
- `PROVIDER_AUTH_FAILED/CREDENTIAL_FAILURE` → credenciais inválidas; anteriores
  preservadas.
- `VALIDATION_FAILED` em `itemId` → código inválido; foco no campo.
- `CONNECTION_LIMIT_REACHED` → limite do conector; administrar/remover.
- `ITEM_ALREADY_CONNECTED` → “instituição já conectada”; link para lista.
- `PROVIDER_UNAVAILABLE/RATE_LIMITED` → erro temporário; retry.
- `CONNECTION_UNAVAILABLE` → ação necessária/reautorização.
- 401 → login; nenhum segredo restaurado.
- Erro desconhecido → mensagem genérica; código técnico em detalhe secundário.
- Nenhuma mensagem principal usa nome de endpoint/header/código interno.

### 9. Acessibilidade e evidência visual

- WCAG 2.1 AA; foco, teclado, leitor de tela, contraste, 44 px.
- Testes `expectNoA11yViolations` e Playwright/axe.
- Screenshots em `client/screenshots-output/`:
  - página central vazia/com conexões/limite;
  - wizard intro/credenciais/código/validação;
  - resultado pendente/concluído/parcial;
  - diálogo de desativação/exclusão;
  - Dashboard vazio com CTA;
  - desktop/mobile e tema escuro.
- Evidência sanitizada; sem Item ID integral, segredo ou valor real.

## Testing Strategy

### Backend

- `ConnectionInitialImportIT` (novo): modo assíncrono, `201`, `ACTIVE`,
  `IMPORT_PENDING`/`SYNCING`/`SYNCED` conforme o worker, `accountCount=0` antes da
  importação; `processNext` importa e grava `SYNCED`; retry não duplica; Item
  inválido/limite/duplicidade/credencial não criam conexão; caminho padrão
  continua síncrono.
- Exclusão com notas/categorizações (novo/estendido): transações importadas são
  apagadas, metadados históricos permanecem sem efeito em saldos/relatórios e
  sem expor Item ID/segredo; exportação de privacidade e expurgo com a conta
  são cobertos por `ExportIT`/`AccountLifecycleIT`.
- Cross-user admin (novo/estendido): rename, update de Item ID, desativação,
  exclusão e qualidade de outro titular retornam 404 sem revelar existência.
- `IntegrationApiTest`: parâmetro opcional/default e erros.
- Regressão: `PluggyIntegrationSetupIT`, `ConnectionLimitIT`,
  `ConnectionRemovalIT`, `CredentialLifecycleIT`, `SecretHandlingIT`,
  `ConnectionQualityIT`, `SyncJobIT`, `SyncRecoveryIT`, `ConnectionStateIT`.
- Contrato: `ContractSurfaceIT`, `openapi:lint`, `openapi:check`.
- Migração: `MigrationIT` (mesmo sem migration nova; confirmar V020 atual).

### Frontend

- `journeyState.test.ts`: tabela de precedência/estados.
- `ConnectionOnboardingWizard.test.tsx`: etapas, credenciais, Item inválido,
  limite, duplicidade, retomada, ausência de storage, foco.
- `ConnectionResultSummary.test.tsx`: contagens separadas, cobertura,
  frescor/importação, pendente/parcial/vazio/desconhecido.
- Entradas: AccountsPage/CardsPage/DashboardPage — CTA primária correta,
  Dashboard vazio vs com dados.
- `ConnectionsList`/`ConnectionRemovalDialog`: desativar vs excluir, histórico
  preservado, transações apagadas, notas/categorizações como metadados,
  confirmação explícita, foco e a11y.
- `ConnectionsList`/`SyncStatus`/`ConnectionQualityDrawer`: regressão dos testes
  existentes, com novos rótulos.
- `expectNoA11yViolations` nos estados principais.

### E2E

- `client/e2e/integration-onboarding.spec.ts`:
  - Contas → wizard → credenciais → código → importação pendente → navegação;
  - Cartões com dados → CTA primária;
  - Dashboard vazio → CTA; com dados → sem CTA primária;
  - reload no wizard → etapa/contexto, sem segredo/Item ID;
  - Item inválido, limite, duplicidade;
  - resultado com contagens/cobertura/frescor/importação;
  - desativar vs excluir;
  - teclado, foco, axe, responsividade.
- `integration-setup.spec.ts` ajustado aos novos rótulos/hierarquia.

### Gates

```bash
cd server && ./mvnw verify
cd client && npm run verify && npm run format:check
cd client && npm run test:e2e -- integration-onboarding.spec.ts a11y.spec.ts
cd client && npm run screenshots -- --grep "integration"
```

## Work Packages (para `/speckit.tasks`)

1. **Backend/contrato**: parâmetro `enqueueInitialImport`, caminho assíncrono,
   tratamento de falha de enfileiramento, testes `ConnectionInitialImportIT`,
   OpenAPI, `schema.d.ts`, ADR-0007/ADR-0008. Implementar `V021` aditiva para
   `connection_deletion_metadata`, o arquivamento em `ConnectionService.remove`,
   a inclusão em `ExportDatasetCatalog` e o expurgo em
   `AccountDeletionService`, com `MigrationIT`, `ExportIT` e testes de isolamento.
2. **Fundação frontend**: evoluir página central, rota do wizard, lazy page,
   `journeyState`, API client `addConnection` com opção, navegação “Instituições”.
3. **Entradas contextuais**: Contas, Cartões, Dashboard vazio, componente
   `ConnectInstitutionLink`, testes de página.
4. **Wizard**: `ConnectionOnboardingWizard`, `OnboardingStepIndicator`,
   `AdvancedPluggyCredentialsSection`, `ConnectionCodeStep`, retomada por URL,
   foco/erros, testes.
5. **Resultado e administração**: `ConnectionResultSummary`,
   `InstitutionConnectionCard`, `ConnectionCreatedBanner`, limite compacto,
   `ConnectionIssueAction`, drawer de qualidade, diálogo de remoção, testes.
6. **Qualidade e evidência**: E2E, a11y, screenshots, docs/`features.md`/
   `screens.md`, gates completos.

## Riscos e mitigações

| Risco | Mitigação |
| --- | --- |
| Mudar semântica de `POST /connections` quebra consumidores/testes. | Parâmetro opcional default `false`; testes existentes como regressão; novo IT cobre `true`. |
| Duas leituras do Item (validação + worker) aumentam latência/rate limit. | Reutilizar cache/rate limiter; documentar trade-off; stub nos testes. |
| Conexão criada sem job se o enfileiramento falhar. | Persistência + enfileiramento com tratamento compensatório/transacional; teste de falha. |
| `accountCount` confundido com contas. | Rótulo “contas e cartões importados”; contagens separadas no resultado/detalhe. |
| `GET /quality` por card gera N+1. | Buscar só no resultado e ao expandir; query key cacheada. |
| Testes E2E atuais quebram com novos rótulos. | Atualizar `integration-setup.spec.ts` e componentes mantendo as garantias. |
| Segredo/Item ID em URL/storage. | URL só `from`/`step`; estado React; testes de DOM/storage/log. |
| Contraste/foco em wizard mobile. | `expectNoA11yViolations`, Playwright/axe, screenshots 360/390. |
| Metadados históricos de exclusão. | `V021` aditiva + `MigrationIT`; `user_id` com cascade; notas cifradas; exportação/expurgo com a conta; nunca editar migration antiga. |
| Provider real não disponível em CI. | `PluggyStub`/`MockWebServer`; validação manual externa e sanitizada. |

## Post-Design Constitution Check

Reavaliação após o design: **PASS** em todos os princípios. Não há violação que
exija `Complexity Tracking`. A única mudança de comportamento é opt-in e
compatível; o modelo de dados não cria tabela/coluna nesta fase; a página e a
fila existentes são reutilizadas; a segurança de segredo/Item ID é preservada;
os gates de teste, acessibilidade e contrato estão previstos.

## Complexity Tracking

Nenhuma violação identificada. Não aplicar exceções.

## Out of Scope

- Pluggy Connect comercial, Connect Token, criação de Item pelo Delta ou
  descoberta automática de Items.
- Novo provedor de Open Finance.
- Alteração de cálculos financeiros, faturas, saldos, investimentos, patrimônio
  ou metas.
- Alteração de scheduler, fila, retry, deduplicação ou reconciliação.
- Redesenho de navegação/Dashboard (F03), transações (F04), contas/cartões/
  faturas (F05), orçamento (F06), recorrência (F07), webhooks (F08) e
  observabilidade (F09).
- Cadastro em lote de Items, compartilhamento de conexões, preenchimento
  automático de Item ID/QR Code e notificações externas.
- Promessa de atualização bancária imediata, tempo real ou cobertura garantida.

## Entregáveis desta fase

- `plan.md` (este arquivo)
- `research.md`
- `data-model.md`
- `contracts/connections-api.md`
- `contracts/onboarding-ui.md`
- `quickstart.md`
- `checklists/requirements.md` já existente
- `tasks.md` será gerado por `/speckit.tasks`

**Próximo passo**: `/speckit.tasks` para decompor os work packages em tarefas
executáveis, com testes e evidências por etapa.
