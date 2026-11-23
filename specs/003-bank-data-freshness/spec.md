# Feature Specification: Semântica de atualização e qualidade dos dados bancários

**Feature Branch**: `feature/roadmap-f01-bank-freshness`

**Created**: 2026-11-22

**Status**: Draft

**Input**: Criar a Feature F01 — Semântica de atualização e qualidade dos dados bancários do Delta Finance, conforme a seção Fase 01 do roadmap. O usuário deve distinguir quando o provedor/Item informa atualização da origem, quando o Delta consultou metadados/recursos, quando o Delta concluiu a importação local e quais produtos estão ausentes, parciais ou aguardando ação.

## Contexto e baseline de referência

Esta especificação usa como ponto de partida o snapshot de **2026-11-22** (commit `a6eef76310483596b8be504a909191811ec31b50`) do pacote `specs/002-baseline-inventory/baseline/`. O snapshot orienta o escopo, mas foi conferido contra a branch corrente antes de ser registrado aqui.

### IDs de baseline pertinentes

| ID | Relação com a F01 | Como a F01 usa |
| --- | --- | --- |
| `INV-003` | Fundações compartilhadas de criptografia, auditoria, dinheiro, erros e sync | A feature reutiliza os padrões de erro/auditoria e não introduz cálculo financeiro ou abstração paralela. |
| `INV-004` | Contas manuais/importadas e `FinancialAccount.lastSyncAt` | Esse campo é processamento/importação local; não pode ser apresentado como data de atualização da origem. |
| `INV-007` | Conexões, fila durável, scheduler e estados de sync | A feature lê e expõe estados já existentes; não reescreve fila, scheduler, retry ou recuperação. |
| `INV-008` | Credenciais Meu Pluggy, cache, rate limit e cliente HTTP | Os estados de credencial, autorização e erro do provedor já existentes são reutilizados e explicados ao usuário. |
| `INV-031` | Contrato OpenAPI com 64 paths e 87 operações | Qualquer novo campo/visão de qualidade exige atualização do contrato e regeneração dos tipos do frontend. |
| `FLOW-SYNC-CONNECTION` | Fluxo de enfileiramento, importação, idempotência, retry e recuperação | É a fonte dos estados de importação pendente, parcial, vazia e com erro; a feature não substitui esse fluxo. |
| `FLOW-RECONCILE` | Janela mensal de 12 meses, sem gatilho HTTP | A reconciliação é importação histórica, não atualização bancária; não pode ser usada como prova de frescor. |
| `evidence/flows/sync-connection.md` | Sequência detalhada, modos de falha, lista vazia e preservação de dados | Define os estados que a interface deve explicar e as garantias que a feature não pode quebrar. |
| `INV-FIN-018` | “Última sincronização relevante” é a mais recente bem-sucedida entre conexões do filtro | Reforça que não existe um único timestamp global de atualização bancária. |
| `INV-FIN-019` | Falha isolada por conexão; dados já importados permanecem disponíveis | Sustenta o estado de erro temporário com preservação do último dado válido. |
| `INV-FIN-020` | Rate limit/backoff e reprocessamento idempotente | A feature deve refletir “tentativa em andamento” sem prometer atualização e sem duplicar importação. |
| `INV-FIN-022` | Ausência em leitura completa marca indisponível, nunca apaga histórico | Sustenta a cobertura “indisponível/não compartilhado” sem confundir com remoção de dados. |
| `INV-FIN-023` | Falha de investimentos não interrompe contas/cartões/transações | Permite representar cobertura parcial por produto sem derrubar a conexão inteira. |
| `INV-FIN-025` / `INV-FIN-026` | Campos sensíveis cifrados; sem segredo/PII em log, erro ou exportação | A visão de qualidade não pode expor itemId integral, payload do provedor ou dado financeiro sensível. |
| `evidence/invariants/source.md` | Registra `INV-03` (semântica de `lastUpdatedAt`) e `INV-02` (payloads reais) como pendências | A documentação pública descreve o campo como última sincronização do Item, mas o payload real do Item proxy Meu Pluggy ainda não foi validado. A feature usa “sincronização no provedor” e mantém a origem bancária como dimensão separada; sem o campo, o estado é desconhecido. |
| `evidence/invariants/sync-reconciliation.md` | Testes `SyncRecoveryIT` e `SyncCancellationIT` de preservação, leitura truncada e remoção | São a regressão obrigatória para não apagar dados em respostas vazias/parciais. |
| `evidence/reuse-validation.md`, seção 1 | Identifica quatro camadas de timestamp e o cuidado com `lastUpdatedAt` | Impede tratar `FinancialAccount.lastSyncAt`, `PluggyConnection.lastSyncAt`, `PluggyIntegration.lastSyncAttemptAt/lastSuccessfulSyncAt` ou `ProviderInvestmentSync.lastSyncedAt` como atualização da origem. |
| `baseline-qa.md` / `evidence/qa/backend.md` | Falhas preexistentes `KF-001`–`KF-003` em `InvoiceIT` | A execução atual deve ser comparada antes de classificar qualquer falha como regressão da F01. |

### Terminologia

