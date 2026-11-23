# Research — F02: jornada de instituições conectadas

**Feature**: `specs/004-connected-institutions-journey`
**Data**: 2026-11-23
**Baseline**: `specs/002-baseline-inventory/baseline/` (snapshot 2026-11-22, commit `a6eef76310483596b8be504a909191811ec31b50`)
**Branch conferida**: código atual no commit `e77b669ae9f030f058db5164b96d7c86941ae905` (F01 aplicada)

Este documento resolve as decisões de planejamento da F02. A baseline continua
sendo a referência de comportamento; o código, o OpenAPI e os testes atuais
foram conferidos antes das decisões. Nenhum payload, segredo ou dado financeiro
real foi usado.

## Decisão 1 — Importação inicial em segundo plano com compatibilidade

**Decisão**: adicionar o parâmetro opcional `enqueueInitialImport` ao
`POST /api/v1/connections`, com padrão `false`. Quando `true`, a operação:

1. valida credenciais e Item no provedor;
2. verifica duplicidade e limite;
3. persiste a conexão com o `itemId` cifrado e o nome da instituição;
4. registra `observeItem` e marca a integração como ativa;
5. enfileira `SYNC_CONNECTION` pelo `SyncJobService.enqueueConnection`;
6. responde `201` sem importar contas, cartões, investimentos ou transações e
   sem coletar a lista de recursos/cobertura.

O caminho padrão (`false`) permanece exatamente como hoje: valida, persiste e
executa a importação inicial de forma síncrona. A UI nova usa `true`.

No caminho assíncrono, o cadastro registra `observeItem` (metadados de
frescor/consentimento) e **não** coleta a lista de recursos/cobertura no
request; o worker `PluggySyncService.sync` coleta a cobertura ao executar
`SYNC_CONNECTION`. O cadastro também **não** cria `SyncRun` de importação: a
execução é criada pelo worker. Isso evita duas execuções para a mesma importação
e mantém o `201` independente da latência da lista de recursos.

**Racional**:

- Existe uma lacuna real de produto: `ConnectionService.add` executa
  `importAccounts`, `importInvestments` e `importInitial` antes de responder, e
  a pessoa não consegue navegar durante a importação.
- A fila durável, o scheduler, o retry, a deduplicação e os estados já existem
  (`INV-007`, `FLOW-SYNC-CONNECTION`). O menor caminho é reutilizá-los.
- O parâmetro opcional preserva os 66 usos de `POST /connections` nos testes e
  qualquer consumidor existente; não altera o contrato de resposta nem exige
  migration.
- Não é necessário criar endpoint novo: a capacidade é a mesma operação de
  cadastro, com uma escolha de execução.
- A conexão fica em `ACTIVE` com job ativo; a política da F01 deriva
  `IMPORT_PENDING` enquanto o job existir. Depois, o worker grava `SYNCED` ou o
  estado de falha/ação. Se o worker iniciar antes da resposta, o estado pode ser
  `SYNCING`/`SYNCED`; a UI deve aceitar os três.
- A integração é marcada como ativa após o cadastro para não exibir
  “Configuração incompleta” enquanto a importação está apenas pendente.

**Alternativas consideradas**:

- **Mudar o padrão para assíncrono**: quebraria consumidores e dezenas de testes
  que esperam contas/transações imediatamente após o `201`.
- **Novo endpoint `POST /connections/async`**: adiciona superfície e duplica
  validação; não há ganho sobre o parâmetro opcional.
- **Frontend disparar `POST /connections` sem aguardar**: não usa a fila
  durável, não há job/estado consultável e a conexão não existe até o fim da
  importação.
- **Novo tipo de job**: `SYNC_CONNECTION` já representa a leitura disponível e
  é o mesmo tipo usado por `enqueueAvailableData`.
- **Persistir o Item lido no cadastro para o worker**: exigiria novo payload
  persistido, com risco de segurança e migration; a segunda leitura usa o
  cliente/rate limit existentes.

**Riscos e mitigação**:

- Duas leituras do Item (validação e sync): aceitável no volume familiar e
  limitado pelo rate limiter; documentado no plano. Não contatar a Pluggy real
  em testes (`PluggyStub`/`MockWebServer`).
