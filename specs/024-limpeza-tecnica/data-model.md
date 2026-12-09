# Modelo — Limpeza técnica

**F18 · 024-limpeza-tecnica · 08/12/2026** · [Especificação](spec.md) · [Plano](plan.md) · [Contrato](contracts/api.md)

Esta entrega remove modelo e acrescenta um único campo diagnóstico. Nenhuma coluna, tabela ou dado existente é apagado nesta fase: o que perde uso é código e tela.

## Persistência

| Item | Situação | Regra |
| --- | --- | --- |
| `sync_run.quota_estimate` | Nova coluna, `integer not null default 0` | Consumo estimado de cotas do provedor na execução, preenchido a partir dos contadores já existentes. Não sensível, não cifrada, não exportada como dado pessoal. Migração `V040__sync_run_quota_estimate.sql`. |
| `pluggy_integration`, `pluggy_connection`, `sync_job`, `sync_run` | Mantidas, sem alteração de conteúdo | A fusão de módulos troca pacote Java, não tabela. Nenhuma migração de dados. |
| `pluggy_connection.institution_name_enc` | Mantida | Continua cifrada com AAD por registro. A verificação de instituição duplicada decifra em memória, não cria índice nem coluna derivada. |
| `pluggy_connection.status` | Mantida | `ITEM_UNAVAILABLE` deixa de contar para a regra de um banco por titular; o estado não muda. |
| Migrações de reparo (`V041+`) | Novas, condicionais | Só existem para rotina sem evidência de execução. Java Flyway, idempotentes por predicado, sem tabela de controle de execução. |
| Colunas e tabelas que perderam uso na F21 | Intocadas | Remoção física pertence a uma fase posterior, com migração própria. |

## Regras de consistência

- `quota_estimate >= 0`. Valor zero significa execução sem leitura de produto, não ausência de informação.
- Uma conexão só entra na verificação de instituição duplicada quando `status != ITEM_UNAVAILABLE` e é do titular da sessão.
- Comparação de instituição usa nome normalizado (aparência, caixa, espaços). Nome ausente desabilita a verificação para aquele item; nunca bloqueia.
- O fluxo de reconexão que troca o identificador do item da mesma instituição não passa pela recusa: a troca atualiza o registro existente, preservando contas, transações e histórico.
- Nenhuma migração de reparo pode alterar valor, sinal, moeda, data de competência ou classificação que o reparo original não alterava.

## Módulos de negócio

| Antes | Depois | Efeito |
| --- | --- | --- |
| `integrations` (`api`, `application`, `domain`, `infrastructure`, `web`) | `banking/credentials` + `banking/infrastructure` | Credenciais, cache de API Key, cliente Pluggy, limitador e tratamento de exceções. |
| `connections` (`api`, `application`, `config`, `domain`) | `banking/connections`, `banking/sync`, `banking/quality` | Conexões e itens, sincronização programada e sob demanda, qualidade e cobertura. |
| `maintenance` | — | Não existe mais. Nove rotinas e nove serviços de reparo removidos. |
| Contagem de módulos em `ModuleBoundaryTest` | 15 (antes 16) | `banking` substitui `integrations` e `connections` nas listas de módulos de negócio e financeiros. |

Adaptadores e eventos dissolvidos na fusão:

| Elemento | Declarado em | Consumidor | Substituição |
| --- | --- | --- | --- |
| `ConnectionCounterAdapter` | `integrations/application` | `IntegrationService` | Removido com a porta `ConnectionCounter`: chama o serviço de conexões diretamente, pois os dois lados passam a ser o mesmo módulo. |
| `ConnectionStatusAdapter` | `accounts/application` | `AccountQueryService` | Classe adaptadora removida; `ConnectionQueryService` de `banking` implementa a porta diretamente. |
| `ConnectionNameAdapter` | `accounts/application` | `AccountQueryService` | Classe adaptadora removida; o serviço de nomes de `banking` implementa a porta diretamente. |
| `ConnectionReservedBalanceTreatmentAdapter` | `accounts/application` | `AccountQueryService` | Classe adaptadora removida; a leitura do tratamento passa a ser método do serviço de conexões. O endpoint de escrita já foi depreciado e sai nesta entrega. |
| `AccountBalanceQualityAdapter` | `accounts/application` | `AccountQueryService` | Classe adaptadora removida; o serviço de qualidade de `banking` implementa a porta diretamente. |
| `CardBillImportQualityAdapter` | `accounts/application` | `AccountImportService`, `AccountQueryService` | Classe adaptadora removida; o serviço de qualidade de fatura implementa a porta diretamente. |
| `IntegrationDisconnectedEvent` | `integrations/application` | `connections` | Evento removido: o encerramento da integração chama o serviço de conexões diretamente dentro de `banking`. |
| `IntegrationCredentialsUpdatedEvent` | `integrations/application` | `connections` | Evento removido: a atualização de credenciais chama o serviço de conexões diretamente dentro de `banking`. |

As portas declaradas em `accounts/application` permanecem onde estão: `banking` depende de `accounts` para importar contas, e a dependência inversa direta criaria ciclo entre módulos, vedado pelo princípio V. O que desaparece é a classe adaptadora intermediária, não a inversão de dependência.

## Erros públicos

| Código | HTTP | Situação | Mensagem |
| --- | --- | --- | --- |
| `CONNECTION_DUPLICATE_INSTITUTION` | 422 | `POST /connections` ou `PATCH /connections/{id}` com instituição já ativa no titular | Nomeia o banco e explica as cotas do Open Finance, indicando a reconexão do item existente como caminho correto. |
| `ITEM_ALREADY_CONNECTED` | 409 | Mantido | Mesmo itemId já conectado tem precedência sobre a regra de instituição. |
| `CONNECTION_LIMIT_REACHED` | 409 | Mantido | Limite de conexões verificado antes da regra de instituição. |

## Superfícies removidas

| Superfície | Situação | Garantia |
| --- | --- | --- |
| `ReconciliationPage` (`/reconciliation`) | Removida | A rota continua resolvendo por redirecionamento para `/transactions?toConfirm=true`. |
| `InvoicesPage` (`/cards/:accountId/invoices`) | Removida | A rota continua resolvendo por adaptador para `/cards/:accountId?month=...`, preservando `tab`. |
| Rotas `/cards/:accountId/invoices` e `/invoices/:id` | Mantidas como redirecionamento | Comportamento atual, incluindo 404 sem redirecionamento arbitrário. |
| Navegação em grupos e menu lateral móvel | Já inexistentes | Confirmadas ausentes; a navegação permanece com seis destinos. |
| `GET /budgets/months/{month}/entries` | Removida do contrato e do código | Substituída por `GET /transactions?categoryId=&month=` mais `GET /transactions/summary`. |
| `GET /investments/contributions` | Removida do contrato e do código | Substituída por `GET /investments/returns` (`netApplied`). |
| `PUT /accounts/{id}/reserved-balance-treatment` | Removida do contrato e do código | Sem substituição: a escolha deixa de existir. |
| `POST /invoices/{id}/reconcile-provider` | Removida do contrato e do código | Sem substituição: a fatura do banco prevalece. |
| `TimeSeriesChart`, `CategoryChart` | Mantidos em "Ver análise" | Decisão registrada como pendência com data de revisão. |