| Termo | Significado nesta feature |
| --- | --- |
| Provedor / Item | Pluggy e o Item proxy da modalidade Meu Pluggy usado pelo Delta. |
| `providerLastUpdatedAt` | Timestamp de sincronização informado pelo provedor (campo `lastUpdatedAt` no Item proxy). A documentação pública o descreve como última sincronização do Item; o payload real do Meu Pluggy ainda deve ser confirmado. Não é sinônimo de “última atualização bancária”. |
| Consulta de metadados/recursos | Momento em que o Delta leu os metadados e a lista de recursos disponíveis do Item. Não é atualização da origem nem importação local. |
| Importação local (`lastImportedAt`) | Momento em que o Delta concluiu o processamento/importação dos dados para o seu armazenamento local. Não prova que a origem foi atualizada. |
| `resourcesCollectedAt` | Momento em que os metadados/recursos foram coletados. Não é a data da última transação nem prova de frescor dos dados. |
| `nextAutoSyncAt` | Próxima atualização automática informada pelo provedor. Nulo é normal/não aplicável no Item proxy Meu Pluggy. |
| Cobertura | Disponibilidade de cada produto/recurso na origem e situação da sua importação local, distinta da saúde da conexão. |

### Guardrails aplicados

| Guardrail | Aplicação na F01 |
| --- | --- |
| `G1` | Preservar `SyncScheduler`, `SyncJobService`, fila, retry/backoff, recuperação e estados de `sync_job`/`sync_run`; qualquer alteração exige teste de regressão. |
| `G3` | Preservar idempotência, deduplicação e o mock `PluggyStub`/`MockWebServer`; não contatar a Pluggy real em testes. |
| `G4` | Migrations são imutáveis; qualquer persistência nova usa migration aditiva e `MigrationIT`. |
| `G5` | Toda visão de qualidade/cobertura é escopada pelo usuário autenticado; nenhuma consulta cruza conexões de titulares diferentes. |
| `G6` | Nenhum itemId integral, token, payload bruto do provedor ou valor financeiro real em logs, telas, testes ou evidências. |
| `G7` | Alteração de contrato atualiza `specs/001-finance/contracts/openapi.yaml`, regenera `client/src/lib/api/schema.d.ts` e passa `openapi:check`. |
| `G8` | Antes de substituir qualquer mecanismo, citar inventário, fluxo e teste que comprovam o comportamento atual. |
| `G9` | Este snapshot é datado; se o código mudar, registrar novo commit/data/delta em vez de reescrever a evidência silenciosamente. |

### Fatos confirmados na branch corrente

| Fato | Evidência atual |
| --- | --- |
| O Item proxy já carrega metadados de atualização e de pendência; a lista de recursos é consultada separadamente. | `PluggyModels.PluggyItem` possui `lastUpdatedAt`, `resourcesCollectedAt`, `products`, `hasResourcesPendingAuthorization` e `nextAutoSyncAt`; `PluggyDataClient.getItem` os mapeia e `listItemResources` consulta os recursos. |
| A cobertura de investimentos já usa a lista de recursos. | `PluggyDataClient.listItemResources` e `InvestmentImportService` derivam disponibilidade/pendência de recursos, não de `products`. |
| A conexão ainda não persiste todos os metadados de origem. | `PluggyConnection` persiste consentimento, `nextAutoSyncAt` e `lastSyncAt`; `updateProviderMetadata` grava instituição, consentimento e `nextAutoSyncAt`, mas não `lastUpdatedAt`, `resourcesCollectedAt` ou cobertura de produtos. |
| A visão pública de conexão ainda não expõe frescor/cobertura. | `ConnectionView` e o schema OpenAPI `Connection` expõem `consentExpiresAt`, `lastSyncAt` e `lastErrorCode`, sem timestamps do provedor nem cobertura por produto. |
| Os timestamps locais têm semânticas distintas. | `FinancialAccount.applyImported` grava `lastSyncAt` no processamento local; `PluggyConnection.recordSync` grava a última sincronização bem-sucedida; `PluggyIntegration` separa tentativa e sucesso; `ProviderInvestmentSync.lastSyncedAt` registra a leitura de investimentos. |
| A interface atual mistura rótulos. | `ConnectionsList` chama `lastSyncAt` de “Última leitura” e oferece “Sincronizar agora”; `overallSyncState` chama de “Atualizado” o que é apenas `lastSuccessfulSyncAt` local. |
| Os estados de ação já existem parcialmente. | `SyncStateService` distingue consentimento expirado, autorização expirada, falha de login/credencial, item indisponível e falhas temporárias; `SyncRecoveryIT` preserva dados em falha/lista vazia. |
| A cobertura de produtos ainda é parcial. | Hoje só investimentos possuem diagnóstico de cobertura por conexão; não há visão consolidada de contas, cartões, transações, faturas e investimentos. |

### Execução atual do QA (comparação com o baseline)

Em **2026-11-22 22:59 -03:00**, a execução direcionada
`./mvnw -B --no-transfer-progress -Dit.test=InvoiceIT failsafe:integration-test failsafe:verify`
resultou em **29 testes, 3 falhas, 0 erros**. As três falhas são exatamente as
preexistentes `KF-001`, `KF-002` e `KF-003`, com os mesmos valores observados na
baseline:

| ID | Teste | Esperado | Obtido |
| --- | --- | --- | --- |
| `KF-001` | `InvoiceIT.estornoAutomaticoViraEspelhoSemEfeitoDeRelatorio` | `80.00` | `0.00` |
| `KF-002` | `InvoiceIT.transacaoPendenteSuspendeEEspelhoEReativaAoTornarEfetiva` | 1 item | 0 itens |
| `KF-003` | `InvoiceIT.remocaoNaOrigemSuspendeEspelhoAteReativacao` | `SOURCE_REMOVED` | `POSTED` |

Nenhuma outra falha apareceu. A F01 não deve corrigir essas falhas nem
classificá-las como regressão sem uma execução comparável e evidência nova.

## User Scenarios & Testing *(mandatory)*

### User Story 1 - Distinguir as três referências temporais (Priority: P1)

Como titular de uma conexão bancária, quero ver separadamente quando o provedor
informa que os dados da origem foram atualizados, quando o Delta consultou os
metadados/recursos disponíveis e quando o Delta concluiu a importação local, para
saber se um número parece antigo por causa do banco, da consulta ou da
importação.

**Why this priority**: é o núcleo da F01. Sem essa distinção, qualquer data local
pode ser interpretada como “o banco atualizou agora”, o que corrompe a confiança
no saldo e no frescor dos dados.

**Independent Test**: com uma conexão sintética que tenha timestamps distintos e
não distintos (nulos), abrir a visão de conexão e conferir se cada dimensão
aparece com rótulo próprio; nenhuma data local pode ocupar o lugar da data da
origem, e campos nulos devem aparecer como “não informado” ou “não se aplica”.

**Acceptance Scenarios**:

1. **Given** uma conexão com data informada pelo provedor, data de consulta de
   recursos e data de conclusão da importação local diferentes, **When** o
   usuário abre os detalhes da conexão, **Then** as três datas aparecem com
   rótulos distintos e com a origem de cada uma explicitada.
2. **Given** uma conexão sem data de atualização informada pelo provedor,
   **When** o usuário abre os detalhes, **Then** a dimensão aparece como “não
   informado” e o resumo não afirma que a origem está atualizada.
3. **Given** uma conexão sem evidência de que o timestamp do provedor
   representa atualização da instituição bancária, **When** o usuário abre os
   detalhes, **Then** o campo é rotulado como “sincronização no provedor” e não
   como “última atualização bancária”; a dimensão da origem bancária permanece
   desconhecida ou não confirmada.
4. **Given** uma conexão com `resourcesCollectedAt` preenchido, **When** o
   usuário abre os detalhes, **Then** o valor é rotulado como coleta de
   metadados/recursos, nunca como data da última transação ou atualização da
   origem.
5. **Given** uma conexão Meu Pluggy com `nextAutoSyncAt` nulo, **When** o
   usuário abre os detalhes, **Then** o campo aparece como “não se aplica” e não
   gera erro, alerta ou estado de atenção.
6. **Given** uma conexão cujo último processamento local foi bem-sucedido mas a
   origem não informou atualização, **When** o usuário consulta o resumo,
   **Then** a importação local aparece como concluída e o frescor da origem
   permanece desconhecido, sem misturar as duas conclusões.

---

### User Story 2 - Entender a cobertura por produto e recurso (Priority: P1)

Como titular, quero ver quais produtos e recursos a instituição disponibiliza,
quais estão aguardando autorização, quais não são compartilhados e quais ainda
não puderam ser verificados, para saber se uma informação ausente é uma limitação
da origem e não um problema da conexão.

**Why this priority**: hoje o usuário só consegue inferir cobertura pela ausência
de dados. A cobertura explícita evita interpretar “não veio investimento” como
“não existe investimento” ou como “a conexão caiu”.

**Independent Test**: com uma conexão que tenha contas disponíveis,
investimentos aguardando autorização e cartões indisponíveis, abrir a visão de
cobertura e conferir cada produto com seu estado; repetir com lista de recursos
vazia/truncada e conferir que o resultado é “desconhecido”, não “ausente”.

**Acceptance Scenarios**:

1. **Given** uma conexão saudável com recursos de contas disponíveis e
   investimentos pendentes de autorização, **When** o usuário abre a cobertura,
   **Then** contas aparecem como disponíveis, investimentos como aguardando
   autorização e as contagens distinguem total conhecido, disponível e pendente,
   mantendo a conexão saudável.
2. **Given** uma lista completa de recursos que declara cartões como
   indisponíveis, **When** o usuário abre a cobertura, **Then** cartões aparecem
   como indisponíveis/não compartilhados com explicação, sem desaparecer da
   lista nem ser tratado como exclusão de dados.
3. **Given** uma lista de recursos vazia, incompleta, truncada ou não suportada
   pelo conector, **When** o usuário abre a cobertura, **Then** o estado é
   “desconhecido” ou “verificação parcial”, nunca “nenhum produto” ou “não
   compartilhado” por inferência. Uma lista vazia só é conclusiva de “não
   compartilhado” quando a página estiver completa e `resourcesCollectedAt`
   estiver preenchido.
4. **Given** uma conexão com ação necessária e cobertura parcial, **When** o
   usuário consulta a visão, **Then** saúde da conexão e cobertura dos dados
   aparecem como dimensões separadas, cada uma com seu próprio estado.
5. **Given** um produto disponível na origem cuja importação local falhou,
   **When** o usuário consulta a cobertura, **Then** o produto mostra
   disponibilidade na origem e falha de importação local como informações
   distintas, sem afirmar que o produto não existe.