- `accountCount=0` logo após o `201`: a UI deve mostrar “importação inicial em
  andamento” e nunca zero como ausência definitiva.
- Corrida entre cadastro e worker: o job só é enfileirado depois do `save` da
  conexão; o claim atômico e o índice de job ativo existentes protegem a
  execução.
- Falha do worker: a conexão permanece visível, com estado sanitizado e retry;
  os dados anteriores (se houver) são preservados.

**Evidência atual**:

- `ConnectionService.add` (importação síncrona).
- `SyncJobService.enqueueConnection` e `enqueueAvailableData`.
- `PluggySyncService.sync` (marca `SYNCING`, importa e grava `SYNCED`).
- `ConnectionQualityPolicy` (job ativo → `IMPORT_PENDING`).
- `PluggyIntegrationSetupIT`, `SyncJobIT`, `SyncRecoveryIT`,
  `CredentialLifecycleIT` e `SecretHandlingIT`.

## Decisão 2 — Wizard em rota própria, retomável por URL não sensível

**Decisão**: criar uma rota filha em
`/settings/integration/connect`, dentro de `SettingsLayout`, com wizard de página
inteira. A URL carrega apenas:

- `from=accounts|cards|dashboard|settings`
- `step=intro|credentials|code`

O passo `submitting` é transitório e não vai para a URL. Client Secret e código
da conexão ficam somente em estado React; nunca em `localStorage`,
`sessionStorage`, cookie, URL, log ou telemetria. Ao recarregar, a etapa é
restaurada, mas os campos sensíveis precisam ser redigitados. Depois do `201`, a
pessoa é levada para `/settings/integration?connected=1&from=...`, onde a página
central mostra o resultado e a conexão recém-criada. O ID interno da conexão
pode acompanhar apenas o estado de navegação (`location.state`), nunca a URL ou
storage, para destacar o resultado; não é segredo e a lista continua sendo a
fonte de verdade após reload.

**Racional**:

- Atende a clarificação de retomada: apenas etapa e contexto são lembrados.
- A URL é deep-linkable e o botão voltar/avançar do navegador funciona sem
  armazenar segredo.
- Página inteira simplifica foco, leitor de tela, responsividade e testes; um
  modal dentro de outra página exigiria trap de foco e restauração adicionais.
- A rota existente `/settings/integration` permanece; não há duplicação de
  página, apenas uma etapa focada do mesmo fluxo.
- O contexto `from` permite voltar para Contas, Cartões, Dashboard ou
  Configurações sem perder a origem.

**Alternativas consideradas**:

- **Modal/drawer sobre a página de origem**: preserva o contexto visual, mas
  complica foco, deep link e recarregamento; o wizard tem várias etapas.
- **`localStorage`/`sessionStorage`**: viola a decisão de não persistir dados
  sensíveis e cria estado invisível entre abas.
- **Rascunho no servidor**: exigiria nova persistência/migration e amplia o
  escopo; não é necessário para lembrar etapa/contexto.
- **Rota principal nova**: duplicaria a área e mudaria a navegação, que é escopo
  da F03.

**Regras de retomada**:

- `step=credentials` só é válido se as credenciais não estiverem configuradas;
  se já estiverem, normalizar para `code`.
- `step=code` só é válido se as credenciais estiverem configuradas; se não,
  normalizar para `credentials`.
- `step=intro` é o início; se a pessoa já viu a introdução e recarregou, pode
  voltar ao passo atual.
- Se o `201` já tiver ocorrido e a pessoa recarregar durante/after o
  `submitting`, a conexão aparece na página central; o wizard não recria a
  conexão e um novo envio recebe `ITEM_ALREADY_CONNECTED`.

## Decisão 3 — Evoluir a página existente, não criar página paralela

**Decisão**: evoluir `client/src/features/integration/pages/IntegrationSetupPage.tsx`
para a visão central `ConnectedInstitutionsPage`, mantendo a rota
`/settings/integration`. A página passa a ter:

