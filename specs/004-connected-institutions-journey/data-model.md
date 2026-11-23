# Data Model — F02: jornada de instituições conectadas

**Feature**: `specs/004-connected-institutions-journey`
**Data**: 2026-11-23
**Fonte**: `spec.md`, `research.md`, baseline F00, F01 e código conferido na branch atual.

## Visão geral

A F02 não cria um novo domínio financeiro. Ela reutiliza as entidades
existentes e adiciona uma tabela aditiva para os metadados históricos de
exclusão:

1. **Configuração Meu Pluggy** — `PluggyIntegration`/`IntegrationView`, já
   existentes.
2. **Conexão/instituição** — `PluggyConnection`/`ConnectionView`, já existentes.
3. **Qualidade, frescor e cobertura** — `ConnectionQualitySummary` e
   `ConnectionQualityDetail`, definidos pela F01.
4. **Resultado da importação** — campos de tentativa/conclusão e `SyncRun`, já
   existentes.
5. **Estado da jornada** — projeção derivada no frontend, sem persistência.
6. **Progresso do wizard** — apenas `from`/`step` em URL; dados sensíveis em
   memória React, nunca persistidos.
7. **Metadados históricos de exclusão** — notas/categorizações preservadas após
   a exclusão, sem transações ativas.

Nova migration aditiva `V021` para `connection_deletion_metadata`, conforme
`G4`; `MigrationIT` cobre banco vazio e banco migrado até `V020`.

## Entidades persistidas reutilizadas

### 1. `PluggyIntegration` / `IntegrationView` (sem alteração de schema)

| Campo público | Uso na F02 | Regra |
| --- | --- | --- |
| `id` | Identificador da configuração. | Escopado pelo usuário; nunca compartilhado. |
| `provider` | `MEU_PLUGGY`. | Não há outro provedor nesta feature. |
| `clientIdMasked` | Exibição da configuração pronta. | Client ID integral nunca retorna. |
| `status` | Estado da configuração. | `INCOMPLETE`, `ACTIVE`, `SYNCING`, `SYNCED`, `CREDENTIAL_FAILURE`, `ACTION_REQUIRED`, `AUTHORIZATION_EXPIRED`, `ITEM_UNAVAILABLE`. |
| `lastSyncAttemptAt` | Última tentativa local. | Não é atualização da origem. |
| `lastSuccessfulSyncAt` | Última sincronização local bem-sucedida. | Não é prova de frescor da instituição. |
| `lastErrorCode` | Diagnóstico sanitizado. | Código técnico só em detalhe secundário. |
| `connectionCount` | Conexões que ocupam vaga. | Não é quantidade de contas/cartões. |
| `connectionLimit` | Limite da modalidade Meu Pluggy. | Externo; exibido com data de referência. |
| `connectionLimitCheckedAt` | Data de referência do limite. | Obrigatória para o aviso. |

**Client Secret** não faz parte da visão pública, não é persistido no navegador e
não é reidratado. A entidade já armazena o segredo cifrado no servidor; a F02 não
altera essa regra.

### 2. `PluggyConnection` / `ConnectionView` (sem alteração de schema)

| Campo público | Uso na F02 | Regra |
| --- | --- | --- |
| `id` | Identificador local estável. | Usado em rotas de gestão e qualidade; não é o Item ID. |
| `itemIdMasked` | Referência visual ao código da conexão. | Sempre mascarado; nunca integral. |
| `institutionName` | Nome original do provedor. | Preservado ao renomear localmente. |
| `displayName` | Nome efetivamente exibido. | Personalizado ou original. |
| `nameCustomized` | Indica nome local. | Restaurar volta ao original. |
| `status` | Saúde da conexão. | `INCOMPLETE`, `ACTIVE`, `SYNCING`, `SYNCED`, `CREDENTIAL_FAILURE`, `ACTION_REQUIRED`, `AUTHORIZATION_EXPIRED`, `ITEM_UNAVAILABLE`. |
| `consentExpiresAt` | Consentimento bancário. | Exibir quando disponível; não inventar. |
| `lastSyncAt` | Última sincronização local bem-sucedida. | Não é atualização da origem. |
| `lastErrorCode` | Diagnóstico sanitizado. | Texto técnico secundário. |
| `accountCount` | Total agregado de contas e cartões importados. | Não usar como “contas” separadas de “cartões”. |
| `reservedBalanceTreatment` | Regra de saldo reservado. | Fora do escopo visual principal da F02; preservar. |
| `quality` | Resumo F01. | Fonte de estado, frescor, cobertura e ação. |