6. **Given** um produto informado em `products` mas ausente da lista de recursos,
   **When** o usuário consulta a cobertura, **Then** o estado é “desconhecido”
   ou “não verificado”, não “ausente”.
7. **Given** dois titulares com integrações e conexões independentes, **When**
   um deles consulta qualidade e cobertura, **Then** vê somente as próprias
   conexões e não consegue inferir estado, produto ou timestamp do outro.

---

### User Story 3 - Reconhecer e resolver o que exige ação (Priority: P1)

Como titular, quero que consentimento expirado, autorização expirada, falha de
credencial, Item indisponível, erro temporário do provedor, importação pendente,
importação parcial e informação desconhecida sejam estados distintos, com uma
próxima ação clara quando houver ação possível, para não esperar por dados que
não chegarão sozinhos nem agir quando o sistema já está tentando novamente.

**Why this priority**: uma mesma mensagem genérica de erro faz o usuário trocar
credenciais sem necessidade ou esperar por uma reautorização que só ele pode
fazer. A distinção reduz suporte e evita decisões erradas.

**Independent Test**: percorrer uma matriz de estados sintéticos (consentimento
expirado, autorização expirada, credencial recusada, Item indisponível, rate
limit/timeout, importação pendente, parcial e desconhecido) e conferir que cada
um tem explicação própria, ação correta e que nenhum promete atualização bancária
imediata.

**Acceptance Scenarios**:

1. **Given** consentimento bancário expirado, **When** o usuário consulta a
   conexão, **Then** vê “consentimento expirado”, é orientado a reautorizar no
   Meu Pluggy e atualizar o itemId, e os dados locais anteriores continuam
   disponíveis.
2. **Given** autorização anual da aplicação expirada, credencial recusada ou Item
   indisponível, **When** o usuário consulta a conexão, **Then** cada condição
   tem nome, explicação e próximo passo próprios, sem ser agrupada em um erro
   genérico.
3. **Given** rate limit, timeout ou indisponibilidade temporária do provedor,
   **When** o usuário consulta a conexão, **Then** vê “erro temporário”, é
   informado de que a próxima tentativa é automática e que os dados anteriores
   permanecem disponíveis, sem ser instruído a trocar credenciais.
4. **Given** uma consulta/importação enfileirada ou em andamento, **When** o
   usuário consulta a conexão, **Then** vê “importação pendente”, sem afirmação
   de sucesso ou falha e sem promessa de que a origem será atualizada.
5. **Given** importação parcial, **When** o usuário consulta a conexão, **Then**
   vê quais produtos foram importados e quais falharam ou ficaram pendentes, sem
   que o resultado geral seja apresentado como completo.
6. **Given** evidência insuficiente para determinar frescor ou cobertura,
   **When** o usuário consulta a conexão, **Then** vê “desconhecido” com
   explicação, não um erro nem um estado saudável inventado.
7. **Given** uma conexão com ação necessária e dados anteriores válidos,
   **When** o usuário consulta a visão, **Then** a ação necessária é destacada
   sem apagar, zerar ou esconder os dados já importados.
8. **Given** uma falha do provedor cujo detalhe contém itemId, token ou payload
   bruto, **When** o usuário consulta a visão e os diagnósticos, **Then** apenas
   código estável e mensagem sanitizada aparecem, sem segredo nem dado integral.
9. **Given** uma conexão com ação necessária e uma importação pendente ao mesmo
   tempo, **When** o usuário consulta o resumo, **Then** o estado dominante é
   “ação necessária” com o motivo correspondente, sem esconder a pendência nem
   os dados preservados.

---

### User Story 4 - Preservar o último dado válido (Priority: P1)

Como titular, quero que falhas, respostas vazias ou respostas incompletas do
provedor não apaguem nem zerem os dados já importados, para continuar consultando
meu histórico e saber que ele está marcado como possivelmente desatualizado.

**Why this priority**: a pior falha de confiança é a ausência de dados ser
confundida com saldo zero. A preservação já é uma invariante do produto e precisa
ser mantida e visível na nova camada de qualidade.

**Independent Test**: simular falha do provedor, lista vazia e leitura truncada
em uma conexão com dados anteriores; conferir que os registros continuam
consultáveis, que os totais não viram zero e que o resumo indica erro/parcial/
desconhecido em vez de “provedor atualizado”.

**Acceptance Scenarios**:

1. **Given** uma conexão com contas e transações importadas, **When** o provedor
   falha temporariamente, **Then** os dados anteriores continuam consultáveis e
   o resumo mostra erro temporário ou possível desatualização, sem zerar saldos.
2. **Given** uma leitura de transações que retorna lista vazia, **When** a
   importação termina, **Then** nenhum dado anterior é removido e o estado é
   vazio/parcial/desconhecido conforme a evidência, nunca “provedor atualizado”
   por consequência da lista vazia.
3. **Given** uma verificação de recursos incompleta, **When** a cobertura é
   exibida, **Then** a última cobertura conhecida permanece com sua data de
   observação e não é substituída por “ausente”.
4. **Given** uma falha de importação local depois de uma leitura bem-sucedida do
   provedor, **When** o usuário consulta a qualidade, **Then** a leitura da
   origem e a importação local aparecem separadas, com a falha local explícita e
   sem avançar a data de conclusão da importação.