- título “Instituições conectadas”;
- CTA primária “Conectar instituição”;
- lista de conexões com nome, estado, cobertura, frescor e importação;
- seção recolhível “Configuração Meu Pluggy” para credenciais e limite;
- painel de sincronização/histórico existente, ajustado à nova hierarquia.

A navegação de Configurações passa a exibir “Instituições” (ou “Instituições
conectadas” no título), sem remover a rota existente.

**Racional**:

- `INV-030` já documenta página, componentes, query keys e chamadas; duplicar
  criaria duas fontes de verdade.
- A F02 é prioritariamente frontend; a evolução mantém compatibilidade de deep
  links e reduz risco.
- A configuração de credenciais deixa de ser a tarefa principal e fica em
  divulgação progressiva.

**Alternativas consideradas**:

- **Nova rota `/institutions`**: mais descubável, mas duplica a área e antecipa
  a simplificação de navegação da F03.
- **Manter a página como está e só adicionar um wizard**: não resolve a
  hierarquia técnica nem a linguagem.
- **Duas páginas (central + configuração)**: separa bem, mas cria navegação
  redundante e mais testes de consistência.

## Decisão 4 — Entradas contextuais com uma única CTA primária

**Decisão**:

- **Contas**: `Conectar instituição` é a CTA primária no cabeçalho, em qualquer
  estado. `Nova conta manual` vira ação secundária; o vazio mantém a criação
  manual como alternativa.
- **Cartões**: `Conectar instituição` é a CTA primária no cabeçalho, inclusive
  quando já há cartões. `Ver contas` permanece secundária.
- **Dashboard vazio**: quando não há conexões nem dados importados, exibir um
  `DashboardEmptyOnboarding` com a CTA primária. Com dados, o Dashboard mantém
  as ações atuais e não ganha uma segunda CTA primária.
- **Página central**: CTA primária “Conectar instituição”.
- Todas as entradas usam o mesmo link/rota com `from` correspondente.

**Racional**:

- Atende à clarificação de hierarquia e ao objetivo de tornar a conexão a tarefa
  reconhecível.
- Evita competir com ações já existentes: a conta manual e “Ver cartões” ficam
  secundárias; o Dashboard com dados preserva seus indicadores.
- Um componente compartilhado `ConnectInstitutionLink` garante consistência de
  rótulo, ícone e rota.

**Alternativas consideradas**:

- **CTA primária apenas em estados vazios**: menos descubável e mantém o
  problema atual em Contas/Cartões já preenchidos.
- **Sempre secundária**: contraria o objetivo da F02.
- **Nova entrada na navegação principal**: amplia escopo e conflita com F03.

## Decisão 5 — Resultado com contagens separadas usando a API de qualidade da F01

**Decisão**: não adicionar campos de contagem ao `Connection` nem novo endpoint.
O `ConnectionResultSummary` usa:

- `Connection.accountCount` apenas como total agregado de contas e cartões
  importados, com rótulo explícito;
- `GET /connections/{id}/quality`, já existente, para obter
  `products[].resourceCount` de `ACCOUNTS` e `CREDIT_CARDS`, além de
  `originAvailability`, `importStatus`, cobertura e erros;
- `quality.summary` para frescor, tentativa/conclusão da importação e estado.

A busca de detalhe é feita para a conexão recém-criada no resultado e sob
demanda ao expandir um cartão. A lista não busca detalhe de todas as conexões,
evitando N+1; o `accountCount` continua disponível para o resumo agregado.

**Racional**:

- A F01 já expõe contagens por produto e semântica de cobertura; reutilizar é
  obrigatório por `G8` e pela constituição.
- Evita mudança de schema, migration e regeneração de tipos por um dado que já
  existe.
- `resourceCount` representa recursos encontrados no provedor; a UI deve
  rotular “encontradas no provedor” e mostrar `importStatus` separadamente, sem
  confundir com “importadas”.
- Se o detalhe estiver `UNKNOWN` ou indisponível, a UI mostra “não informado”,
  nunca zero.

**Alternativas consideradas**:

- **Adicionar `accountCount`/`cardCount` em `Connection`**: mais eficiente para
  a lista, mas exige alteração de contrato/backend e cálculo por conexão; o
  ganho não compensa para o volume familiar.
