# Research — F01: semântica de atualização e qualidade dos dados bancários

**Feature**: `specs/003-bank-data-freshness`
**Data**: 2026-11-22
**Baseline**: `specs/002-baseline-inventory/baseline/` (snapshot 2026-11-22, commit `a6eef76310483596b8be504a909191811ec31b50`)
**Branch conferida**: `feature/roadmap-f01-bank-freshness`

Este documento resolve as decisões técnicas da F01. A baseline continua sendo a
referência de comportamento; a documentação pública do Pluggy foi usada apenas
para confirmar o significado dos campos do Item e da lista de recursos. Nenhum
payload real foi copiado para o repositório.

## Decisão 1 — `lastUpdatedAt` é sincronização do provedor, não atualização bancária

**Decisão**: expor o campo como **“Sincronização no provedor”** e nunca como
“última atualização bancária” ou “origem atualizada”. A dimensão “origem
bancária atualizada” permanece separada e só pode ser afirmada com evidência
específica; na ausência dela, aparece como desconhecida.

**Racional**:

- A referência pública do Pluggy descreve `lastUpdatedAt` como “Date of last
  syncronization” do Item.
- A documentação do Item explica que o Pluggy executa auto-sync e mescla os
  dados coletados; o Item proxy do Meu Pluggy reflete as atualizações do Item
  original, não executa auto-sync próprio e não aceita atualização manual.
- Portanto, o campo prova que o provedor sincronizou o Item, mas não prova que a
  instituição bancária alterou seus dados naquele instante.
- A baseline já registrava `INV-03` como pendente e proibia usar o campo como
  “última atualização bancária” sem confirmação.

**Alternativas consideradas**:

- Esconder o campo até homologação real: perde um sinal útil e não é necessário,
  desde que rotulado como sincronização do provedor.
- Chamar o campo de atualização bancária: viola a confiança e a baseline.
- Usar `resourcesCollectedAt` como frescor: também não prova atualização da
  origem e é apenas a coleta da lista de recursos.

## Decisão 2 — `resourcesCollectedAt` e a lista de recursos

**Decisão**: usar `GET /items/{id}/resources` como evidência de cobertura do
consentimento, com as seguintes regras:

- `ACCOUNT` → produto **Contas**.
- `CREDIT_CARD_ACCOUNT` → produto **Cartões**.
- Tipos de investimento (`BANK_FIXED_INCOME`, `CREDIT_FIXED_INCOME`,
  `VARIABLE_INCOME`, `TREASURE_TITLE`, `FUND`) → cobertura de **Investimentos**,
  reutilizando `provider_investment_sync`.
- `TRANSACTIONS` não é um tipo de recurso da lista. Transações serão apresentadas
  como produto dependente de contas/cartões, com o resultado da importação local;
  a origem não será inferida.
- Lista vazia + página completa + `resourcesCollectedAt` preenchido → a
  instituição não compartilhou aquele produto naquele consentimento
  (`NOT_SHARED`).
- Lista vazia + `resourcesCollectedAt` nulo, página incompleta, endpoint não
  suportado (conector direto) ou falha de leitura → `UNKNOWN`/`ERROR`, nunca
  `NOT_SHARED`.
- `products` do Item não é prova de cobertura; é apenas a lista de produtos
  habilitados no conector/aplicação.
- A lista é um snapshot da última execução que chegou à instituição; pode estar
  mais antiga que o Item.

**Racional**: a documentação pública do Pluggy descreve exatamente essa
semântica e a implementação atual de investimentos já a usa
(`InvestmentImportService.resolveScope`). A baseline `INV-FIN-022` também exige
que ausência em leitura completa marque indisponível sem apagar histórico.
**Correção em relação à primeira versão da spec**: “resposta vazia” não é sempre
desconhecida; a lista de recursos vazia é conclusiva quando a página é completa e
`resourcesCollectedAt` está preenchido. A spec foi ajustada para refletir isso.

**Alternativas consideradas**:

- Guardar o payload bruto de recursos: viola G6 e a constituição; não é
  necessário.
- Deduzir cobertura de `products`: não prova o que a instituição compartilhou.
- Deduzir cobertura de listas de produtos vazias: confunde ausência de coleta
  com ausência de consentimento.
- Criar um recurso de transações: não existe no contrato do provedor.

## Decisão 3 — Persistência: fatos de qualidade no agregado + uma tabela normalizada

**Decisão**:

1. Adicionar ao `pluggy_connection` os fatos de qualidade por conexão:
   `provider_last_updated_at`, `metadata_checked_at`,
   `provider_resources_collected_at`, `resources_checked_at`,
   `resources_check_error_code`, `has_resources_pending_authorization`,
   `last_import_attempt_at`, `last_import_attempt_status`,
   `last_import_error_code`, `last_import_completed_at`,
   `last_import_completed_status`.
2. Criar a tabela `connection_product_status` para **Contas**, **Cartões** e
   **Transações**, com origem, contagens, situação da importação e datas de
   observação.
3. Manter `provider_investment_sync` como fonte da cobertura de investimentos;
   não duplicar seus dados na nova tabela.
4. Não persistir `resourceId`, payload bruto, mensagens do provedor ou qualquer
   segredo. Apenas tipos, estados, contagens e códigos estáveis.

**Racional**: os dados atuais só são insuficientes para contas/cartões e para a
situação local de transações. Investimentos já têm tabela própria com contagens,
escopo, `resourcesCollectedAt`, `lastSyncedAt` e `errorCode`. A separação evita
duplicação e preserva o comportamento existente. Timestamps independentes são
necessários porque `lastSyncAt` já é usado para a janela inicial de 12 meses e a
janela diária de 7 dias; repurposá-lo quebraria essa lógica.

**Alternativas consideradas**:

- Uma tabela genérica de cobertura incluindo investimentos: duplicaria
  `provider_investment_sync` e criaria duas verdades.
- Um JSON de cobertura: difícil de consultar, testar e evoluir; maior risco de
  payload bruto.
- Recalcular cobertura a cada leitura: exigiria chamada externa no GET, latência
  e rate limit; a leitura deve ser local.
- Reutilizar `lastSyncAt` como “importação concluída”: quebra a janela de sync e
  mistura significados.

## Decisão 4 — Qualidade derivada por política própria; não alterar `ConnectionStatus`

**Decisão**: criar um estado de qualidade separado
(`ConnectionQualityState`) e uma política determinística
(`ConnectionQualityPolicy`). `ConnectionStatus` continua representando saúde da
conexão. A política recebe fatos persistidos, cobertura, job ativo e relógio;
não chama o provedor.

**Racional**: a spec e a constituição exigem que saúde da conexão e
qualidade/cobertura sejam dimensões distintas. Um enum separado permite testar
precedência, estados desconhecidos e combinações sem alterar o modelo de estados
de conexão já coberto por testes.

**Alternativas consideradas**:

- Adicionar estados de qualidade ao `ConnectionStatus`: quebra semântica e
  obriga migração de dados/estados existentes.
- Calcular no frontend: duplicaria a política e violaria a autoridade do backend
  (princípio XI).

## Decisão 5 — Superfície de API

**Decisão**:

- Estender `Connection` com um resumo opcional `quality`
  (`ConnectionQualitySummary`), mantendo `lastSyncAt` e os campos atuais por
  compatibilidade.
- Adicionar `GET /api/v1/connections/{id}/quality` para o detalhe por produto
  (`ConnectionQualityDetail`), carregado sob demanda na UI.
- Adicionar `overallQuality` opcional em `SyncStatus`, calculado no backend.
- Não criar endpoint de escrita, PATCH de Item proxy ou refresh manual.

**Racional**: a lista de conexões não precisa carregar todas as linhas de
cobertura; o detalhe é progressivo. O backend continua sendo a autoridade do
estado. Os campos novos são opcionais no contrato para permitir rollout
compatível com clientes antigos e mocks.

**Alternativas consideradas**:

- Embutir toda a cobertura na lista: payload maior e repetição em
  `/connections` e `/sync/status`.
- Não expor detalhe e calcular no frontend a partir de campos brutos: duplica
  política e aumenta risco de rótulos errados.
- Novo endpoint de refresh: proibido pela spec e pela documentação Meu Pluggy.

## Decisão 6 — Chamada de recursos e preservação da importação de investimentos

**Decisão**: nesta primeira entrega, **não alterar**
`InvestmentImportService`. A nova cobertura de contas/cartões/transações lê
`/items/{id}/resources` em serviço próprio e persiste apenas os produtos que não
têm cobertura existente. A importação de investimentos continua chamando a lista
de recursos como hoje e gravando `provider_investment_sync`.

**Racional**: preserva o comportamento já testado de investimentos, inclusive
tolerância a falha de recursos e lista vazia. Custo: uma chamada adicional de
`/resources` por sincronização. No contexto familiar (limite padrão de 5
conexões, sync diário), o custo é aceitável e o `PluggyRateLimiter` existente é
reutilizado. Uma otimização futura pode compartilhar o snapshot entre os dois
serviços se a taxa real do provedor exigir.

**Alternativas consideradas**:

- Compartilhar o snapshot alterando `InvestmentImportService`: mais eficiente,
  porém aumenta o risco de regressão em um fluxo já coberto por
  `InvestmentImportIT`.
- Fazer a cobertura no endpoint de leitura: chamada externa por GET, inaceitável.
- Ignorar cobertura de contas/cartões: não atende ao objetivo da F01.

## Decisão 7 — Migração e compatibilidade

**Decisão**: criar a próxima migration aditiva após V019 (V020), sem editar
migrations antigas e sem backfill. Conexões existentes ficam com qualidade
`UNKNOWN`/`NÃO VERIFICADO` até a próxima sincronização; `lastSyncAt` permanece
como está. Campos novos são opcionais no OpenAPI.

**Racional**: não há como reconstruir com segurança os timestamps do provedor
que nunca foram persistidos. Preencher `providerLastUpdatedAt` com `lastSyncAt`
ou `clock.now()` violaria a spec. O rollout é compatível e conservador.

**Alternativas consideradas**:

- Backfill com `lastSyncAt`: mistura semânticas e cria falsa precisão.
- Backfill com `created_at`/`updated_at`: inventa timestamp de origem.
- Migration destrutiva ou renomeação de `lastSyncAt`: desnecessária e arriscada.

## Decisão 8 — UI e linguagem

**Decisão**:

- Exibir saúde da conexão e qualidade dos dados como badges/dimensões separados.
- Substituir “Última leitura” por rótulos precisos:
  “Sincronização no provedor”, “Consulta do Delta” e “Importação local
  concluída”.
- Substituir “Sincronizar agora” por “Verificar dados disponíveis” e explicar
  que a ação não atualiza a instituição de origem.
- Não usar “Atualizado” para uma sincronização local; usar
  “Provedor sincronizou recentemente” quando o timestamp do provedor estiver
  dentro da cadência, e “Frescor da origem desconhecido” quando não houver
  evidência.
- Detalhe de cobertura em drawer, com divulgação progressiva e uma única CTA
  primária por contexto.
- `nextAutoSyncAt` nulo aparece como “não se aplica”, nunca como erro.
- Transações aparecem como produto dependente de contas/cartões, com o resultado
  da importação local; não são apresentadas como recurso compartilhado.

**Racional**: atende à spec, à constituição (UX, acessibilidade, baixa carga
cognitiva) e evita prometer refresh bancário.

## Decisão 9 — Testes e falhas preexistentes

**Decisão**:

- Adicionar testes unitários de política/normalização, integração de qualidade,
  contrato, migração, UI, a11y e E2E.
- Executar a suíte completa; comparar `InvoiceIT` com `KF-001`–`KF-003`.
- Não corrigir as falhas preexistentes nesta feature; se a execução atual
  reproduzir exatamente os três casos, registrar como dívida conhecida de
  F01/F05. Qualquer falha nova bloqueia a feature.

**Racional**: a baseline já documenta as falhas e a restrição de não tratá-las
como regressão da F01. O gate completo deve ser registrado, não escondido.

## Investigações locais restantes e impacto real

| ID | Investigação | Impacto se não concluída | Tratamento na F01 |
| --- | --- | --- | --- |
| `INV-02`/`INV-03` | Capturar payload real de `GET /items/{id}` e `/items/{id}/resources` para o Item proxy Meu Pluggy | Se `lastUpdatedAt`, `resourcesCollectedAt` ou os tipos de recurso não chegarem como esperado, a dimensão correspondente fica `UNKNOWN` e a cobertura de não-Open-Finance fica desconhecida. Não bloqueia a entrega conservadora. | Testes com `PluggyStub`; validação manual no runbook; rótulos “não informado/desconhecido”. |
| — | Confirmar se `statusDetail.transactions`/warnings e os estados `UPDATING`/`PARTIAL_SUCCESS` são úteis para explicar transações/produtos parciais | Sem isso, transações mostram apenas o resultado local (importado/parcial/vazio) e um Item ainda em atualização pode ser classificado como possivelmente desatualizado, sem o motivo específico do provedor. | Fora do primeiro incremento; registrar como melhoria e não afirmar estado do provedor que não foi observado. |
| — | Confirmar a taxonomia real de recursos por instituição (ACCOUNT, CREDIT_CARD_ACCOUNT, tipos de investimento, loans) | Tipos desconhecidos não entram na cobertura; não são tratados como ausentes. | Normalizador ignora tipos fora do escopo e mantém `UNKNOWN`/não aplicável. |
| — | Confirmar custo/limite da chamada adicional de `/resources` | Pode consumir rate limit em cenários com muitas conexões. | Limite familiar e sync diário; monitorar; otimização futura compartilhando snapshot. |
| — | Confirmar retenção/Export do novo dado operacional | Exportação/privacidade incompletas se a nova tabela não for incluída. | Incluir `connection_product_status` no `ExportDatasetCatalog`, `AccountDeletionService` e testes de privacidade. |
| `KF-001`–`KF-003` | Comparar execução atual de `InvoiceIT` | Falha preexistente pode ser confundida com regressão. | Baseline atual reproduz 3/3; comparar novamente e registrar. |