5. **Given** uma falha do provedor, **When** o usuário consulta os timestamps,
   **Then** a data de atualização da origem não avança e nenhuma data de sucesso
   é inventada.
6. **Given** a recuperação posterior do provedor, **When** a sincronização
   seguinte conclui, **Then** o estado volta a refletir a evidência atual e a
   reimportação continua idempotente, sem duplicar registros.

---

### User Story 5 - Solicitar uma verificação local sem promessa de refresh (Priority: P2)

Como titular, quero uma ação clara para verificar e importar os dados que o
provedor já disponibilizou, sabendo que essa ação não força uma atualização
imediata na instituição financeira, para usar a ação no momento certo sem criar
expectativa falsa.

**Why this priority**: a ação já existe e é útil como contingência, mas precisa
de linguagem correta. É menos crítica que a semântica e a preservação, por isso
vem depois.

**Independent Test**: acionar a verificação em uma conexão com dados disponíveis
e conferir o texto da ação, o estado de importação pendente e a ausência de
qualquer afirmação de refresh bancário; repetir enquanto o job está ativo e
conferir que não há duplicação.

**Acceptance Scenarios**:

1. **Given** uma conexão ativa, **When** o usuário vê a ação manual, **Then** o
   rótulo e o texto explicam que ela verifica/importa dados já disponibilizados
   e não solicita atualização imediata à instituição.
2. **Given** que o usuário aciona a verificação, **When** a solicitação é aceita,
   **Then** o estado passa a “importação pendente” e o resultado posterior é
   exibido como consequência da leitura local, sem afirmar que o banco acabou de
   atualizar.
3. **Given** uma verificação já pendente, **When** o usuário aciona novamente,
   **Then** não há duplicação de importação nem criação de estados conflitantes.
4. **Given** uma conexão cujo provedor não oferece atualização manual de Item
   proxy, **When** o usuário consulta as ações, **Then** não existe controle que
   prometa refresh imediato do Item e a atualização automática diária é
   explicada.
5. **Given** uma conexão ativa, **When** o usuário consulta a qualidade,
   **Then** não há contador local de cotas Open Finance nem promessa de
   disponibilidade baseada em conector direto ou Sandbox.
6. **Given** navegação por teclado ou leitor de tela, **When** o usuário percorre
   estados, cobertura e ações, **Then** cada estado tem nome acessível, a ação
   correspondente é alcançável e nenhuma informação depende apenas de cor.

---

### Edge Cases

- Todos os timestamps são nulos: a visão mostra “não informado”/“desconhecido” e
  não usa o horário atual como substituto.
- `providerLastUpdatedAt` é anterior à última importação local: a importação
  local pode estar concluída, mas a origem não é apresentada como atualizada.
- `providerLastUpdatedAt` é posterior à última importação local: o resumo indica
  que há dados disponíveis ainda não importados, sem afirmar que a importação
  local ocorreu.
- `providerLastUpdatedAt` está no futuro além da tolerância operacional
  documentada (2 horas): a inconsistência é sinalizada como desconhecida, não
  como frescor garantido.
- `resourcesCollectedAt` existe, mas `lastUpdatedAt` é nulo: a coleta de
  recursos é exibida como tal; o frescor da origem continua desconhecido.
- `nextAutoSyncAt` é nulo: “não se aplica” para Item proxy Meu Pluggy, sem erro.
- Consentimento expira exatamente no instante da consulta ou já está vencido:
  estado de ação necessária, com dados anteriores preservados.
- Conexão em `SYNCING` com dados anteriores: “importação pendente”, sem apagar o
  último estado válido nem apresentar os dados como recém-atualizados.
- `products` contém um produto, mas a lista de recursos está vazia, truncada ou
  não é suportada: cobertura desconhecida, não ausente. Exceção: lista vazia,
  completa e com `resourcesCollectedAt` preenchido significa que a instituição
  não compartilhou aquele produto naquele consentimento.
- Lista completa de recursos com estados `AVAILABLE`, `PENDING_AUTHORISATION`,
  `UNAVAILABLE` ou estado desconhecido: cada estado tem tratamento próprio.
- Provedor retorna lista vazia depois de dados anteriores: nada é removido;
  estado vazio/parcial/desconhecido conforme a completude da leitura.
- Provedor retorna erro de autorização e depois volta a responder: o estado de
  ação necessária é substituído pela evidência nova somente após sucesso.
- Duas conexões com estados diferentes: o resumo agregado não pode declarar tudo
  atualizado se uma delas estiver desatualizada, desconhecida ou parcial.
- Uma conexão tem dados válidos preservados, mas o Item foi removido: histórico
  continua consultável e a cobertura não é apagada.
- Um produto está disponível na origem, mas a importação local falhou: a
  disponibilidade e a falha local aparecem em dimensões distintas.
- Usuário possui duas integrações independentes: a qualidade de uma não altera
  nem revela a da outra.
- Dois titulares possuem conexões com a mesma instituição: nenhuma visão,
  contagem ou mensagem permite inferir a existência ou o estado da conexão do
  outro.
- O usuário aciona verificação manual enquanto um job já está ativo: o estado
  permanece idempotente e não duplica a importação.
- O provedor não oferece o endpoint de recursos (conector sem suporte): cobertura
  desconhecida, sem tratar como “não compartilhado”.