- **Buscar `/quality` para todas as conexões**: N+1 e mais chamadas; o detalhe
  sob demanda é suficiente.
- **Calcular no frontend a partir de `/accounts`**: `AccountView` não expõe
  `connectionId`; a contagem por conexão não é possível sem contrato novo.
- **Usar apenas `accountCount`**: não distingue contas de cartões e viola a
  especificação.

## Decisão 6 — Estados canônicos derivados, sem enum paralelo

**Decisão**: criar um módulo frontend puro `journeyState.ts` que traduz os
estados existentes para os rótulos da FR-053. Não criar enum persistido, coluna
ou migration.

Precedência:

1. credenciais ausentes/inválidas;
2. erro de código/Item ou limite (erros de formulário/serviço);
3. ação necessária (`ACTION_REQUIRED`, `AUTHORIZATION_EXPIRED`,
   `ITEM_UNAVAILABLE`);
4. job ativo / `IMPORT_PENDING` → “Importação inicial em andamento”;
5. `PARTIAL` → “Importação parcial”;
6. `TEMPORARY_ERROR` → “Erro temporário”;
7. `NO_DATA` → “Sem dados encontrados”;
8. `UNKNOWN` → “Dados não informados”;
9. `UPDATED`/`POSSIBLY_OUTDATED` com conexão utilizável → “Conexão pronta”,
   com o frescor exibido em separado.

**Racional**:

- Reutiliza `IntegrationStatus`, `ConnectionStatus`, `ConnectionQualityState` e
  `SyncRunStatus`; uma única fonte de verdade.
- A política da F01 já define precedência conservadora; a UI só traduz.
- Testes de tabela podem cobrir todas as combinações sem depender de render.

**Alternativas consideradas**:

- **Novo enum de estado da jornada persistido**: duplicaria a máquina de estados
  e exigiria migration.
- **Rótulos ad hoc em cada componente**: inconsistência e testes frágeis.
- **Usar apenas `ConnectionStatus`**: não representa importação parcial,
  cobertura desconhecida, erro temporário ou falta de dados.

## Decisão 7 — Credenciais reutilizando o formulário existente

**Decisão**: extrair a parte de formulário de `CredentialsDialog` para
`AdvancedPluggyCredentialsSection` (Client ID, `SecretField`, validar/salvar,
mensagens) e reutilizá-la dentro do wizard e na seção recolhível da página
central. O `CredentialsDialog` pode continuar existindo como invólucro para
abertura a partir da página central.

Regras:

- validar antes de substituir;
- erro preserva a configuração anterior;
- Client Secret nunca é reidratado;
- ao fechar/salvar, limpar o segredo do estado;
- Client ID configurado aparece mascarado;
- nunca usar `localStorage`/`sessionStorage`;
- `autoComplete="off"` e `type="password"`.

**Racional**:

- Preserva `IntegrationService.saveCredentials` e `POST /validate`; não duplica
  regra nem cliente HTTP.
- Mantém o comportamento testado por `SecretHandlingIT` e
  `IntegrationApiTest`.
- A seção avançada fica disponível sem ser a tarefa principal.

**Alternativas consideradas**:

- **Novo formulário independente**: duplicaria validação e risco de segredo.
- **Abrir o dialog existente dentro do wizard**: sobreposição de overlays e
  foco mais complexo.
- **Pedir credenciais em toda conexão**: contraria a experiência e a spec.

## Decisão 8 — Erros, limite, duplicidade e concorrência

**Decisão**: mapear os códigos estáveis para estados acionáveis:

| Código/situação | Estado exibido | Próximo passo |
| --- | --- | --- |
| `INTEGRATION_REQUIRED`, `INTEGRATION_INCOMPLETE` | Configuração incompleta | Abrir etapa de credenciais. |
| `PROVIDER_AUTH_FAILED`, `CREDENTIAL_FAILURE` | Credenciais inválidas | Revisar Client ID/Secret; anteriores preservadas. |
| `VALIDATION_FAILED` com `itemId` | Código inválido | Corrigir o campo; nenhuma conexão criada. |
| `CONNECTION_LIMIT_REACHED` | Limite do conector atingido | Administrar/remover conexão; explicar que não é limite de contas. |
| `ITEM_ALREADY_CONNECTED` | Instituição já conectada | Ir para a lista central; sem duplicata. |
| `PROVIDER_UNAVAILABLE`, `PROVIDER_RATE_LIMITED` | Erro temporário | Tentar novamente; dados anteriores preservados. |
| `CONNECTION_UNAVAILABLE` | Ação necessária | Reautorizar/atualizar código. |
| 401 | Sessão expirada | Login; nenhum segredo restaurado. |
| Erro desconhecido | Falha não detalhada | Mensagem genérica; código técnico em detalhe secundário. |

O limite é verificado no início do wizard (a partir de `IntegrationView`) e
novamente no servidor. `ITEM_ALREADY_CONNECTED` não retorna o ID da conexão
existente; a UI oferece link para a lista central e orienta localizar pelo nome
da instituição. Nenhuma mensagem de erro inclui Item ID integral ou segredo.

**Racional**:

- Os códigos já existem e são estáveis.
- A dupla checagem de limite cobre corrida e mantém a mensagem acionável.
- A lista central é o destino seguro quando não há ID na resposta.

**Alternativas consideradas**:

- **Adicionar ID da conexão ao erro de duplicidade**: ampliaria contrato sem
  necessidade; o link para a lista resolve.
- **Confiar só no servidor**: a pessoa preencheria o código para receber um
  erro que poderia ser mostrado antes.
- **Confiar só no cliente**: corrida entre abas poderia furar o limite.

## Decisão 9 — Acessibilidade, foco e evidência visual

**Decisão**:

- Wizard de página inteira com um `h1` por etapa; indicador de etapas em `<ol>`
  com `aria-current="step"`; foco no título da etapa após avançar/voltar;
  região `aria-live="polite"` para validação, enfileiramento e resultado.
- Formulários com `label` explícito, `aria-invalid`, `aria-describedby`, erros
  associados e foco no primeiro campo inválido.
- Botões com alvo mínimo de 44 px; nenhuma informação depende só de cor.
- Diálogos destrutivos usam `Dialog` existente (foco preso, Escape, retorno de
  foco).
- Layout responsivo em 360, 390, 768, 1280 e 1440 px; temas claro/escuro.
- Testes `expectNoA11yViolations` e Playwright/axe; screenshots dos estados
  principais.

**Racional**:

- Constituição XII e XIII exigem WCAG 2.1 AA, teclado, leitor de tela e
  evidência visual.
- A rota própria simplifica o gerenciamento de foco em relação a um modal
  multi-etapas.

**Alternativas consideradas**:

- **Wizard em modal**: foco e restauração mais complexos; não é necessário.
- **Apenas testes manuais**: não atendem ao portão de qualidade.
- **Screenshots só desktop**: não cobrem responsividade exigida.

## Decisão 10 — Estratégia de testes

**Decisão**:

- **Backend**: novo `ConnectionInitialImportIT` (ou extensão de
  `PluggyIntegrationSetupIT`) cobrindo `enqueueInitialImport=true`:
  `201`, conexão `ACTIVE`, job ativo, `quality.state` em
  `IMPORT_PENDING`/`SYNCING`/`SYNCED` conforme o worker, nenhuma conta
  importada antes do worker; `processNext` importa e grava `SYNCED`;
  Item inválido, duplicado, limite e credenciais inválidas não criam conexão;
  caminho padrão continua síncrono.
- **Contrato**: atualizar OpenAPI, regenerar `schema.d.ts`, `openapi:check`;
  `IntegrationApiTest` cobre o parâmetro opcional.
- **Frontend unitário**: `journeyState.test.ts` (tabela de precedência);
  `ConnectionOnboardingWizard.test.tsx` (etapas, credenciais, erro de Item,
  limite, duplicidade, retomada, ausência de storage); `ConnectionResultSummary`
  (contagens, cobertura, frescor, pendente/parcial/vazio); entradas de
  Contas/Cartões/Dashboard.