**Regra de contagem**: `accountCount` é agregado; as contagens separadas de
contas e cartões vêm de `ConnectionQualityDetail.products` (ver abaixo). A UI
deve rotular o agregado como “contas e cartões importados” e nunca apresentar a
quantidade de conexões como quantidade de contas/cartões.

### 3. `ConnectionQualitySummary` (F01, reutilizado)

| Campo | Uso na F02 |
| --- | --- |
| `state` | Base do estado canônico da jornada. |
| `reasonCode` | Explicação secundária; não é a mensagem principal. |
| `action` | Próximo passo; traduzido para linguagem simples. |
| `actionRequired` | Indica ação do usuário. |
| `providerLastUpdatedAt` | “Sincronização no provedor”; não é atualização bancária. |
| `metadataCheckedAt` | “Consulta do Delta”. |
| `providerResourcesCollectedAt` | Coleta de recursos no provedor. |
| `resourcesCheckedAt` | Verificação local da cobertura. |
| `resourcesCheckErrorCode` | Erro sanitizado de cobertura. |
| `lastImportAttemptAt` | Última tentativa local. |
| `lastImportAttemptStatus` | `SUCCESS`, `PARTIAL`, `EMPTY`, `AUTH_ERROR`, `RATE_LIMITED`, `TIMEOUT`, `FAILED`. |
| `lastImportCompletedAt` | Conclusão local. |
| `lastImportCompletedStatus` | `SUCCESS`, `PARTIAL`, `EMPTY`. |
| `lastImportErrorCode` | Diagnóstico sanitizado. |
| `nextAutoSyncAt` | Nulo é normal no Item proxy Meu Pluggy. |
| `coverageState` | `COMPLETE`, `PARTIAL`, `UNKNOWN`, `ERROR`. |
| `coverageSummary` | Contagens de produtos conhecidos/available/pending/unavailable/unknown. |

### 4. `ConnectionQualityDetail` / `ConnectionProductQuality` (F01, reutilizado)

O detalhe é a fonte das contagens separadas:

| Produto | Campo usado | Interpretação na F02 |
| --- | --- | --- |
| `ACCOUNTS` | `resourceCount` / `availableResourceCount` | Contas encontradas no provedor. |
| `CREDIT_CARDS` | `resourceCount` / `availableResourceCount` | Cartões encontrados no provedor. |
| `TRANSACTIONS` | `importStatus` / `errorCode` | Situação da importação de transações; origem `NOT_APPLICABLE`. |
| `INVESTMENTS` | `resourceCount` / `importStatus` | Cobertura de investimentos; não é contagem de contas/cartões. |

Cada produto também traz `originAvailability`, `importStatus`, `observedAt`,
`checkedAt`, `reasonCode` e `action`. A UI deve mostrar “encontradas no provedor”
e “importadas no Delta” como dimensões distintas. Quando o detalhe estiver
indisponível/desconhecido, exibir “não informado”, nunca zero.

### 5. `SyncRun` (existente)

O histórico de sincronizações continua sendo a evidência da importação inicial e
das tentativas seguintes. A F02 não cria um novo tipo de execução; o job inicial
usa `SYNC_CONNECTION`. A UI mostra o histórico existente, com estado, contagens e
erro sanitizado.

### 6. `connection_deletion_metadata` (nova)