- A conexão nunca importou dados e não há evidência de cobertura: estado
  “desconhecido” com `reasonCode=NOT_YET_VERIFIED` (ou “importação pendente”, se
  houver job ativo), distinto de “saldo zero” e de “origem vazia”. `NO_DATA` só
  ocorre após uma conclusão `EMPTY`.

## Requirements *(mandatory)*

### Functional Requirements

**Semântica temporal**

- **FR-001**: O sistema DEVE apresentar, por conexão, três dimensões temporais
  distintas e rotuladas: (a) atualização da origem informada pelo
  provedor/Item; (b) consulta, pelo Delta, dos metadados/recursos disponíveis;
  (c) conclusão da importação local.
- **FR-002**: Quando uma dimensão temporal não tiver valor de origem confiável, o
  sistema DEVE exibir “não informado” ou “não se aplica”, conforme o caso, e NÃO
  DEVE substituir o valor por horário local, data de criação, data de edição ou
  qualquer timestamp inventado.
- **FR-003**: O sistema NÃO DEVE classificar a atualização da origem bancária
  usando o timestamp do provedor. O campo `lastUpdatedAt` PODE ser exibido como
  “sincronização no provedor” quando presente, com procedência explícita; a
  dimensão “origem bancária atualizada” DEVE permanecer desconhecida sem
  evidência específica. Se o campo estiver ausente, a dimensão de sincronização
  do provedor também é desconhecida. Nenhum campo bruto do provedor pode ser
  apresentado como “última atualização bancária”.
- **FR-004**: O sistema DEVE tratar `resourcesCollectedAt` como momento de coleta
  de metadados/recursos, NUNCA como data da última transação, data de atualização
  da origem ou prova de frescor dos dados.
- **FR-005**: O sistema DEVE tratar `nextAutoSyncAt` nulo como normal/não
  aplicável para Item proxy Meu Pluggy, sem gerar erro, alerta ou estado de
  atenção, e sem inventar uma próxima data.
- **FR-006**: O sistema NÃO DEVE apresentar nenhuma data de processamento,
  importação ou tentativa local como data de atualização da origem bancária.
  Isso inclui as datas locais de conta, conexão, integração e leitura de
  investimentos. Esses valores DEVEM ser rotulados como processamento,
  importação ou tentativa local. O mapeamento técnico desses campos está
  registrado na seção de baseline (`FinancialAccount.lastSyncAt`,
  `PluggyConnection.lastSyncAt`,
  `PluggyIntegration.lastSyncAttemptAt/lastSuccessfulSyncAt` e
  `ProviderInvestmentSync.lastSyncedAt`).

**Resumo de qualidade e frescor**

- **FR-007**: O sistema DEVE exibir, por conexão, um resumo de qualidade/frescor
  com um dos seguintes estados: “provedor atualizado”, “provedor possivelmente
  desatualizado”, “frescor da origem desconhecido”, “importação pendente”,
  “importação parcial”, “erro temporário”, “ação necessária” ou “sem dados”. O
  resumo DEVE incluir o motivo e a evidência temporal que o sustenta. Quando o
  estado for “frescor da origem desconhecido”, o motivo DEVE distinguir
  timestamp do provedor ausente/inconsistente de cobertura desconhecida ou ainda
  não verificada.
- **FR-008**: O resumo DEVE seguir precedência conservadora: ação necessária;
  erro temporário; importação pendente; importação parcial; sem dados; e, por
  último, classificação de frescor. Um estado mais grave NÃO DEVE ser ocultado
  por outro mais favorável.
- **FR-009**: O sistema SÓ DEVE usar o estado “provedor atualizado” quando houver
  evidência confirmada de sincronização recente do provedor dentro da cadência
  suportada (atualmente diária) e da tolerância operacional documentada. Esse
  estado NÃO DEVE ser apresentado como atualização da instituição de origem;
  importação local bem-sucedida, `resourcesCollectedAt` recente ou conexão
  saudável NÃO são prova de origem atualizada. A origem bancária só pode ser
  declarada atualizada com evidência específica para isso.
- **FR-010**: Saúde da conexão e qualidade/cobertura dos dados DEVEM ser
  dimensões independentes. Uma conexão saudável PODE ter dados desatualizados,
  desconhecidos ou parciais; uma conexão com ação necessária PODE manter dados
  válidos preservados.

**Cobertura por produto e recurso**

- **FR-011**: O sistema DEVE apresentar cobertura por produto/recurso para cada
  conexão, distinguindo, no mínimo: disponibilidade na origem (“disponível”,
  “aguardando autorização”, “indisponível/não compartilhado”, “erro de
  verificação”, “desconhecido”, “não aplicável”) e situação da importação local
  (“importado”, “pendente”, “parcial”, “falhou”, “não iniciado”, “desconhecido”).
- **FR-012**: A cobertura DEVE ser baseada apenas em evidência conclusiva do
  provedor. A lista `products`, uma resposta vazia de um endpoint de produto, um
  endpoint de recursos não suportado, uma página truncada ou uma resposta
  parcial NÃO DEVEM ser interpretados como ausência de produto. Uma lista de
  recursos vazia só é conclusiva de “não compartilhado” quando a página estiver
  completa e `resourcesCollectedAt` estiver preenchido; com
  `resourcesCollectedAt` nulo, o estado é “desconhecido”.