## Fontes consultadas

- Baseline F00: `specs/002-baseline-inventory/baseline/` (commit
  `a6eef76310483596b8be504a909191811ec31b50`, 2026-11-22).
- Pluggy — Item:
  <https://v2.docs.pluggy.ai/en/docs/connections/item.md> (consultado em
  2026-11-22): auto-sync, Item proxy Meu Pluggy, `lastUpdatedAt`,
  `nextAutoSyncAt`, atualização manual proibida no proxy.
- Pluggy — Item resources:
  <https://v2.docs.pluggy.ai/en/docs/connections/resources.md> (consultado em
  2026-11-22): tipos, status, `resourcesCollectedAt`, lista vazia,
  `hasResourcesPendingAuthorization`.
- Pluggy — Retrieve Item:
  <https://v2.docs.pluggy.ai/en/reference/items/items-retrieve> (consultado em
  2026-11-22): `lastUpdatedAt` descrito como “Date of last syncronization”.
- Pluggy — Warnings & Status Codes:
  <https://v2.docs.pluggy.ai/en/docs/connections/warnings-status-codes.md>
  (consultado em 2026-11-22): `statusDetail`, warnings e estados parciais.
- Código da branch: `PluggyModels`, `PluggyDataClient`, `PluggyConnection`,
  `PluggySyncService`, `ConnectionService`, `ItemReconciliationService`,
  `InvestmentImportService`, `SyncStateService`, `SyncQueryService`,
  `ConnectionView`, `ConnectionsList`, `SyncStatusPanel`.

As fontes externas são documentação pública; não substituem a validação do
payload real do Item proxy Meu Pluggy. Nenhum payload real foi copiado.

## Decisões descartadas

- Usar `clock.now()` quando o provedor não envia timestamp: proibido pela spec.
- Criar coluna de “última atualização bancária” sem evidência: proibido.
- Guardar payload de `statusDetail`/resources: proibido por G6/constituição.
- Reaproveitar `ConnectionStatus` para qualidade: quebra separação de dimensões.
- Implementar refresh manual de Item proxy: proibido pela documentação Meu Pluggy.
- Contabilizar cotas Open Finance localmente: sem contrato oficial.
- Remover dados em resposta vazia/parcial: viola `INV-FIN-019`/`INV-FIN-022` e
  `SyncRecoveryIT`.

## Confirmação da branch e execução (2026-11-23)

- Branch: `feature/roadmap-f01-bank-freshness`, commit `e681036`.
- Última migration existente: `V019`; a F01 criou `V020` aditiva.
- OpenAPI antes da F01: 64 paths/87 operações; a F01 adicionou
  `GET /connections/{id}/quality`.
- `PluggyModels.PluggyItem` já expõe `lastUpdatedAt`, `resourcesCollectedAt`,
  `products`, `hasResourcesPendingAuthorization` e `nextAutoSyncAt`.
- `SyncStateService` já classifica consentimento, autorização, credencial, Item
  e erros temporários; a política de qualidade reutiliza esses códigos.
- `PluggyDataClient` expõe apenas `getItem` e `listItemResources` para leitura de
  Item; não há operação de refresh/update de Item proxy.

## Validação real pendente

Não houve acesso ao Item proxy real nesta execução. A semântica de
`lastUpdatedAt` permanece não comprovada; a feature usa “sincronização no
provedor” e o fallback `UNKNOWN` (`PROVIDER_TIMESTAMP_MISSING`). A validação
manual deve ser registrada em `docs/runbooks/pluggy-acceptance.md` quando houver
payload sanitizado. Nenhum payload real, itemId integral ou credencial foi
armazenado.

## Chamada adicional de `/resources`

A coleta de cobertura adiciona uma leitura de `/items/{id}/resources` por sync.
Não há contagem local de cotas Open Finance. O rate limiter existente
(`PluggyRateLimiter`), o tratamento de 429/`Retry-After` e o backoff de
`SyncJobService` continuam sendo a única política; falha transitória de
cobertura preserva a cobertura anterior e não derruba a importação financeira.