A exclusão definitiva de uma conexão remove as transações importadas, mas
preserva notas e categorizações feitas nelas como metadados históricos. A tabela
é interna, cifrada e escopada por usuário.

| Campo | Tipo | Nulo | Regra |
| --- | --- | --- | --- |
| `id` | `uuid` | não | PK. |
| `user_id` | `uuid` | não | Dono do dado; FK para `app_user(id)` com `on delete cascade`. |
| `connection_id` | `uuid` | não | ID da conexão excluída; sem FK para `pluggy_connection`, que deixa de existir. |
| `transaction_fingerprint` | `bytea` | não | HMAC estável da identidade externa da transação; nunca o ID integral. |
| `category_id` | `uuid` | sim | Categoria associada no momento da exclusão; a definição de categoria é preservada pelo fluxo existente. |
| `category_name_enc` | `bytea` | sim | Snapshot cifrado do nome da categoria no momento da exclusão; preserva o significado se a definição for alterada/removida. |
| `notes_enc` | `bytea` | sim | Notas cifradas com `CryptoService`/`CryptoContext`; nunca texto claro. |
| `created_at` | `timestamptz` | não | Momento do arquivamento, antes da remoção das transações. |

**Constraints e operação:**

- PK `id`; índice `(user_id, connection_id)` para leitura/expurgo.
- `user_id` com `on delete cascade`; a exclusão de conta remove os metadados.
- `notes_enc` usa contexto `(user_id, connection_deletion_metadata, notes, id)`;
  a versão da chave fica no ciphertext do `CryptoService`.
- `transaction_fingerprint` é HMAC; não é exportado e não permite reidentificar
  a transação sem a chave.
- `ConnectionService.remove(deleteHistory=true)` cria as linhas antes de apagar
  as contas/transações importadas.
- Não é exposta nas APIs de conexão. É incluída na exportação de privacidade
  (`ExportDatasetCatalog`) com `connectionId`, `categoryId`, `categoryName`,
  `notes` decifradas apenas para o titular e `createdAt`; o fingerprint/HMAC não
  é exportado.
- Permanece enquanto a conta existir; não é alvo do `RetentionJob` operacional.
  A exclusão da conta é o evento de expurgo.
- Consultas e exportação são escopadas por `user_id`; outro titular recebe 404
  ou conjunto vazio, sem revelar existência.

A alternativa de manter as transações como registros manuais foi rejeitada pela
clarificação (opção D). Nenhum Item ID, segredo, payload bruto ou texto claro de
notas é persistido nessa tabela.

## Modelos de visão da F02 (frontend)

### `ConnectedInstitutionView`

Projeção usada pela página central e pelos cartões:

| Campo | Origem | Regra |
| --- | --- | --- |
| `id` | `Connection.id` | Interno; não é Item ID. |
| `displayName` | `Connection.displayName` | Fallback para `institutionName`. |
| `institutionName` | `Connection.institutionName` | Referência original. |
| `itemIdMasked` | `Connection.itemIdMasked` | Sempre mascarado. |
| `status` | `Connection.status` | Saúde da conexão. |
| `journeyState` | derivado | Rótulo canônico da FR-053. |
| `quality` | `Connection.quality` | Frescor/cobertura resumidos. |
| `accountCount` | `Connection.accountCount` | Agregado de contas e cartões. |
| `accountsFound` | detalhe de qualidade | Contagem separada; `null` se desconhecida. |
| `cardsFound` | detalhe de qualidade | Contagem separada; `null` se desconhecida. |
| `lastImportCompletedAt` | qualidade | Conclusão local. |
| `providerLastUpdatedAt` | qualidade | Sincronização no provedor. |
| `consentExpiresAt` | conexão | Consentimento, quando disponível. |

### `ConnectionResultSummary`

Projeção do resultado após o cadastro:

