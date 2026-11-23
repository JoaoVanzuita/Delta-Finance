# ADR-0007 — Importação inicial assíncrona em `POST /connections`

**Status**: aceito
**Data**: 2026-11-23
**Contexto**: F02 (`specs/004-connected-institutions-journey`), decisão de pesquisa #1.

## Contexto

`ConnectionService.add` validava credenciais e Item, persistia a conexão e, na
mesma requisição, executava importação de contas, investimentos e transações.
Em uma instituição com muitos dados isso mantém a pessoa bloqueada até o fim da
importação, contrariando a jornada de “conectar e navegar imediatamente”. Ao
mesmo tempo, `POST /connections` é um contrato público usado por clientes e
testes existentes; mudar o comportamento padrão quebraria consumidores.

## Decisão

1. Adicionar o parâmetro **opcional** de query `enqueueInitialImport` (boolean,
   default `false`) em `POST /api/v1/connections`.
2. Com `false`, o comportamento síncrono histórico é preservado integralmente.
3. Com `true`:
   - valida credenciais, Item, duplicidade e limite como antes;
   - persiste a conexão, o Item cifrado, o nome da instituição e os metadados de
     `observeItem`/consentimento;
   - marca a integração como ativa;
   - enfileira `SYNC_CONNECTION` pelo `SyncJobService` existente;
   - responde `201` sem importar contas, cartões, investimentos ou transações e
     sem coletar recursos/cobertura na requisição.
4. O cadastro assíncrono **não** cria `SyncRun` de importação; o worker
   `PluggySyncService` cria a execução. Isso evita duas execuções para a mesma
   importação.
5. Se o enfileiramento falhar depois da persistência, a conexão é removida
   (efeito compensatório) e o erro é propagado. Não existe conexão “pronta” sem
   job.
6. A UI usa `true` no wizard e navega para a página central imediatamente. O
   estado inicial aceito é `IMPORT_PENDING`, `SYNCING` ou `SYNCED`;
   `accountCount=0` com pendência não significa ausência de dados.
7. A cobertura é coletada pelo worker; até lá `coverageState=UNKNOWN`.

## Alternativas rejeitadas

- **Mudar o padrão para assíncrono**: quebraria consumidores e testes;
  ambiguidade de contrato.
- **Novo endpoint** (`/connections/async`): duplicaria superfície e validações.
- **Fire-and-forget no frontend**: não é durável; perderia o job ao fechar a
  sessão.
- **Novo tipo de job**: duplicaria a máquina de estados de
  `FLOW-SYNC-CONNECTION`.

## Consequências

- Compatibilidade preservada por parâmetro opt-in; rollback funcional é remover
  o parâmetro da chamada, sem migration.
- O Item é lido na validação e novamente pelo worker; cache/rate limiter
  existentes são reutilizados.
- `ConnectionInitialImportIT` cobre `201`, estados, `accountCount=0`,
  job ativo, `processNext`, idempotência/retry e falha de enfileiramento.
- `GET /connections`, `GET /connections/{id}/quality` e `GET /sync/status`
  continuam sendo a fonte de progresso; não há endpoint dedicado.

## Compatibilidade e rollback

`POST /connections` sem `enqueueInitialImport` é idêntico ao anterior. O
parâmetro é aditivo no OpenAPI e `client/src/lib/api/schema.d.ts` é regenerado.
Não há migration associada a esta decisão.