- **E2E**: `client/e2e/integration-onboarding.spec.ts` com API stubada:
  entradas, wizard, credenciais, Item ID, enfileiramento, resultado, retomada,
  limite, duplicidade, desativação/exclusão, teclado e axe.
- **Screenshots**: atualizar `client/screenshots/captures.ts` com página central,
  wizard (intro/credenciais/código), resultado, limite e diálogo de remoção;
  viewports desktop/mobile e tema escuro.
- **Regressão**: `integration-setup.spec.ts` e testes de `ConnectionsList`
  ajustados aos novos rótulos/hierarquia, sem perder as garantias atuais.

**Racional**:

- Cobre comportamento, contrato, segurança, acessibilidade e evidência visual.
- Mantém os testes existentes como regressão do fluxo técnico.

**Alternativas consideradas**:

- **Só E2E**: lento e difícil de diagnosticar.
- **Só unitários**: não prova integração real com fila/OpenAPI.
- **Não atualizar screenshots**: quebra o portão de evidência visual.

## Decisão 11 — Compatibilidade, rollout e rollback

**Decisão**:

- Rota existente `/settings/integration` preservada; nova rota filha
  `/settings/integration/connect`.
- `POST /connections` mantém o comportamento padrão; o novo frontend opta por
  `enqueueInitialImport=true`.
- Nenhuma migration; se surgir necessidade de persistência, usar `V021` e
  `MigrationIT`.
- OpenAPI e `schema.d.ts` atualizados; `openapi:check` deve passar.
- Rollout: a UI nova pode voltar ao modo síncrono removendo o parâmetro, sem
  mudança de banco. O backend mantém o parâmetro para clientes antigos.
- A página central antiga é substituída, mas a URL permanece; links e testes
  existentes são atualizados.

**Racional**:

- Minimiza risco em uma base com muitos testes de integração e dados já
  existentes.
- Permite rollback funcional sem migration.

**Alternativas consideradas**:

- **Trocar o padrão para assíncrono**: rollback exigiria mudança de contrato.
- **Feature flag de ambiente**: complexidade operacional desnecessária para uma
  escolha por requisição.

## Decisão 12 — Documentação e ADR

**Decisão**:

- Atualizar `specs/001-finance/contracts/openapi.yaml` e regenerar
  `client/src/lib/api/schema.d.ts`.
- Atualizar `docs/features.md`, `docs/screens.md` e `docs/review-checklist.md`
  quando aplicável.
- Registrar a decisão de importação inicial opcional em
  `docs/adr/0007-asynchronous-initial-import.md`, com contexto, decisão,
  alternativas, consequências e compatibilidade.
- Nenhum novo ADR para detalhes visuais; eles pertencem ao plano/telas.
- Não atualizar a baseline histórica; a F02 registra seu próprio delta.

**Racional**:

- Constituição XV exige documentação e ADR para trade-off relevante.
- A decisão altera o tempo de resposta e a semântica de uma operação existente;
  precisa ficar registrada.

**Alternativas consideradas**:

- **Só comentário no código**: não é descoberto por operação/revisão.
- **ADR para cada componente**: ruído; o ADR cobre a decisão de arquitetura.

## Decisão 13 — Metadados históricos de exclusão

**Decisão**: criar `connection_deletion_metadata` via `V021` aditiva, com
`user_id` (FK `app_user` com `on delete cascade`), `connection_id`,
`transaction_fingerprint` (HMAC), `category_id`, `category_name_enc` (cifrado),
`notes_enc` (cifrado) e `created_at`. A tabela é interna, não aparece nas APIs de
conexão, é incluída na exportação de privacidade (sem fingerprint/HMAC) e é
expurgada com a conta. `ConnectionService.remove(deleteHistory=true)` arquiva os
dados antes de apagar as transações importadas. Registrar a decisão em
`docs/adr/0008-connection-deletion-metadata.md`.

**Racional**:

- A clarificação escolheu preservar notas/categorizações como metadados
  históricos, não como transações manuais.
- A constituição exige retenção/expurgo documentados, isolamento por usuário e
  proteção de dados sensíveis.