- **FR-013**: Quando a cobertura for desconhecida ou parcial, o sistema DEVE dizer
  isso explicitamente e NÃO DEVE exibir zero produtos, “não compartilhado” ou
  “nenhum dado” como fato.
- **FR-014**: Contagens de cobertura, quando exibidas, DEVEM distinguir total
  conhecido, disponível, pendente e indisponível; nenhuma contagem DEVE ser
  inventada quando a evidência for incompleta.
- **FR-015**: A cobertura de cada produto DEVE permanecer separada do estado de
  saúde da conexão e do resultado da importação local, sem que um substitua o
  outro.

**Estados de ação, erro e pendência**

- **FR-016**: O sistema DEVE distinguir, com explicação e próximo passo
  específicos: consentimento bancário expirado, autorização anual da aplicação
  expirada, falha de credencial, Item indisponível/removido, erro temporário do
  provedor (rate limit, timeout, indisponibilidade), importação pendente,
  importação parcial e informação desconhecida.
- **FR-017**: Estados que dependem de ação do usuário DEVEM indicar exatamente
  qual ação é possível (por exemplo, reautorizar no Meu Pluggy e atualizar o
  itemId) e NÃO DEVEM ser apresentados como falha temporária com retry
  automático.
- **FR-018**: Estados temporários DEVEM informar que a próxima tentativa é
  automática e que os dados anteriores permanecem disponíveis, sem instruir o
  usuário a trocar credenciais.
- **FR-019**: “Importação pendente” NÃO DEVE ser apresentada como sucesso nem
  como falha. “Importação parcial” DEVE identificar quais produtos foram
  importados e quais falharam ou ficaram pendentes.
- **FR-020**: “Desconhecido” DEVE ser um estado explícito com explicação, nunca
  convertido em erro, sucesso ou ausência de dados.

**Ação manual e limites**

- **FR-021**: Toda ação manual que apenas verifica/importa dados já
  disponibilizados DEVE ter rótulo e texto que deixem claro que ela não solicita
  atualização imediata à instituição financeira. Rótulos como “atualizar banco”
  ou equivalentes NÃO DEVEM ser usados.
- **FR-022**: A ação manual DEVE refletir o estado pendente, o progresso e o
  resultado, sem prometer refresh bancário; solicitações repetidas enquanto
  houver job ativo NÃO DEVEM duplicar importação nem criar estados conflitantes.
- **FR-023**: O sistema NÃO DEVE oferecer atualização manual de Item proxy nem
  contabilizar cotas Open Finance localmente sem contrato oficial. A atualização
  de `itemId` pela operação existente de conexão não é refresh de Item proxy e
  permanece suportada; a proibição se aplica a refresh/update do Item proxy no
  provedor.

**Preservação do último dado válido**

- **FR-024**: Falha, timeout, rate limit, resposta vazia ou resposta parcial do
  provedor NÃO DEVEM remover, zerar, ocultar ou sobrescrever dados válidos já
  importados.
- **FR-025**: Em falha do provedor ou da importação local, a data de atualização
  da origem NÃO DEVE avançar; a data da tentativa local PODE avançar somente se
  estiver rotulada como tentativa, não como sucesso.
- **FR-026**: Em falha de uma nova verificação de cobertura, a última cobertura
  conhecida DEVE permanecer consultável com sua data de observação e NÃO DEVE ser
  substituída por “ausente”.
- **FR-027**: Quando o provedor se recuperar, o estado DEVE voltar a refletir a
  evidência atual e a reimportação DEVE permanecer idempotente, sem duplicar
  registros.

**Privacidade, contrato e acessibilidade**

- **FR-028**: Toda visão de qualidade/cobertura DEVE ser escopada pelo usuário
  autenticado, sem permitir leitura, agregação ou inferência de conexões de
  outro titular.
- **FR-029**: As mensagens e estados DEVEM ser compreensíveis sem depender
  exclusivamente de cor, operáveis por teclado e compatíveis com leitor de tela,
  com a ação associada ao estado correspondente.
- **FR-030**: A visão NÃO DEVE expor itemId integral, token, payload bruto do
  provedor, valor financeiro sensível ou detalhe interno de erro em logs,
  telas, exportações ou telemetria.

### Key Entities *(include if data involved)*

- **Conexão bancária (Item)**: vínculo entre o usuário e uma autorização Meu
  Pluggy; possui saúde, consentimento, próxima atualização automática e relação
  com os produtos disponibilizados.
- **Evidência temporal**: registro de uma data informada pelo provedor, de uma
  consulta de metadados/recursos ou de uma tentativa/conclusão de importação
  local, com procedência, rótulo e estado de confirmação.
- **Execução de importação local**: tentativa de leitura/importação com resultado
  (sucesso, vazio, parcial, erro, pendente), horários e contagens; não representa
  atualização da origem.
- **Cobertura de produto**: disponibilidade de um produto/recurso na origem e
  situação da sua importação local, com estado, contagens quando conhecidas e
  data de observação.
- **Resumo de qualidade**: síntese conservadora por conexão, com estado, motivo,
  evidência temporal e próxima ação aplicável.
- **Ação necessária**: condição que depende do usuário ou do provedor, com
  explicação, impacto sobre os dados e próximo passo (reautorizar, trocar
  credencial, aguardar retry, verificar novamente etc.).

