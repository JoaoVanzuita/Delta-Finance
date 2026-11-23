# ADR-0006 — Qualidade, frescor e cobertura de conexões bancárias

**Status**: aceito
**Data**: 2026-11-23
**Contexto**: F01 (`specs/003-bank-data-freshness`), baseline F00 de 2026-11-22.

## Contexto

A interface misturava timestamps locais de importação com a ideia de
“atualização do banco”. O Item proxy Meu Pluggy expõe `lastUpdatedAt`, mas a
baseline não comprovou que esse campo represente atualização da instituição.
Também não havia visão explícita de cobertura por produto: a ausência de dados
podia ser interpretada como “não existe” ou “a conexão caiu”.

## Decisão

1. `lastUpdatedAt` é apresentado como **sincronização no provedor** e nunca como
   atualização da instituição bancária. A dimensão “origem bancária atualizada”
   permanece desconhecida sem evidência específica.
2. As dimensões de tempo são independentes: sincronização do provedor
   (`provider_last_updated_at`), consulta do Delta (`metadata_checked_at` e
   `resources_checked_at`) e importação local
   (`last_import_attempt_*`/`last_import_completed_*`).
3. A cobertura vem de `/items/{id}/resources`. Lista vazia só é
   `NOT_SHARED` quando a página está completa e `resourcesCollectedAt` está
   preenchido. `products` não é prova de cobertura.
4. A qualidade é derivada por `ConnectionQualityPolicy`; não é um novo
   `ConnectionStatus`. A precedência é `ACTION_REQUIRED > TEMPORARY_ERROR >
   IMPORT_PENDING > PARTIAL > NO_DATA > UNKNOWN > POSSIBLY_OUTDATED > UPDATED`.
5. `SyncStateService`, a fila durável, o retry/backoff e as janelas de sync são
   preservados. A coleta de recursos é um passo adicional, não um novo pipeline.
6. Não existe refresh manual de Item proxy. A ação manual continua sendo
   “Verificar dados disponíveis” (`POST /connections/{id}/sync`).
7. A persistência é aditiva (`V020`): fatos na conexão e
   `connection_product_status`; investimentos continuam em
   `provider_investment_sync`. Nenhum payload bruto, `resourceId` ou valor
   financeiro é persistido nessa camada.

## Alternativas consideradas

- Usar `lastUpdatedAt` como frescor da origem: rejeitado por falta de evidência
  e por induzir o usuário a acreditar em atualização bancária.
- Criar um segundo enum de conexão para qualidade: rejeitado; qualidade é
  derivada e separada da saúde.
- Guardar investimentos na nova tabela: rejeitado; `provider_investment_sync`
  já é a fonte e duplicaria a verdade.
- Criar endpoint de refresh do Item proxy: rejeitado; o provedor não oferece
  essa operação no contrato suportado.

## Consequências

- Conexões antigas aparecem como `UNKNOWN` até a próxima leitura; não há
  backfill.
- Uma chamada adicional de `/resources` por sync consome rate limit; o rate
  limiter existente e o tratamento de 429 são reutilizados.
- A semântica real de `lastUpdatedAt` permanece uma validação manual pendente
  (`INV-02`/`INV-03` do roadmap). O fallback é `UNKNOWN`, nunca uma data
  inventada.
- O frontend apresenta rótulos e detalhe técnico; não recalcula a política.
