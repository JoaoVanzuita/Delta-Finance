# Contrato — API de conexões e importação inicial (F02)

**Feature**: `specs/004-connected-institutions-journey`
**Contrato principal**: `specs/001-finance/contracts/openapi.yaml`
**Data**: 2026-11-23
**Status**: proposta para implementação

Este documento descreve o delta de contrato da F02. A fonte normativa final é o
OpenAPI principal; `client/src/lib/api/schema.d.ts` deve ser regenerado.

## Princípios

- Reutilizar as operações existentes de integração, conexão, qualidade e sync.
- Não criar endpoint de descoberta/listagem/criação de Items: o fluxo pessoal
  Meu Pluggy continua baseado no Item ID fornecido pelo usuário.
- Não expor Client Secret, API Key, token, Item ID integral, payload bruto do
  provedor ou valor financeiro.
- Manter compatibilidade: `POST /connections` sem o novo parâmetro continua
  síncrono como hoje.
- A importação inicial assíncrona é uma capacidade real da fila existente; não
  é um novo pipeline.
- A UI não deve exibir nomes de endpoints, headers ou códigos técnicos como
  mensagem principal.

## Operações reutilizadas

| Operação | Uso na F02 | Mudança |
| --- | --- | --- |
| `GET /integrations/pluggy` | Estado da configuração, Client ID mascarado, limite e data de referência. | Nenhuma. |
| `PUT /integrations/pluggy` | Salvar credenciais validadas; preservar anteriores em falha. | Nenhuma. |
| `POST /integrations/pluggy/validate` | Validar credenciais antes de salvar. | Nenhuma. |
| `GET /connections` | Lista central e cartões de instituição. | Nenhuma. |
| `POST /connections` | Criar conexão; novo modo opcional de importação inicial assíncrona. | Parâmetro opcional. |
| `PATCH /connections/{id}` | Atualizar Item ID após reautorização, preservando o vínculo local. | Nenhuma. |
| `PUT/DELETE /connections/{id}/display-name` | Nome local e restauração. | Nenhuma. |
| `DELETE /connections/{id}` | Desativar preservando histórico ou excluir dados. | Nenhuma. |
| `POST /connections/{id}/sync` | Verificar dados disponíveis; não força refresh da origem. | Nenhuma. |
| `GET /connections/{id}/quality` | Contagens separadas por produto, cobertura, frescor e importação. | Nenhuma. |
| `GET /sync/status` e `GET /sync/runs` | Estado geral, fila e histórico. | Nenhuma. |

## Delta: `POST /api/v1/connections`

### Requisição

```http
POST /api/v1/connections?enqueueInitialImport=true
Content-Type: application/json

{ "itemId": "<código da conexão fornecido pelo Meu Pluggy>" }
```

| Item | Regra |
| --- | --- |
| `itemId` | Obrigatório; é o Item ID da autorização no Meu Pluggy, não o ID de conta. |
| `enqueueInitialImport` | Query param booleano opcional, padrão `false`. Quando `true`, a importação inicial é enfileirada e a resposta não espera a importação. |
| Idempotência | O servidor continua validando duplicidade e limite; envio repetido não cria conexão duplicada. |
| Segurança | O Item ID integral não retorna em nenhuma resposta; a conexão expõe `itemIdMasked`. |

### Comportamento com `false` (padrão, compatível)

1. valida credenciais e Item;
2. verifica duplicidade e limite;
3. persiste a conexão;
4. importa contas, investimentos e transações de forma síncrona;
5. responde `201` com a conexão e o resultado da importação.

Esse é o comportamento atual e permanece para consumidores existentes e testes.

### Comportamento com `true` (novo, usado pelo wizard)

1. valida credenciais e Item no provedor;
2. verifica duplicidade e limite;
3. persiste a conexão com Item cifrado, nome da instituição e metadados de
   consentimento;
4. registra `observeItem` e marca a integração como ativa, sem coletar a lista
   de recursos/cobertura no request;
5. enfileira `SYNC_CONNECTION` pelo mecanismo existente;
6. responde `201` com a conexão, sem importar contas, cartões, investimentos ou
   transações na requisição.

**Resposta esperada (exemplo)**:

```json
{
  "id": "00000000-0000-0000-0000-000000000000",
  "itemIdMasked": "item…0001",
  "institutionName": "Instituição de teste",
  "displayName": "Instituição de teste",
  "nameCustomized": false,
  "status": "ACTIVE",
  "lastSyncAt": null,
  "accountCount": 0,
  "quality": {
    "state": "IMPORT_PENDING",
    "reasonCode": "IMPORT_PENDING",
    "action": "WAIT_IMPORT",
    "actionRequired": false,
    "lastImportAttemptAt": null,
    "lastImportCompletedAt": null,
    "coverageState": "UNKNOWN"
  }
}
```

Observações:

- `status=ACTIVE` significa conexão criada e utilizável; não significa que a
  importação terminou.