| Campo | Regra |
| --- | --- |
| `institutionName` | Nome retornado pelo provedor. |
| `journeyState` | Estado canônico; `IMPORT_PENDING` logo após o `201`. |
| `accountsFound` | `resourceCount` de `ACCOUNTS`; `null` se desconhecido. |
| `cardsFound` | `resourceCount` de `CREDIT_CARDS`; `null` se desconhecido. |
| `coverageState` | `COMPLETE`, `PARTIAL`, `UNKNOWN` ou `ERROR`. |
| `providerLastUpdatedAt` | “Sincronização no provedor”; `null` → “não informado”. |
| `lastImportCompletedAt` | “Importação concluída no Delta”; `null` → “em andamento/não concluída”. |
| `lastImportCompletedStatus` | `SUCCESS`, `PARTIAL`, `EMPTY` ou `null`. |
| `action` | Próximo passo derivado. |

### `ConnectionOnboardingProgress` (somente frontend)

| Campo | Persistência | Regra |
| --- | --- | --- |
| `from` | URL (`from`) | `accounts`, `cards`, `dashboard` ou `settings`. |
| `step` | URL (`step`) | `intro`, `credentials` ou `code`. |
| `credentialsConfigured` | consulta ao servidor | Booleano derivado; não é segredo. |
| `clientIdInput` | memória React | Não persistir; limpar ao sair. |
| `clientSecretInput` | memória React | **Nunca** persistir; limpar ao salvar/fechar/trocar de etapa. |
| `itemIdInput` | memória React | **Nunca** persistir nem colocar na URL; limpar ao sair. |
| `submitting` | memória React | Transitório; não vai para a URL. |
| `error` | memória React | Código + mensagem; sem payload bruto. |

O `connectionId` interno da conexão recém-criada pode existir apenas em
`location.state` de navegação, para destacar o resultado; não é segredo, não vai
para URL/storage e não faz parte do progresso retomável.

**Invariantes de segurança**:

- Client Secret e Item ID não aparecem em `localStorage`, `sessionStorage`,
  cookies, URL, logs, telemetria ou screenshots.
- O Client ID configurado é exibido mascarado; o valor digitado é temporário.
- O Item ID salvo só aparece por `itemIdMasked`.
- O progresso retomável contém apenas etapa e contexto.
- A sessão expirada limpa o estado sensível.

### `ConnectionLimitState`

| Campo | Origem | Regra |
| --- | --- | --- |
| `used` | `Integration.connectionCount` | Conexões que ocupam vaga. |
| `limit` | `Integration.connectionLimit` | Limite externo do conector. |
| `checkedAt` | `Integration.connectionLimitCheckedAt` | Data de referência. |
| `reached` | derivado | `used >= limit`. |

A UI deve dizer “limite da modalidade Meu Pluggy”, nunca “limite de contas”.
Conexões indisponíveis/desativadas seguem a regra vigente de ocupação de vaga.

## Estados canônicos da jornada

| Rótulo | Origem | Próximo passo | Não confundir com |
| --- | --- | --- | --- |
| Configuração incompleta | `Integration.status=INCOMPLETE` ou credenciais ausentes | Configurar credenciais | Falha do provedor |
| Credenciais inválidas | `CREDENTIAL_FAILURE`, `PROVIDER_AUTH_FAILED` | Revisar credenciais; anteriores preservadas | Item inválido |
| Código inválido | `VALIDATION_FAILED` em `itemId` | Corrigir o código | Conta não encontrada |
| Limite do conector atingido | `CONNECTION_LIMIT_REACHED` | Administrar/remover conexão | Limite de contas/cartões |
| Ação necessária | `ACTION_REQUIRED`, `AUTHORIZATION_EXPIRED`, `ITEM_UNAVAILABLE`, qualidade `ACTION_REQUIRED` | Reautorizar/atualizar código | Erro temporário |
| Importação inicial em andamento | Job ativo ou qualidade `IMPORT_PENDING` | Navegar; acompanhar | Falha de importação |
| Importação parcial | Qualidade `PARTIAL` | Ver produtos/cobertura | Ausência de dados |
| Conexão pronta | `ACTIVE`/`SYNCED` sem ação, qualidade `UPDATED`/`POSSIBLY_OUTDATED` | Usar dados; frescor separado | Garantia de atualização bancária |
| Erro temporário | `TEMPORARY_ERROR`, rate limit/timeout | Aguardar retry | Credencial inválida |
| Dados não informados | Qualidade `UNKNOWN` | Consultar detalhes | Zero/ausência |
| Sem dados encontrados | Qualidade `NO_DATA` | Verificar cobertura | Instituição sem produtos |