- A tabela separada evita reidratar transações excluídas e mantém o histórico
  fora dos saldos/relatórios correntes.

**Alternativas consideradas**:

- **Manter as transações como registros manuais**: reidrataria dados que a
  pessoa excluiu e criaria risco de duplicação.
- **Guardar notas/categorias em `audit_event`**: a auditoria é sanitizada,
  tem retenção operacional e não é o lugar de conteúdo do titular.
- **Não persistir nada**: contraria a clarificação e a FR-044.
- **Expurgar apenas com `RetentionJob`**: a tabela é dado do titular; o evento
  correto é a exclusão da conta.

## Auditoria de reuso registrada (T001, baseline 2026-11-22)

Esta auditoria confirma o contrato existente antes da F02. Não foi criado endpoint
de descoberta, listagem ou criação de Items; a jornada continua no fluxo pessoal
Meu Pluggy por Item ID.

### Operações já existentes (reutilizadas)

| Operação | Evidência | Mudança na F02 |
| --- | --- | --- |
| `GET /integrations/pluggy` | `IntegrationController`, `IntegrationApiTest`; expõe Client ID mascarado, estado, `connectionCount`, `connectionLimit` e `connectionLimitCheckedAt`. | Nenhuma. |
| `PUT /integrations/pluggy` e `POST /integrations/pluggy/validate` | `IntegrationService.saveCredentials` valida antes de substituir; `CredentialLifecycleIT`, `SecretHandlingIT`. | Nenhuma. |
| `GET /connections` | `ConnectionController.list`; `ConnectionView.itemIdMasked`; `accountCount` agregado; `quality` F01. | Nenhuma. |
| `POST /connections` | `ConnectionService.add` síncrono; valida credenciais/Item/duplicidade/limite; `PluggyIntegrationSetupIT`, `ConnectionLimitIT`. | Apenas o parâmetro opcional `enqueueInitialImport` (ADR-0007). |
| `PATCH /connections/{id}` | `ItemReconciliationService.reconcile`; histórico reconciliado. | Nenhuma. |
| `PUT/DELETE /connections/{id}/display-name` | `renameDisplayName`/`resetDisplayName`; nome do provedor preservado. | Nenhuma. |
| `DELETE /connections/{id}` | `ConnectionService.remove`; desativar vs excluir; `ConnectionRemovalIT`. | Arquiva notas/categorizações em `V021` (ADR-0008). |
| `POST /connections/{id}/sync` | `SyncJobService.enqueueAvailableData`; “Verificar dados disponíveis”, sem refresh de origem. | Nenhuma. |
| `GET /connections/{id}/quality` | `ConnectionQualityService.detail`; `resourceCount` por produto, cobertura e três dimensões temporais. | Nenhuma. |
| `GET /sync/status` e `GET /sync/runs` | `SyncQueryService`; fila e histórico. | Nenhuma. |

### Guardrails aplicados

- `INV-007`: fila, scheduler, estados, retry e limite reutilizados; nenhum worker
  novo.
- `INV-008`: validação, cliente HTTP, cache e rate limit de credenciais mantidos.
- `INV-030`: a feature frontend `integration` é evoluída, não duplicada.
- `INV-031`: apenas o parâmetro opcional é adicionado ao OpenAPI; tipos
  regenerados.
- `FLOW-SYNC-CONNECTION`: o modo assíncrono enfileira `SYNC_CONNECTION`; a
  importação continua na mesma máquina de estados.
- `G3`: testes usam `PluggyStub`/`MockWebServer`; nenhuma chamada real.
- `G8`/`G9`: baseline e delta registrados sem reescrever o snapshot de
  2026-11-22.

### Lacuna comprovada (delta F02)

- Não existe wizard nem CTA “Conectar instituição”; Contas/Cartões usavam ações
  técnicas.
- `ConnectionForm` inline é o único ponto de cadastro de Item ID, e não mostra
  resultado/cobertura.
- `POST /connections` não oferece modo de importação inicial assíncrona.
- `ConnectionRemovalIT` não cobria notas/categorizações preservadas após exclusão.

Nenhum endpoint de descoberta/Connect Token foi encontrado ou adicionado.