## Success Criteria *(mandatory)*

### Measurable Outcomes

- **SC-001**: Em 100% das conexões testadas, as três dimensões temporais
  aparecem separadas ou com “não informado”/“não se aplica”; nenhuma data local
  ocupa o lugar da atualização da origem.
- **SC-002**: Em uma matriz de campos nulos e preenchidos, 0 casos exibem horário
  atual, data de criação ou data de importação como se fosse atualização da
  origem.
- **SC-003**: Em teste de usabilidade com pelo menos 5 participantes, pelo menos
  90% distinguem corretamente “sincronização no provedor”, “importação local” e
  “desconhecido” sem ajuda.
- **SC-004**: 100% dos estados de ação necessária, erro temporário, importação
  pendente, parcial e desconhecido apresentam uma explicação e uma próxima ação
  coerente; 0 mensagens prometem atualização bancária imediata.
- **SC-005**: Em uma matriz de combinações de saúde da conexão × qualidade ×
  cobertura, 100% mantêm as dimensões independentes; nenhuma conexão saudável com
  dados desatualizados/desconhecidos é rotulada como “provedor atualizado”.
- **SC-006**: Após falha, resposta vazia ou resposta parcial simulada, 100% dos
  registros válidos anteriormente importados permanecem consultáveis e nenhum
  saldo ou total é reduzido a zero apenas por causa da falha.
- **SC-007**: Pelo menos 90% dos participantes identificam, em até 30 segundos,
  quais produtos de uma conexão estão pendentes ou indisponíveis.
- **SC-008**: Em 100% das conexões com `nextAutoSyncAt` nulo, o estado exibido é
  “não se aplica” e não há alerta ou erro associado.
- **SC-009**: As telas e componentes alterados não apresentam violações críticas
  nas verificações automatizadas de acessibilidade e podem ser operados
  integralmente por teclado.
- **SC-010**: Em 100% dos casos, a visão de lista e a visão detalhada da mesma
  conexão apresentam o mesmo estado, os mesmos rótulos e a mesma evidência
  temporal, sem contradição entre superfícies.

## Assumptions

- O Item proxy usado pelo Delta reflete as atualizações da origem, é atualizado
  diariamente pelo Meu Pluggy e não aceita atualização manual por API;
  `nextAutoSyncAt = null` é normal nesse tipo de Item.
- A documentação oficial descreve `lastUpdatedAt` como data da última
  sincronização do Item, não como data de atualização da instituição. O payload
  real do Item proxy Meu Pluggy ainda deve ser confirmado (`INV-02`/`INV-03`);
  por isso a feature usa o campo como “sincronização no provedor” e mantém a
  atualização da origem bancária como dimensão separada/desconhecida quando não
  houver evidência. A feature deve entregar valor mesmo sem esse campo, sem
  inventar frescor.
- Para a classificação de frescor, quando a semântica for confirmada, a cadência
  diária do provedor é interpretada como até 24 horas desde a atualização
  informada, com tolerância operacional de 2 horas para atraso do provedor.
- O Delta continua sendo a autoridade sobre o estado local de importação; a fila
  durável, o scheduler, o retry/backoff e a idempotência existentes são
  reutilizados sem reescrita.
- A lista de recursos é a evidência de cobertura do consentimento: página
  completa com `resourcesCollectedAt` preenchido permite concluir “não
  compartilhado” quando não há recursos do produto; `resourcesCollectedAt` nulo
  ou página incompleta mantém o estado “desconhecido”. Ela não prova que o Delta
  possui o registro correspondente; isso é uma questão de importação local.
- O último dado válido importado permanece disponível localmente quando a origem
  falha ou retorna informação vazia/incompleta.
- A F01 atua principalmente na área de conexões e no estado de sincronização. A
  apresentação de frescor/cobertura no Dashboard e a reorganização visual ampla
  pertencem à F03.
- Os estados de conexão existentes continuam válidos; a feature os complementa
  com qualidade, frescor e cobertura, sem redefinir o significado de saúde da
  conexão.
- Não há contrato oficial de cotas Open Finance disponível; a feature não
  contabiliza cotas nem promete disponibilidade com base em conector direto ou
  Sandbox.
- As falhas preexistentes `KF-001`–`KF-003` de `InvoiceIT` não fazem parte do
  escopo de correção da F01; qualquer execução deve compará-las ao snapshot antes
  de atribuí-las à feature.
- Usuários são titulares de instalação familiar/self-hosted; não há
  compartilhamento de conexões entre usuários.

## Out of Scope

- Reescrever `SyncScheduler`, `SyncJobService`, fila, retry/backoff, recuperação
  de jobs, cancelamento ou idempotência de importação.
- Criar endpoint ou ação de atualização manual de Item proxy.
- Contabilizar cotas Open Finance localmente.
- Remover dados válidos por causa de resposta vazia, parcial ou falha do
  provedor.
- Redesenhar o Dashboard, a navegação global ou telas fora da área de conexões e
  do estado de sincronização.
- Corrigir as falhas preexistentes de `InvoiceIT` (`KF-001`–`KF-003`) como parte
  desta feature.
- Declarar comprovada a semântica de `lastUpdatedAt` sem evidência datada do Item
  proxy Meu Pluggy.