## Transições

### Jornada

```text
intro -> credentials (se ausente) -> code -> submitting -> página central com resultado
intro -> code (se credenciais já configuradas) -> submitting -> página central com resultado
```

- `credentials` só avança após validação bem-sucedida.
- `code` só avança após o servidor validar o Item; erro mantém a etapa.
- `submitting` não é persistido; recarregar leva ao passo seguro (`code` ou
  `credentials`) e um novo envio idempotente trata duplicidade.
- Após `201`, a página central mostra o resultado; a importação continua em
  segundo plano.

### Conexão

```text
ACTIVE (job enfileirado) -> SYNCING -> SYNCED
                                 -> ACTION_REQUIRED / AUTHORIZATION_EXPIRED / ITEM_UNAVAILABLE
                                 -> erro temporário (retry) -> SYNCING/SYNCED
ITEM_UNAVAILABLE (desativada) -> ACTIVE (nova autorização válida) -> SYNCING -> SYNCED
```

- `ITEM_UNAVAILABLE` por desativação preserva histórico; a reautorização com
  código válido pode reativar a mesma conexão.
- A exclusão remove a conexão e os dados importados; notas/categorizações ficam
  apenas como metadados históricos.
- O worker e a fila existentes são a única máquina de estados de importação.

### Wizard e página central

- A página central consulta `GET /connections`, `GET /integrations/pluggy` e
  `GET /sync/status` como hoje.
- O resultado consulta `GET /connections/{id}/quality` para contagens/cobertura.
- `POST /connections?enqueueInitialImport=true` é usado pelo wizard.
- `POST /connections/{id}/sync` continua sendo “verificar dados disponíveis”,
  sem promessa de refresh.
- `DELETE /connections/{id}?deleteHistory=...` mantém a distinção
  desativar/excluir.

## Validação e invariantes

- O servidor valida credenciais, Item, duplicidade e limite; o frontend não
  replica a validação do provedor.
- O frontend valida apenas campo obrigatório, comprimento e formato de entrada
  local; mensagens do provedor/campo vêm da API.
- O limite é verificado no início e no servidor; corrida é tratada pelo erro.
- Nenhuma conexão é criada com Item inválido; Item válido com ação necessária
  pode existir apenas em estado de ação, nunca como pronta.
- `accountCount` agregado não é contagem de contas; contagens separadas vêm do
  detalhe de qualidade.
- `providerLastUpdatedAt` nunca é rotulado como atualização bancária.
- Resposta vazia/parcial não apaga dados; zero não é inferido.
- Client Secret e Item ID não são persistidos no cliente.
- Metadados de exclusão são escopados por `user_id`, cifrados e expurgados com a
  conta; não aparecem nas APIs de conexão.
- Toda consulta/ação é escopada pelo usuário; 404 para outro titular.

## Impacto de persistência

| Item | Impacto |
| --- | --- |
| Novas tabelas | `connection_deletion_metadata` (metadados históricos de exclusão). |
| Novas colunas | Nenhuma nas tabelas existentes. |
| Migration | `V021__connection_deletion_metadata.sql` aditiva; `MigrationIT` em banco vazio e migrado até `V020`. |
| Dados históricos | Notas/categorizações ficam na nova tabela, cifradas, exportadas na privacidade e expurgadas com a conta. |
| Compatibilidade | `POST /connections` mantém o padrão síncrono; o novo comportamento é opt-in; a migration é aditiva. |