- O worker pode iniciar antes da resposta; o estado pode ser `IMPORT_PENDING`,
  `SYNCING` ou já `SYNCED`. A UI deve aceitar os três e nunca tratar
  `accountCount=0` como ausência definitiva.
- `accountCount=0` com `IMPORT_PENDING` não é ausência de dados; a UI deve
  mostrar “importação inicial em andamento”.
- O worker grava `SYNCED` e os carimbos de importação ao concluir; a UI consulta
  a lista/qualidade para atualizar.
- O cadastro assíncrono não cria `SyncRun` de importação; o worker cria a
  execução. O cadastro preserva `observeItem`/metadados de frescor, mas não
  coleta recursos/cobertura no request; o worker executa essa coleta.
- Se o Item for válido mas exigir ação, a conexão pode ser retornada em
  `ACTION_REQUIRED`/`AUTHORIZATION_EXPIRED`/`ITEM_UNAVAILABLE`, sem job de
  importação.
- A cobertura inicial é coletada pelo worker; até lá, `coverageState` pode ser
  `UNKNOWN`. Falha de recursos não impede a importação financeira nem apaga
  dados.

### Erros

| HTTP | Código | Quando | UI |
| --- | --- | --- | --- |
| `401` | `UNAUTHENTICATED` | Sessão ausente/expirada | Login; nenhum segredo restaurado. |
| `409` | `INTEGRATION_INCOMPLETE` / `INTEGRATION_REQUIRED` | Credenciais não configuradas | Abrir etapa de credenciais. |
| `409` | `ITEM_ALREADY_CONNECTED` | Item já vinculado ao usuário | “Instituição já conectada”; link para a lista central. |
| `409` | `CONNECTION_LIMIT_REACHED` | Limite do conector atingido | Aviso do limite + administrar/remover. |
| `422` | `VALIDATION_FAILED` (campo `itemId`) | Item inválido, malformado, inexistente, de outra aplicação ou ID de conta | Erro no campo; nenhuma conexão. |
| `502` | `PROVIDER_AUTH_FAILED` | Credenciais recusadas pelo provedor | Revisar credenciais; anteriores preservadas. |
| `502` | `PROVIDER_UNAVAILABLE` / `PROVIDER_RATE_LIMITED` | Provedor indisponível/limitou | Erro temporário; tentar novamente. |
| `500` | `INTERNAL_ERROR` | Falha inesperada | Mensagem genérica; detalhe secundário. |

Nenhum erro inclui Item ID integral, Client Secret, API Key ou payload bancário.
O campo `itemId` em `errors` é a chave do campo, não o valor.

## Fluxo assíncrono (visão de contrato)

```text
Wizard
  -> POST /connections?enqueueInitialImport=true
  -> 201 { connection ACTIVE, quality IMPORT_PENDING/SYNCING/SYNCED }
  -> navega para /settings/integration?connected=1
  -> GET /connections + GET /connections/{id}/quality
  -> worker processa SYNC_CONNECTION
  -> connection SYNCED / quality UPDATED/PARTIAL/NO_DATA/...
  -> UI atualiza (query keys existentes)
```

Não há endpoint de progresso dedicado: `GET /connections`,
`GET /connections/{id}/quality` e `GET /sync/status` já expõem o necessário.

## OpenAPI

Alterações mínimas em `specs/001-finance/contracts/openapi.yaml`:

1. adicionar o parâmetro de query `enqueueInitialImport` (boolean, default
   `false`, opcional) em `POST /connections`;
2. atualizar a descrição da operação e da resposta `201` para explicar que, com
   `true`, a importação inicial é enfileirada e os dados podem não estar
   disponíveis imediatamente;
3. manter `ConnectionCreateRequest` e `Connection` inalterados;
4. não adicionar path, schema ou enum novo;
5. regenerar `client/src/lib/api/schema.d.ts` e passar `npm run openapi:check`;
6. atualizar o mapeamento de operações em
   `specs/002-baseline-inventory/baseline/evidence/inventory/openapi.md` apenas
   se o inventário for atualizado como novo snapshot; a baseline histórica não é
   reescrita.

## Compatibilidade e rollback

- Sem o parâmetro, o comportamento é idêntico ao atual.
- O frontend antigo pode continuar chamando `POST /connections` sem mudanças.
- O wizard novo usa `true`; remover o parâmetro na chamada é o rollback
  funcional, sem migration.
- `PATCH`, `DELETE`, `display-name`, `sync` e `quality` não mudam.
- A resposta de erro e o `ProblemDetail` continuam no formato atual.

## Evidência de contrato

- `IntegrationApiTest` (integração/configuração).
- `PluggyIntegrationSetupIT` (Item inválido, isolamento, importação).
- Novo `ConnectionInitialImportIT` (modo assíncrono + worker).
- `ConnectionQualityIT` (qualidade/cobertura reutilizadas).
- `ContractSurfaceIT` e `openapi:check`.
