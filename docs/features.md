# Features — Delta Finance

> Documentação descritiva das funcionalidades implementadas. Documenta **o que já
> existe** no código-fonte; não propõe correções nem mudanças. Referência
> complementar de [`specs/001-finance/spec.md`](../specs/001-finance/spec.md) e
> [`data-model.md`](../specs/001-finance/data-model.md).
>
> Relacionamento com as telas: [`screens.md`](screens.md).

## Visão geral

Aplicação web self-hosted de finanças pessoais para um grupo familiar, com
isolamento total por usuário. Backend Spring Boot (monólito modular em
`server/src/main/java/com/deltafinance`) e frontend React SPA
(`client/src`). Cada funcionalidade abaixo é apresentada com: descrição, regras
implementadas, endpoints REST relacionados e telas correspondentes.

Módulos do backend: `auth`, `accounts` (inclui cartões), `categories`,
`connections`, `integrations`, `transactions`, `invoices`, `reconciliation`,
`reporting`, `investments`, `wealth`, `goals`, `privacy`, `security`, `shared`.

---

## 1. Identidade, autenticação e sessão

**Módulo backend:** `auth` · **Frontend:** `features/auth`

Cadastro, login, logout, identidade do usuário e alteração de senha, com sessão
HTTP por cookie e proteção contra abuso.

- **Cadastro** (`POST /api/v1/auth/register`): nome de usuário único e senha.
  Rate limit por IP em memória (`RegistrationRateLimiter`, padrão 5/hora).
- **Política de senha** (`PasswordPolicy`): 12–128 caracteres (contagem por
  code point), sem composição obrigatória; rejeita senha que contenha/iguale o
  nome de usuário normalizado e senhas presentes em lista local versionada
  (`security/common-passwords-v1.txt`, mínimo 10.000 entradas). Hash Argon2id
  (m=19 MiB, t=2, p=1, salt 16 B, hash 32 B) via `PasswordConfig`.
- **Login** (`POST /api/v1/auth/login`): mensagens genéricas (não distingue
  usuário inexistente de senha incorreta); dummy hash para usuário desconhecido
  (anti-enumeração por timing); prevenção de fixação de sessão (`changeSessionId`).
- **Proteção de força bruta** (`LoginAttemptService`): 5 falhas por 15 minutos
  por combinação usuário+IP, bloqueio de 15 minutos; contador zera em sucesso;
  username/IP armazenados apenas como HMAC.
- **Logout** (`POST /api/v1/auth/logout`): invalida a sessão e limpa o cookie CSRF.
- **Sessão** (`GET /api/v1/auth/me`): retorna o usuário autenticado; sessão por
  cookie HttpOnly `__Host-delta_session` na release TLS ou `delta_session` no
  modo de compatibilidade `lan-http`, 30 min de inatividade + 12 h absolutas.
- **Alteração de senha** (`PUT /api/v1/auth/password`): exige senha atual,
  aplica a política e encerra as demais sessões do usuário.
- **Recuperação assistida de senha** (`AssistedPasswordResetService` +
  `AssistedPasswordResetRunner`): fluxo operacional fora do HTTP (CLI), ativado
  por configuração, gera senha temporária e audita a operação (FR-139).

**Telas:** [Login](screens.md#login), [Cadastro](screens.md#cadastro),
[Conta (configurações)](screens.md#conta-configurações).

---

## 2. Isolamento e autorização por usuário

**Módulo backend:** `security` · aplicado em todos os módulos

Todo recurso financeiro pertence a exatamente um usuário; a autorização é
verificada no servidor em toda operação.

- **`AuthenticatedUser`**: identidade derivada exclusivamente da sessão; nenhum
  controller aceita `user_id` do cliente.
- **Verificação de posse**: consultas escopadas por `(user_id, id)` negam acesso
  cruzado como 404 (nunca 403), para impedir sondagem de existência. O componente
  `OwnershipGuard` centraliza a leitura por ID e registra `AUTHORIZATION_DENIED`
  sanitizado; `OwnershipGuardTest` e a regra ArchUnit garantem o uso nas
  aplicações financeiras.
- **`SecurityConfig`**: CSRF por cookie `XSRF-TOKEN` + header `X-XSRF-TOKEN`;
  CSP estrita, HSTS em TLS, `frame-options: deny`, referrer policy e permissions policy;
  endpoints públicos restritos a `/auth/csrf`, `/auth/register`, `/auth/login`,
  health/info do actuator e Swagger; CORS desabilitado.
- **`UserPrincipal`** e **`SessionAttributes`**: principal com username
  normalizado; atributo `STARTED_AT` para o timeout absoluto.

---

## 3. Criptografia e proteção de dados em repouso

**Módulo backend:** `shared/crypto`, `shared/config`

Campos financeiros sensíveis são cifrados em repouso; metadados permanecem
pesquisáveis.

- **`CryptoService`**: AES-256-GCM; ciphertext `[format][keyVersion][nonce][dados]`
  com AAD vinculando `user_id`, tabela, coluna e id do registro.
- **`KeyRing`**: chaves carregadas de arquivo JSON externo (secreto/read-only);
  chaves separadas por finalidade `data` e `index`; versões antigas mantidas para
  descriptografia; versão ativa cifra valores novos.
- **`IndexHmacService`**: HMAC-SHA-256 para índices de busca, deduplicação e
  fingerprint (username, IP, ids externos, `dedupKey`, `fingerprint`).
- **`KeyRotationJob` / `KeyRotationRunner`**: rotação online de chaves de dados
  (batch, idempotente); runner CLI (`delta.crypto.rotation.run=true`).

---

## 4. Integração Meu Pluggy

**Módulo backend:** `integrations` · **Frontend:** `features/integration`

Configuração individual do Meu Pluggy (modalidade pessoal), validação de
credenciais e desconexão.

- **Configuração** (`GET/PUT /api/v1/integrations/pluggy`): Client ID e Client
  Secret por usuário; Client Secret é write-only (nunca retornado); credenciais
  novas só substituem as anteriores após validação bem-sucedida no provedor.
- **Validação** (`POST /api/v1/integrations/pluggy/validate`): valida credenciais
  e conexão sem salvar.
- **Desconexão** (`DELETE /api/v1/integrations/pluggy?deleteImportedData=`):
  remove credenciais, interrompe sincronizações e, opcionalmente, apaga dados
  importados (nunca dados manuais).
- **`PluggyAuthClient`**: obtém API Key no servidor (`POST /auth`); a chave fica
  apenas em cache em memória (`ApiKeyCache`, TTL 110 min) — nunca persistida nem
  retornada.
- **`PluggyDataClient`**: leitura de itens, recursos, contas, cartões, faturas
  (bills), transações (`/v2/transactions`) e investimentos; paginação (pageSize 500), reutilização
  da query `next` como recebida e tratamento de erros sanitizado.
- **`PluggyRateLimiter`**: token bucket por endpoint (240/min) com backoff
  exponencial.
- **`IntegrationExceptionHandler`**: mapeia falhas do provedor para `502`
  (`PROVIDER_AUTH_FAILED`, `PROVIDER_RATE_LIMITED`, `PROVIDER_UNAVAILABLE`) e
  `422` para item inválido.

**Telas:** [Integração](screens.md#integração), [Privacidade](screens.md#privacidade).

---

## 5. Conexões (itens) e importação de dados bancários

**Módulo backend:** `connections` + `accounts`/`transactions`/`invoices` · **Frontend:** `features/integration`

Cadastro e manutenção dos itemIds (conexões) e importação de contas, cartões e
transações.

- **CRUD de conexões** (`/api/v1/connections`): listar, adicionar (`POST`, valida
  o item no provedor antes de gravar), atualizar itemId (`PATCH`, reconcilia o
  histórico), renomear/restaurar nome (`PUT/DELETE /{id}/display-name`), remover
  (`DELETE /{id}?deleteHistory=`), sincronizar sob demanda (`POST /{id}/sync`,
  aceito com 202). Limite de conexões em configuração (`delta.pluggy.connectionLimit=5`).
- **`AccountImportService`**: importa contas/cartões com upsert por
  `(connection_id, external_account_id_hash)`; contas ausentes numa leitura
  completa ficam `UNAVAILABLE`; infere ciclo do cartão a partir das Bills quando o
  provedor não informa `balanceCloseDate`/`balanceDueDate`.
- **`TransactionImportService`**: importação idempotente; deduplicação por HMAC
  (provedor+conexão+conta+id externo); reconciliação por `fingerprint` quando o id
  externo muda; `PENDING→POSTED` atualiza o mesmo registro; leitura conclusiva não
  vazia marca ausentes como `SOURCE_REMOVED` (e restaura ao reaparecer); normaliza
  sinal de cartão de crédito e categoria de transferência; preserva campos
  corrigidos pelo usuário.
- **`ItemReconciliationService`**: troca de itemId sem perder histórico local.
- **Limites e tolerância a falhas**: falha de um usuário/conexão não bloqueia os
  demais; resposta vazia é `EMPTY` (nunca exclusão).
- **Qualidade e cobertura (F01)**: `Connection.quality` e
  `GET /api/v1/connections/{id}/quality` expõem o resumo de frescor e a cobertura
  por produto. As três referências temporais são independentes:
  `providerLastUpdatedAt` (sincronização no provedor, nunca atualização da
  instituição), `metadataCheckedAt` (consulta do Delta) e
  `lastImportCompletedAt` (importação local). `nextAutoSyncAt` nulo é normal.
  Cobertura vem de `/items/{id}/resources`; lista vazia só é “não compartilhado”
  com página completa e `resourcesCollectedAt` preenchido. A ação manual apenas
  verifica/importa dados disponíveis; não há refresh do Item proxy.
- **Persistência da qualidade**: `V020` adiciona os fatos à conexão e a tabela
  `connection_product_status`; investimentos continuam em
  `provider_investment_sync`. Nenhum `resourceId`, payload bruto ou valor
  financeiro é persistido nessa camada.

**Telas:** [Integração](screens.md#integração), [Contas](screens.md#contas),
[Cartões](screens.md#cartões).

---

## 6. Sincronização programada e recuperação

**Módulo backend:** `connections` (serviços de sync) · **Frontend:** `SyncStatusPanel`

Fila durável de sincronização com retry, estado e histórico.

- **`SyncJobService`**: fila `sync_job` com claim atômico (`FOR UPDATE SKIP
LOCKED`), lock por integração, retry com backoff exponencial (honra
  `Retry-After`), recuperação de jobs órfãos no startup e timeout com watchdog.
- **`SyncScheduler`**: janela diária de 7 dias por conexão + reconciliação mensal
  de 12 meses, com jitter; isolamento de falha por conexão. Parâmetros em
  `delta.sync.*`.
- **`PluggySyncService`**: orquestra a leitura completa (estado do item →
  consentimento → contas/cartões → transações → investimentos) e produz
  `SyncRun` + métricas.
- **`SyncStateService`**: máquina de estados e mapeamento de erros
  (`CREDENTIAL_FAILURE`, `USER_AUTHORIZATION_EXPIRED`, `CONSENT_EXPIRED`,
  `LOGIN_ERROR`, `RATE_LIMITED`, `TIMEOUT`, `PROVIDER_UNAVAILABLE`,
  `ITEM_UNAVAILABLE`).
- **Consulta** (`/api/v1/sync/status` e `/api/v1/sync/runs`): estado geral, fila
  pendente e histórico paginado de execuções; `lastSuccessfulSyncAt` considera
  `SUCCESS`/`EMPTY` como sucesso. `SyncStatus.overallQuality` agrega o estado das
  conexões e alimenta o painel; o frontend não recalcula a política.
- **`SyncMetrics`**: contadores/timers Micrometer (`delta.sync.*`).

**Telas:** [Integração](screens.md#integração) (painel de status).

---

## 7. Contas (manuais e importadas)

**Módulo backend:** `accounts` · **Frontend:** `features/accounts`

Contas bancárias, dinheiro e carteira, importadas ou manuais.

- **Listagem/detalhe** (`GET /api/v1/accounts`, `GET /api/v1/accounts/{id}`).
- **Conta manual** (`POST /api/v1/accounts`, `PATCH /api/v1/accounts/{id}`): tipo
  (`BANK`, `CASH`, `WALLET`), apelido, saldo de referência, data de referência,
  observações e status (`ACTIVE`/`INACTIVE`). O tipo é imutável após a criação;
  conta desativada não recebe novos lançamentos mas preserva histórico.
- **Nome de exibição** (`PUT/DELETE /api/v1/accounts/{id}/display-name`): renome
  local de contas importadas sem sobrescrever o nome original do provedor.
- **`AccountBalanceService`**: saldo efetivo da conta manual = saldo de referência
  - transações `POSTED`/`RECONCILED` posteriores + pagamentos de fatura
    confirmados sem transação de origem (evita dupla contagem). Contas importadas
    mantêm o saldo do provedor.
- **Saldos reservados** (`GET /api/v1/accounts/{id}/reserved-balances`): cofrinhos,
  caixinhas e bloqueios informados em `bankData.reservedBalances`. A reserva não é
  conta nem investimento: é dinheiro dentro da conta, apenas earmarked, e não vira
  transação, aporte, receita ou despesa.
  - O total reservado é exibido separado do saldo e **não** é somado
    automaticamente ao saldo disponível. `hasReservedBalance=true` com lista
    vazia/nula é lacuna explícita, nunca zero estimado.
  - O nome local (`PUT/DELETE /api/v1/reserved-balances/{id}/display-name`) não
    sobrescreve o nome do provedor; várias reservas e várias faixas de remuneração
    na mesma conta são somadas e preservadas.
  - **Tratamento no patrimônio**: `UNKNOWN` não soma, `INCLUDED_IN_BALANCE`
    apenas detalha um saldo que já contém a reserva e `SEPARATE_ASSET` soma a
    reserva como ativo separado. O padrão é definido por conexão
    (`PUT /api/v1/connections/{id}/reserved-balance-treatment`); a conta sem
    override herda o padrão e informa a origem em `reservedBalanceTreatmentSource`
    (`ACCOUNT`, `CONNECTION` ou `UNKNOWN`). O efeito continua valendo no
    patrimônio; desde a F21 o titular não escolhe o tratamento no detalhe da
    conta — `PUT /api/v1/accounts/{id}/reserved-balance-treatment` segue no
    contrato apenas como operação obsoleta, sem consumidor na UI.
  - **Importação:** itens Open Finance usam o endpoint dedicado
    `/accounts/{id}/reserved-balances` como fallback quando o inline vem vazio;
    itens Meu Pluggy não o chamam. Ausência numa leitura completa marca a reserva
    como removida sem apagar o histórico local.
  - A evolução mensal da reserva (`GET
/api/v1/wealth/reserved-balances/{id}/history`) continua existindo na API, mas
    saiu do detalhe da conta na F21: a reserva é apresentada em uma linha com o
    total, o nome local e a data de referência. O histórico deriva dos snapshots
    patrimoniais e não calcula rendimento.
  - Reservas entram na exportação e na exclusão de conta; não entram no Dashboard
    nem no relatório de aportes.

**Telas:** [Contas](screens.md#contas), [Detalhe da conta](screens.md#detalhe-da-conta),
[Nova/Editar conta manual](screens.md#novaeditar-conta-manual).

---

## 8. Cartões de crédito

**Módulo backend:** `accounts` (perfil) + `invoices` (overview) · **Frontend:** `features/cards`

Painel de cartões separado das contas.

- **Perfil do cartão** (`PUT /api/v1/cards/{accountId}/profile`): dia de
  fechamento, dia de vencimento (1–31) e limite de crédito.
- **Visão geral** (`GET /api/v1/cards/overview`): total devido, limite, utilizado,
  utilização percentual, próximo vencimento e itens por cartão.
- Cartões sem ciclo configurado exibem transações não alocadas, sem faturas
  fictícias.

**Telas:** [Cartões](screens.md#cartões), [Detalhe do cartão](screens.md#detalhe-do-cartão).

---

## Mês de referência (F09)

Dashboard, Transações, Orçamento e Previsões compartilham o seletor de mês
anterior, próximo e escolha direta de mês e ano. Os links entre essas telas
e Cartões carregam `month=YYYY-MM`. A URL permite recarregar e reproduzir a
consulta. Sem referência válida, a consulta mensal usa o mês civil de São Paulo.
Dashboard e Transações continuam aceitando links antigos com uma ou duas datas.
Consulte a [ADR 0018](adr/0018-mes-como-unidade.md).

## 9. Transações e lançamentos manuais

**Módulo backend:** `transactions` · **Frontend:** `features/transactions`

Movimentos financeiros de contas e cartões, importados ou manuais.

**F31 (Extrato v2):** agrupamento por fatura no cliente sobre `invoiceDueDate` (sem `groupBy` no
servidor; página de 100, rótulo "N+ compras" enquanto há mais páginas); estado da chave "Conta nos
gastos" derivado de `excludedFromAnalysis` e "É entre minhas contas" de `type`/contraparte/`matching`;
lançamento rápido envia `direction`; "Outras receitas" (categoria Outros + entradas, ou `direction=IN`)
soma também o Pix recebido. Contrato inalterado.

- **Listagem** (`GET /api/v1/transactions`): filtros por conta, categoria,
  status, tipo, origem, período e faixa de valor; página/cursor preservados na URL
  para restaurar a janela; paginação por cursor (`posted_on desc, id desc`). A
  partir da F04 aceita `q`, `prefix`, `uncategorized` e `currency` e retorna
  `total`/`coverage`.
- **Período pelo mês de análise (F08)**: com `from`/`to`, lista, contagem e
  "selecionar todos os N resultados" recortam pelo vencimento da fatura quando há
  fatura, senão por `posted_on`; a ordem continua pela data do lançamento e cada
  item traz `invoiceDueDate`.
- **Totais do filtro (F08)** (`GET /api/v1/transactions/summary`): Entradas,
  Saídas e Resultado em BRL pela mesma projeção do Dashboard, o que ficou fora
  por motivo, valores em outra moeda, parcelas de compras anteriores e, com busca
  ou categoria, as saídas dos últimos 12 meses. Sem período, os totais cobrem os
  últimos 12 meses. Recorte grande demais responde `409 SUMMARY_TOO_LARGE`.
  Ver a [ADR-0017](adr/0017-totais-de-lista-na-projecao.md).
- **Busca global (F04)**: projeção `transaction_search_token` com HMAC por
  usuário/contexto/versão, sem texto puro; indexa descrição efetiva e original;
  suporta `EXACT`/`PREFIX`; cobertura `FULL/PARTIAL/REBUILDING/UNKNOWN/UNAVAILABLE`.
  Backfill em lotes com lease/checkpoint; rotação multi-versão.
- **Proveniência de categoria (F04)**: `category_source`
  (`PROVIDER`/`DEFAULT_TAXONOMY`/`USER_RULE`/`USER_OVERRIDE`), categoria bruta do
  provedor cifrada, regra/versão/prioridade/condição aplicada, aviso de regra
  alterada, histórico de categoria e `clearCategory`. `USER_OVERRIDE` prevalece
  sobre importação/regra/lote. Desde a F21 a primeira camada do detalhe mostra
  apenas categoria, conta, data, valor e observações; a proveniência, a regra
  aplicada, o identificador externo mascarado e o histórico ficam em um bloco
  recolhido com estado vazio explícito
  ([ADR-0024](adr/0024-simplificacoes-de-baixo-risco.md)).
- **Regras locais (F04)**: matchers determinísticos `TOKEN`/`PHRASE`/`MERCHANT`,
  prioridade/especificidade/antiguidade, preview (dry-run), desativação e
  reversão; sem regex/IA/serviço externo; limite de 200 ativas. A correção de
  categoria oferece criar a regra na hora, com o trecho da descrição preenchido e
  o efeito explicado: vale para as próximas importações e não reescreve o
  lançamento atual. A oferta não aparece em transferência, pagamento de fatura,
  categoria limpa ou quando já existe regra equivalente.
- **Lotes (F04)**: preview persistido com `expected_version`, aplicação por item,
  `BATCH_STALE`, idempotência e undo de 24 h; nunca alteram valor/status/vínculo.
- **Lançamento manual** (`POST /api/v1/transactions`): receita, despesa,
  transferência, estorno/reembolso, chargeback e ajuste, com sinal normalizado por
  tipo. Transferência cria duas pernas vinculadas + `internal_match` já confirmado.
- **Correção** (`PATCH /api/v1/transactions/{id}`): descrição, data, valor,
  categoria, observações e transação relacionada; valores originais da origem
  preservados em auditoria; campos corrigidos prevalecem sobre sincronizações.
- **Exclusão** (`DELETE /api/v1/transactions/{id}`): apenas lançamentos manuais.
- **`RefundMatcher`**: vincula reembolso/chargeback à despesa original (mesma
  conta, ≤90 dias, magnitude compatível, tokens de descrição; ambiguidade ⇒ sem
  vínculo automático). O vínculo é reavaliado em updates e ao final de cada lote,
  cobrindo reembolso importado antes da despesa original.
- **Idempotência**: `POST`/`PATCH`/`DELETE` de transações usam `Idempotency-Key`.
- **Lançamento rápido e instalação web (F14)**: painel global no shell
  autenticado, aberto pelo “+” no celular, por “Novo” no cabeçalho ou pela tecla
  `N` (desativável). Oferece Despesa, Receita e Transferência com data de hoje
  de São Paulo, categoria opcional em branco, conta ativa do titular e destino
  próprio/distinto/de mesma moeda na transferência. O corpo e a chave de
  idempotência ficam em memória durante a intenção; repetir após resposta
  perdida reutiliza o mesmo par e um novo lançamento idêntico após sucesso gera
  chave nova. “Mais opções” abre o formulário completo no mesmo painel, com o
  rascunho compatível. A última conta confirmada é lembrada por titular apenas
  pelo UUID, revalidada entre as contas ativas. O build publica manifesto,
  ícones e service worker com lista fechada de recursos públicos; a instalação
  abre em Início, oferece o atalho “Novo lançamento” (`/dashboard?new=1`), não
  cacheia API/dados financeiros e limpa o shell no logout, inclusive em duas
  abas. Ver [contrato do lançamento](../specs/018-lancamento-rapido-pwa/contracts/lancamento.md)
  e [contrato da PWA](../specs/018-lancamento-rapido-pwa/contracts/pwa.md).

**Telas:** [Transações](screens.md#transações), [Novo lançamento](screens.md#novo-lançamento-manual),
[Lançamento rápido](screens.md#lançamento-rápido-drawer-global).

---

## 10. Categorias

**Módulo backend:** `categories` · **Frontend:** `features/categories`

Classificação financeira predefinida e personalizada por usuário.

- **CRUD** (`/api/v1/categories`): listar, criar, editar (`PATCH`) e desativar
  (`DELETE ?reassignTo=`).
- 14 categorias predefinidas (Moradia, Alimentação, Transporte, Saúde, Educação,
  Lazer, Compras, Serviços, Salário, Rendimentos, Investimentos, Transferências internas,
  Transferências, Outros); nomes cifrados, unicidade por HMAC normalizado.
  Só duas não são gasto nem receita: `Transferências internas` (movimento interno) e
  `Investimentos` (movimento patrimonial), ambas `kind=TRANSFER`
  ([ADR-0026](adr/0026-taxonomia-enxuta-de-categorias.md)).
- **Taxonomia de importação** (`CategoryTaxonomy`): rótulos conhecidos do provedor
  são mapeados para a categoria predefinida correspondente; nomes não mapeados ou
  ausentes usam `Outros`. `Proceeds interests and dividends` usa `Rendimentos`.
  `Same person transfer`, `Transfer - Internal` e `Credit card payment` usam
  `Transferências` (internas, fora dos totais). `Transfers`, `Transfer -
TED/PIX/DOC/Bank slip` e `Third-party transfers` usam `Pix e transferências`
  (`kind=EXPENSE`): o débito é despesa; o crédito é receita de terceiros e o
  gráfico o mostra como `Outras receitas`. A exceção é a descrição que nomeia
  explicitamente uma conta própria (`conta investimento`, `mesma titularidade`,
  `entre contas`): a importação usa `Transferências`, mesmo que o rótulo do
  provedor seja genérico. Categorias de investimento do provedor (`Investments`,
  `Automatic investment`, `Fixed income`, `Mutual funds`, `Variable income`,
  `Margin`, `Pension`) são movimentos patrimoniais: aplicação e resgate são
  `Investimentos`, fora de receitas/despesas, e a direção vem do sinal. O
  conceito de **aporte** (caixa que entra no perímetro de investimento) continua
  no relatório de investimentos, que usa o sinal e a conta, não a categoria.
  Novos imports não criam categorias soltas.
- **Créditos em categorias de despesa (R2):** um `CREDIT` com categoria de
  despesa (por exemplo, devolução de mercado) fica na categoria original e
  **abate** a despesa dela, na conta e no cartão. Não há mais desvio para
  `Outros` nem salvaguarda no Dashboard. A exceção é `Pix e transferências`, cujo
  crédito é receita.
- **Migração de dados (F28):** `LeanCategoriesMigrationRunner` roda na
  inicialização, é idempotente (marcador `DONE` em `category_history`) e só loga
  contagens. Funde Aplicações, Resgates e Aportes em Investimentos (transações e
  regras de categorização; as antigas ficam inativas, nunca apagadas), renomeia
  `Rendimentos de investimentos` e `Transferências externas`, e devolve à
  categoria do provedor os créditos que a regra antiga mandou para `Outros`
  quando não há escolha do titular. Desligar: `delta.categories.lean-migration.enabled=false`;
  simular: `...dry-run=true`; desfazer: `...rollback=true`
  ([operations.md](operations.md#manutenção-histórica)).
- **Classificação na importação**: cada lançamento recebe a categoria no próprio
  import, sem etapa manual posterior. A divisão interna/externa de transferências
  usa o histórico do provedor e a descrição que nomeia conta própria, de modo que
  um crédito rotulado `Transfers` e descrito como “transferência da conta
  investimento” já entra como Transferências. Correções pontuais de dados
  históricos são operação de manutenção, descritas em
  [operations.md](operations.md#manutenção-histórica), e não fazem parte do fluxo
  do produto.
- Desativação reatribui transações via JDBC (marca `edited_fields` com
  "category") sem apagar lançamentos.
- `kind`: `INCOME`, `EXPENSE`, `TRANSFER`, `OTHER`.

**Telas:** [Categorias](screens.md#categorias).

---

## 11. Faturas de cartão

**Módulo backend:** `invoices` · **Frontend:** `features/invoices`

Ciclos, itens, parcelas, pagamentos e total oficial do provedor.

- **Faturas por cartão** (`GET /api/v1/cards/{accountId}/invoices`) e **detalhe**
  (`GET /api/v1/invoices/{id}`).
- **Consulta por mês de vencimento**
  (`GET /api/v1/cards/{accountId}/invoices/by-month/{month}`): somente leitura,
  resolve faturas locais e exclusivamente oficiais do titular pelo vencimento,
  aceita `invoiceId` opcional para desambiguar ciclos coincidentes, devolve
  `sameMonthInvoices` ordenadas por vencimento, início do ciclo e ID e calcula
  `purchasesTotal` (itens `PURCHASE`/`INSTALLMENT`, uma vez por item). Mês vazio
  responde `INVOICE_MONTH_NOT_FOUND` com `nearestInvoice` só após validar a posse;
  cartão alheio ou `invoiceId` fora do recorte responde `NOT_FOUND` sem sugestão.
  A leitura não cria fatura, não aplica crédito e não reprocessa compras.
- **Geração** (`InvoiceGenerationService`): organiza compras por ciclo; apenas
  transações `POSTED`/`RECONCILED` viram itens; compras parceladas geram parcelas
  por ciclo; pagamentos de fatura são reconhecidos como `InvoicePayment`, não como
  espelho; deduplicação de pagamentos por HMAC (cartão|valor|data|descrição).
- **Itens** (`POST /api/v1/invoices/{id}/items`, `PATCH/DELETE /api/v1/invoice-items/{id}`):
  tipos `PURCHASE`, `INSTALLMENT`, `INTEREST`, `FEE`, `TAX`, `CREDIT`, `REFUND`,
  `MANUAL_ADJUSTMENT` com `reporting_effect` (`EXPENSE_INCREASE`,
  `EXPENSE_DECREASE`, `NONE`). Itens espelho de transação não são somados duas
  vezes; `PURCHASE`/`INSTALLMENT` exigem transação vinculada.
- **Correções auditáveis** (`GET /api/v1/invoice-items/{id}/corrections`): valores
  anteriores/motivo registrados.
- **Pagamentos** (`POST /api/v1/invoices/{id}/payments`): total ou parcial, a
  partir de conta ativa, que não seja cartão de crédito e use a mesma moeda da
  fatura; reduz saldo devedor sem criar despesa; excedente vira crédito para
  faturas futuras. O servidor valida a compatibilidade mesmo que a UI já filtre
  as contas.
- **Classificação de pagamento** (`CardPaymentClassifier`): o `operationType`
  do provedor (`PAGAMENTO_FATURA`) tem precedência; categoria de transferência e
  descrição são contingências. A mesma heurística de descrição é usada pela
  importação e pela limpeza de duplicatas.
- **Conciliação com a Bill**: quando a fatura vem do provedor e é comparável,
  `total` já é o total oficial e `totalSource=PROVIDER_BILL`; a diferença entre a
  soma dos itens locais e a Bill aparece em `providerBill` apenas como informação.
  A Bill não reescreve compras nem exige decisão do titular: o ajuste manual
  auditado (`POST /api/v1/invoices/{id}/reconcile-provider`) segue no contrato
  como operação obsoleta, sem consumidor na UI desde a F21
  ([ADR-0024](adr/0024-simplificacoes-de-baixo-risco.md)). Os pagamentos da Bill
  N+1, acrescidos dos encargos desse ciclo, são evidência de quitação da Bill N e
  participam de `paymentsTotal`, `outstanding` e status locais.
- **`InvoiceBalanceService`**: recalcula total/saldo devedor/crédito aplicado e
  status (`OPEN`, `CLOSED`, `PARTIALLY_PAID`, `PAID`, `OVERDUE`); fatura paga não
  é reaberta; crédito aplicado à primeira fatura não paga. Pagamentos locais e
  evidência oficial são combinados pela maior evidência, sem duplicar o mesmo
  pagamento.
- **Saldo devedor** (`CardDebtService`): soma as faturas locais não pagas e apenas
  a diferença do saldo do provedor em relação à fatura corrente. A diferença é
  uma divergência de sincronização, não uma estimativa de compras “a faturar”.
- **Sincronização de cartões**: a leitura diária refaz a janela de cartões a
  partir da compra pendente mais antiga, para capturar `PENDING → POSTED` fora da
  janela genérica de sete dias.
- **`CardCycleService`** e **`InstallmentService`**: cálculo de ciclo local e
  chave de plano de parcelamento.
- **Proveniência do ciclo ao editar o limite** (`CardProfileService`): quando o
  provedor informa fechamento e vencimento completos, salvar apenas o limite
  mantém dias e origem `PROVIDER`; alterar os dias converte a configuração para
  `USER`.

**Telas:** [Detalhe do cartão](screens.md#detalhe-do-cartão),
[Faturas do cartão (URL legada)](screens.md#faturas-do-cartão-url-legada),
[Detalhe da fatura](screens.md#detalhe-da-fatura).

---

## 12. Reconciliação de movimentos internos

**Módulo backend:** `reconciliation` · **Frontend:** `features/transactions` (detalhe e filtro “A confirmar”)

Reconhecimento automático de transferências e pagamentos de fatura, com
revisão e desfazer onde o titular consulta o lançamento.

- **Reconhecimento AUTO** (`delta.matching.auto-confirm=true`): ao concluir a
  importação, confirma somente pares exatos e únicos — valores absolutos iguais,
  moeda conhecida e idêntica, sentidos opostos, ±2 dias entre contas e ±7 dias
  no pagamento de fatura. A decisão é bilateral: o débito e o alvo precisam ter
  exatamente um candidato. Pagamento pode ser comprovado pelo crédito do cartão
  ou pelo total da fatura fechada (`invoice_id`).
- **Sugestões e dúvidas**: divergências e empates continuam como propostas; a
  lista de Transações expõe `toConfirm` e `toConfirmCount` por lançamento
  revisável, antes da paginação, inclusive na busca HMAC e no resumo.
- **Desfazer** (`POST /api/v1/internal-matches/{id}/undo`): rejeita o par
  automático, veta a identidade em importações futuras e reverte apenas os
  efeitos derivados. Repetir a intenção devolve o resultado obtido.
- **Revalidação**: AUTO que deixa de atender ao critério vira `INVALIDATED` com
  motivo sanitizado; vínculos legados preservam a política anterior. Um segundo
  candidato igualmente elegível invalida a certeza e reabre a revisão.
- **Escolha manual** (`POST /api/v1/internal-matches`): com contraparte confirma
  USER; sem contraparte aplica a categoria Transferências com `USER_OVERRIDE`,
  sem criar conta, par ou saldo.
- **Recorrência**: ocorrências FIXED com um único lançamento exato na mesma
  conta, moeda e sentido, dentro de ±3 dias, são associadas com origem `AUTO` e
  ator SYSTEM. Estimadas, valores em aberto e empates continuam na revisão. O
  desfazer encerra como `UNDONE` e veta o par.

**Telas:** [Confirmação na transação](screens.md#confirmação-na-transação). Não
existe tela própria de reconciliação: o endereço antigo `/reconciliation` resolve
por adaptador para `/transactions?toConfirm=true`, que é o mesmo filtro “A
confirmar” da lista de Transações.

---

## 13. Início e relatórios

**Módulo backend:** `reporting` · **Frontend:** `features/dashboard`

A rota `/dashboard` é o destino **Início** (v2, F29). Uma tela por mês: resultado
“Sobrou/Faltou” com entrou e saiu, seis meses, “Precisa de você” (fatura
vencendo/vencida, itens a confirmar, conexão a reautorizar), as cinco maiores
categorias com “Ver todas” para o Extrato e os cartões (fatura do mês e limite
disponível, de `/cards/overview`). Sem filtros, análise, chip de período, botão
de atualizar nem “Tudo em dia”; “Ocultar valores” fica no menu do avatar.

- **Sumário** (`GET /api/v1/dashboard/summary`): `periodResult` (receitas −
  despesas), `income`, `expenses`, `currentBalance` (apenas contas ativas
  `BANK`/`CASH`/`WALLET` em BRL), `cardOutstandingBalance` (cartões em BRL;
  outras moedas não entram no consolidado), pendentes
  (`pendingCount`/`pendingIncome`/`pendingExpenses`), `pendingInternalMatches`,
  `lastSuccessfulSyncAt`, `balanceQuality` (cobertura/frescor independentes das
  conexões que compõem o saldo filtrado) e `nextInvoice` (fatura não paga com
  saldo em aberto e vencimento em até 7 dias/vencida) e `openInvoices` (fatura
  aberta corrente de cada cartão do recorte, fora dos totais). O indicador de
  investimentos continua no contrato (`investmentContributions`,
  `investmentWithdrawals`, `netInvestmentContributions`,
  `investmentTrackingAvailable`), mas não aparece na primeira dobra do Dashboard.
- **Aportes/resgates:** continuam vindo de
  `GET /api/v1/investments/contributions`, respeitam o período e não entram em
  receitas nem despesas. Desde a F21 nenhuma tela consome o relatório de aportes:
  o endpoint permanece no contrato como operação obsoleta
  ([ADR-0024](adr/0024-simplificacoes-de-baixo-risco.md)). Créditos em conta
  marcada como investimento deixam de ser receita mesmo sem conciliação
  confirmada; categorias `INCOME` (proventos) continuam entrando.
- **Categorias** (`GET /api/v1/dashboard/categories`): distribuição de despesas
  (`direction=EXPENSE`, padrão) ou receitas (`direction=INCOME`). Transferências
  internas e Investimentos continuam fora dos dois totais; Pix e transferências
  entram como despesa (débito) ou receita (crédito, rotulado `Outras receitas`)
  até serem conciliadas como movimento interno. Crédito em categoria de despesa
  abate a categoria. Categorias usadas nos dois sentidos são rotuladas pelo
  gráfico (`Outros gastos`/`Outras receitas`), sem duplicar valores.
- **Série temporal** (`GET /api/v1/dashboard/timeseries`): sem `bucket`, mantém
  a granularidade legada (dias para WEEK/MONTH e meses para YEAR). Com
  `bucket=MONTH`, exige `period=MONTH`, `from` no primeiro dia e `to` no último
  dia de meses civis completos e devolve um ponto por mês com `expenseCoverage`
  (`COMPLETE`, `PARTIAL`, `UNKNOWN`). O Início usa M−5 a M e cada ponto aplica a
  mesma projeção e a mesma qualidade do resumo isolado. A evolução detalhada só
  é consultada quando “Ver análise” está aberto.
- **Lista de categorias**: a primeira dobra usa `GET /dashboard/categories`
  (`direction=EXPENSE`) em lista ordenada com valor e barra horizontal. O clique
  leva a Transações no mesmo mês e categoria; “Sem categoria” usa
  `uncategorized=true` e “Cartão sem detalhamento” usa o UUID público
  `00000000-0000-0000-0000-00000000ca7d`. Toda linha é um link para Transações
  no mesmo recorte, inclusive com mais de uma conta: a lista é o único detalhe e
  a conta só entra no link quando o filtro tem exatamente uma.
- **Prova de vazio**: quando o resumo é candidato a vazio, o Início consulta no
  máximo uma entrada em `/reports/entries` (`limit=1`). Falha dessa prova não
  afirma ausência de movimentações; pendências, aportes e retiradas também
  impedem o rótulo “Sem movimentações”.
- **Drill-down** (`GET /api/v1/reports/entries`): projeção `ReportEntry`
  (`TRANSACTION`/`INVOICE_ITEM`/`OFFICIAL_BILL`) com a mesma regra dos totais; a soma da lista é
  idêntica ao indicador. Aceita `direction=EXPENSE|INCOME` para que o detalhe de
  uma categoria bidirecional mostre apenas o lado do gráfico. A tela não monta
  detalhe próprio: o recorte é lido na lista de Transações
  ([ADR-0024](adr/0024-simplificacoes-de-baixo-risco.md)).
- **Regras financeiras** (`ReportingService`): apenas `POSTED`/`RECONCILED`;
  transferências e matches internos confirmados excluídos; itens espelho não
  contados em duplicidade; reembolsos reduzem despesa até o valor original
  (excedente vira crédito); períodos calendário America/Sao_Paulo com semana
  iniciada na segunda; filtros `from`/`to` incluem o dia final. Reduções de
  despesa são globais: o excesso de uma categoria é transportado para as demais e
  o total nunca fica negativo, de modo que resumo, categorias, série e drill-down
  fecham no mesmo valor.
- **Cartão pela data da fatura** ([ADR-0016](adr/0016-cartao-pela-data-da-fatura.md)):
  compras de cartão contam no mês de vencimento da fatura (`analysisDate`); sem
  fatura, no vencimento previsto pelo ciclo ou, sem ciclo, na data da compra
  marcada como estimada. A composição mostra a data da compra e a fatura em que
  ela conta. Fatura só oficial, sem compras locais no ciclo, entra pelo total em
  "Cartão sem detalhamento", grupo que não aceita limite de orçamento.
- **Pagamento de fatura no recorte** ([ADR-0017](adr/0017-totais-de-lista-na-projecao.md)):
  com filtro que inclui a conta pagadora e não o cartão, o pagamento conta como
  despesa (`INVOICE_PAYMENT`). Em todas as contas, ou com o cartão no recorte,
  contam as compras. Os totais do filtro de Transações usam a mesma regra.
- **Selo e privacidade**: a atualização e a qualidade da conexão ficam no selo
  global do casco (F26); o Início só indica “Dados parciais” e despesas
  desconhecidas. A máscara de valores cobre resultado, barras, categorias,
  nomes acessíveis e anúncios; com valores ocultos a geometria das barras não
  representa escala monetária.
- **`MoneyAggregator`** e **`DrillDownService`**: agregação em string decimal e
  drill-down paginado.

**Telas:** [Início](screens.md#início).

---

## 14. Investimentos

**Módulo backend:** `investments` · **Frontend:** `features/investments`

Importação automática de posições e proventos; complemento manual de proventos e
custo informado; rendimento mensal da carteira sem recomendação de investimento.
A aba inicial é Rendimento, com `GET /api/v1/investments/returns?from&to&assetClass`.
A série usa fechamentos datados, fluxos de principal e o livro de proventos em
BRL; a convenção de Dietz modificado, os motivos de cobertura e o limite de 36
meses estão no [ADR-0022](adr/0022-rendimento-mensal-dietz.md).

- **Rendimento** (`GET /api/v1/investments/returns?from&to&assetClass`): uma linha
  por mês civil, com início/fim efetivos, aplicado líquido, proventos,
  valorização, ganho, taxa, referência, diferença em pontos percentuais, qualidade
  (`COMPLETE`, `PARTIAL`, `UNAVAILABLE`) e motivos. `rate = null` é indisponível;
  `0.000000` é zero conhecido. O acumulado compõe apenas taxas conhecidas e para
  em uma lacuna. Mês em curso é observado até hoje.
- **Referência pessoal** (`PUT /api/v1/investments/preferences`): rótulo de 1 a 80
  caracteres e taxa mensal em pontos percentuais, até seis casas, maior ou igual a
  −100. Rótulo e taxa são cifrados e exportados/excluídos com o titular. A
  diferença é `taxa − referência`.
- **Conta sugerida** (`GET /api/v1/investments/perimeter-suggestions`): contas
  `BANK` importadas e ativas de conexão com cobertura de investimento verificada
  (`AVAILABLE` e `resourceCount > 0`), sem conta já marcada. `products` declarado
  não é prova; `UNKNOWN`, `ERROR`, `NOT_SHARED` e `PENDING_AUTHORIZATION` não
  sugerem. A confirmação usa `PUT /api/v1/accounts/{id}/investment`.
- **Origens de provento**: instituição (`INTEREST`), manual e créditos da
  categoria `rendimentos` em conta marcada como investimento (`BANK`). O item
  `BANK` é somente leitura, traz `transactionId` e é derivado a cada leitura.
  Instituição e manual prevalecem sobre o crédito correspondente. A seleção comum
  a Proventos e Rendimento é BRL; a moeda de origem permanece na deduplicação.
  `GET /api/v1/investments/income` também entrega `possibleDuplicate` nos manuais
  e o agrupamento `byAsset`. Ver
  [ADR-0015](adr/0015-proventos-conta-investimento.md).

- **Visão geral** (`GET /api/v1/investments/overview`), **posições**
  (`GET /api/v1/investments/holdings?status&assetClass`),
  **detalhe** (`GET /api/v1/investments/holdings/{id}`),
  **fontes/cobertura** (`GET /api/v1/investments/sources`),
  **proventos** (`GET /api/v1/investments/income?from&to`),
  **rendimento** (`GET /api/v1/investments/returns?from&to&assetClass`),
  **referência** (`PUT /api/v1/investments/preferences`),
  **conta sugerida** (`GET /api/v1/investments/perimeter-suggestions`).
- **Importação** (`InvestmentImportService`): somente para itens cujos
  `/items/{id}/resources` declaram recursos de investimento; valor atual = `balance`
  do provedor; posições `TOTAL_WITHDRAWAL`/`RETIRADA_TOTAL` normalizadas para
  `CLOSED`; ausência em leitura completa marca indisponível sem apagar.
- **Proventos manuais** (`POST/PATCH/DELETE /api/v1/investments/income`): tipos
  `DIVIDEND`, `INTEREST`, `JCP`, `RENT`, `COUPON`, `OTHER`, vinculados a posição
  importada.
- **Custo informado e classe de ativo** (`PATCH /api/v1/investments/holdings/{id}/cost-basis`
  e `.../asset-class`): complementos manuais identificados como estimados, sem
  sobrescrever valores do provedor.
- **Custo derivado**: quando não há custo manual nem `amountOriginal`, a soma dos
  `BUY` vira custo se a soma das quantidades compradas conferir com a quantidade
  atual da posição; a origem aparece como `DERIVED` e não inclui corretagem.
- **Aportes** (`GET /api/v1/investments/contributions?from&to&connectionId`):
  separa aporte (crédito externo na conta marcada), resgate (débito para fora),
  aplicação (`BUY`), custos e saldo ocioso. A conta de caixa do perímetro é
  marcada em `PUT /api/v1/accounts/{id}/investment`; sem marca, o sistema não
  infere perímetro: os fluxos bancários ficam zerados, `trackingAvailable=false`
  e o relatório sinaliza `NOT_CONFIGURED`. A aba `Aportes` saiu na F21: o mesmo
  indicador continua no resumo do Dashboard, que não trata aporte como receita
  nem despesa, e o endpoint segue no contrato apenas como operação obsoleta
  ([ADR-0024](adr/0024-simplificacoes-de-baixo-risco.md)). Quando o provedor
  envia `netAmount`, as `expenses` já estão incluídas nele e não são somadas
  novamente aos custos.
- **Classificação** (`InvestmentClassification`): user override → type/subtype do
  provedor → heurística por código → `OUTRO`.
- **Alocação**: `overview.allocation` agrega valor, quantidade e percentual por
  classe; a UI mostra um donut com o total no centro e abre as posições da classe
  em drawer ao clicar na legenda.
- **Histórico** (`GET /api/v1/investments/history`): série mensal derivada dos
  snapshots patrimoniais, com total e alocação por classe; não calcula
  rentabilidade. O rendimento usa a porta interna de fechamentos, que preserva
  zero conhecido, exclusões e posições encerradas como evidência datada.
- Cobertura por conexão (`ProviderInvestmentScope`): `AVAILABLE`, `NOT_SHARED`,
  `PENDING_AUTHORIZATION`, `UNKNOWN`, `ERROR`.

**Telas:** [Investimentos](screens.md#investimentos).

---

## 15. Patrimônio

**Módulo backend:** `wealth` · **Frontend:** `features/wealth`

Visão consolidada de patrimônio bruto, passivos, patrimônio líquido e snapshots
mensais imutáveis.

- **Visão geral** (`GET /api/v1/wealth/overview`): `grossAssets`, `liabilities`,
  `netWorth`, `completeness` (`COMPLETE`/`PARTIAL`/`ESTIMATED`) e itens por fonte.
- **Histórico** (`GET/POST /api/v1/wealth/history`,
  `GET /api/v1/wealth/history/{id}`): snapshots mensais com totais, composição,
  completude, moeda original e itens excluídos. O job mensal no primeiro dia é o
  único produtor na UI: a captura manual saiu na F21
  ([ADR-0024](adr/0024-simplificacoes-de-baixo-risco.md)) e `POST` permanece
  disponível na API. Sem backfill retroativo; mês sem registro é ausência de
  dado, nunca zero.
- **Histórico de investimentos** (`GET /api/v1/investments/history`): série
  mensal derivada dos snapshots, com total e alocação por classe; não calcula
  rentabilidade.
- **Itens manuais** (`GET/POST/PATCH/DELETE /api/v1/wealth/manual-items`): ativo ou
  passivo com tipo, descrição, valor de referência, data e observações.
- **Regras** (`WealthService`): contas ativas `BANK`/`CASH`/`WALLET` em BRL são
  ativos; cartões em BRL entram como passivo pelo saldo devedor apurado
  (`CardDebtService`, nunca por compra, sem dupla contagem); cartões em outra moeda ficam fora do
  consolidado com motivo explícito; investimentos importados + itens manuais
  contados uma única vez; lacunas e moeda estrangeira explicitadas; referência
  > 30 dias marcada `ESTIMATED`. Investimentos em moeda diferente de BRL aparecem
  > na lista como exclusão explícita e não compõem o consolidado; posições
  > encerradas ou indisponíveis permanecem fora do patrimônio.
- **Saldos reservados** (`WealthSourceType.RESERVED_BALANCE`): só entram como
  ativo separado quando o tratamento efetivo da conta é `SEPARATE_ASSET` e a
  conta está ativa em BRL. Com `INCLUDED_IN_BALANCE`, a reserva é apenas
  detalhamento do saldo; com `UNKNOWN`, não soma. Reserva em outra moeda é
  excluída com motivo e `hasReservedBalance` sem detalhe vira lacuna explícita.
  O item é gravado no snapshot patrimonial e alimenta a evolução mensal da
  reserva, sem estimativa de rendimento.
- **Retenção:** snapshots expiram após 60 meses (configurável) e são removidos
  pelo job diário; exportação e exclusão de conta incluem snapshots e itens.

**Telas:** [Patrimônio](screens.md#patrimônio), uma das abas de Investimentos em
`/investments` (`/wealth` é o endereço próprio da aba no layout de
Investimentos).

---

## 16. Metas

**Módulo backend:** `goals` · **Frontend:** `features/goals`

Objetivos financeiros com uma fonte exclusiva de progresso. Não movimenta
dinheiro, não cria lançamentos e não altera saldos, investimentos ou patrimônio.

- **Cadastro** (`POST/PATCH /api/v1/goals`): quatro campos lógicos — nome,
  valor-alvo positivo em BRL, data opcional e fonte. A fonte é uma conta de saldo
  ativa em BRL (`BANK`, `CASH` ou `WALLET`), uma posição de investimento ativa e
  disponível em BRL ou uma quantia manual não negativa. Tipos de objetivo, regras
  e alocações do formato anterior são rejeitados. O `PATCH` aplica o formulário
  completo; `targetDate: null` limpa o prazo.
- **Progresso** (`GoalProgressService`): a totalidade do saldo observado da fonte
  compõe o guardado, inclusive acima do alvo. A quantia manual é absoluta.
  `quality` distingue `AVAILABLE`, `STALE`, `FROZEN` e `UNAVAILABLE`; zero
  conhecido não se confunde com valor ausente. Saldo negativo conhecido produz
  zero guardado com `negativeBalance=true`. Percentual limitado a 0–100 e
  restante `max(alvo − guardado, 0)`, ao centavo.
- **Prazo**: meses civis inclusivos até a data-alvo, com parcela mensal
  arredondada para cima ao centavo; ausente para meta pausada/arquivada, prazo
  vencido, progresso indisponível ou sem data.
- **Estados** (`POST /api/v1/goals/{id}/status`): `ACTIVE`, `ACHIEVED`,
  `PAUSED`, `ARCHIVED`, `OVERDUE`, `CHANGED`. Pausar/arquivar grava o valor
  congelado cifrado; reativar limpa o congelamento e inicia nova vigência a partir
  da fonte.
- **Exclusividade**: índice único parcial em `(user_id, source_type, source_id)`.
  A mesma conta ou posição só pode estar vinculada a uma meta do titular; a
  segunda tentativa recebe 409 `GOAL_SOURCE_IN_USE`. Excluir a meta libera a fonte.
- **Série mensal** (`GET /api/v1/goals/{id}/progress`): resposta `{basis, items}`
  com meses fechados da vigência do vínculo. Cada mês usa a última captura
  patrimonial e o item exato da fonte; mês sem captura ou item vira lacuna, e item
  excluído preserva a data de captura com valor nulo. Meta manual devolve
  `basis=MANUAL` e lista vazia. Não há mais paginação diária nem snapshot gravado
  pelo GET.
- **Transição**: `V039` expande `financial_goal`, mantém `goal_allocation` e
  `goal_progress_snapshot` para exportação e exige `GoalMigrationService` antes de
  liberar tráfego em bases populadas. O conversor vincula apenas a alocação única
  de 100% elegível mais antiga, converte as demais para manual preservando o valor
  apurado e registra motivo estável. A confirmação do aviso é idempotente via
  `PUT /api/v1/goals/{id}/migration-notice/acknowledgement`.
- **Privacidade**: nome, alvo, quantia manual e valor congelado cifrados com AEAD
  por meta; exportação inclui os dois formatos, exclusão remove ambos, rotação
  cobre os novos campos. Consultas e vínculos são escopados pelo titular e
  recursos alheios respondem 404.

**Telas:** [Metas](screens.md#metas).

---

## 17. Orçamento mensal por categoria

**Módulos backend:** `budgets`, `reporting`, `categories` · **Tela:** `/budgets`

O titular define um limite em reais para uma categoria de despesa ativa (ou para o
mês inteiro, enquanto não houver limite por categoria) e acompanha gasto, restante,
percentual e faixa. O limite vale do mês em que foi definido em diante, até ser
alterado ou removido ([ADR-0028](adr/0028-limite-de-orcamento-com-vigencia.md)):
nada é copiado, a leitura resolve o registro mais recente até o mês. Editar um mês
passado pergunta "só este mês / daqui em diante" (`?apply=`). Havendo limite por
categoria, o geral é a soma delas e `PUT .../limits/general` responde 409. O gasto vem da mesma projeção do Dashboard: abatimentos são
aplicados à compra e redistribuídos para as categorias com maior saldo líquido,
sem categoria negativa. Pagamentos de fatura, transferências próprias,
investimentos, pendências, moeda estrangeira e receitas aparecem como exclusões
explicáveis. A composição de um recorte é a própria lista de Transações, com o
mesmo mês e a mesma categoria no link: não existe drawer próprio e o endpoint
`GET /api/v1/budgets/months/{month}/entries` segue no contrato apenas como
operação obsoleta ([ADR-0024](adr/0024-simplificacoes-de-baixo-risco.md)).

A escrita exige `Budget-Precondition`: `create/<uuid>` na criação ou o token da
configuração observada na edição/remoção. O valor é cifrado com o UUID no AAD,
entra na rotação de chaves, na exportação pessoal e na exclusão da conta. Categoria
inativa ou de outra natureza é rejeitada no PUT; a remoção aceita categoria própria
inativa ou com natureza alterada. O isolamento entre titulares usa
`OwnershipGuard` e 404 indistinguível.

**Patrimônio v2 (F33).** `/wealth` é o destino único, sem abas: herói do patrimônio líquido
com 12 meses, seções Contas, Investimentos (rendimento do mês na cabeça), Cartões (passivo)
e Outros bens; contas e cartões abrem em folha. `/accounts` e `/cards` redirecionam para a
seção; `/investments` é uma tela sem abas (rendimento do mês em R$ e %, posições por classe,
proventos dos últimos 12 meses). Q8: a taxa de referência pessoal saiu da interface, a
migração V042 apagou os valores cifrados e a exportação deixou de incluí-los
(`PUT /investments/preferences` e `reference*` ficam `deprecated` até a F35). R19/Q6: o
padrão de `ReservedBalanceTreatment` das conexões é `SEPARATE_ASSET` (a V042 converte
`UNKNOWN`; overrides de conta preservados), então a reserva soma no patrimônio; snapshots
antigos não são reescritos ([ADR-0030](adr/0030-reserva-no-patrimonio-e-fim-da-taxa-de-referencia.md)).
R20: o perímetro de investimento é confirmado sozinho quando há uma única candidata.

**Planejar (F32).** `/budgets` reúne Orçamento, Contas fixas e Metas numa página.
Contas fixas: horizonte fixo até o fim do próximo mês (sem preferência; o PUT de
`/recurring/settings` é obsoleto), `status` PAID/DUE/OVERDUE e "não pagar este mês"
(antigo SKIPPED); regras pausadas/encerradas saem da UI (só "Excluir"). Metas:
`status` ACTIVE/DONE/ARCHIVED e `behindSchedule`; PAUSED migra para ARCHIVED com o
valor congelado e CHANGED vira aviso (`changedAt`). `legacyStatus` e os campos
antigos ficam `deprecated` até a F35.

---

## 18. Privacidade e ciclo de vida

**Módulo backend:** `privacy` · **Frontend:** `features/privacy`

Exportação, desconexão e exclusão de conta.

- **Exportação** (`GET /api/v1/me/export`): ZIP em streaming com JSON Lines +
  CSV por conjunto de dados e `manifest.json`; valores descriptografados apenas
  para o titular; exclui segredos, HMACs e ids externos.
- **Exclusão de conta** (`POST /api/v1/me/delete`): confirma senha + palavra
  `EXCLUIR`; cancela jobs, desconecta integração, remove dados financeiros
  (filhos antes dos pais via JDBC), revoga sessões e deixa tombstone de auditoria
  sem dados financeiros.
- **Desconexão** (`DELETE /api/v1/integrations/pluggy?deleteImportedData=`).
- **Retenção** (`RetentionJob`, cron diário 03:30 America/Sao_Paulo): purga
  `login_attempt` (30 d), `sync_run` (90 d), `audit_event` (365 d) e
  `idempotency_key` expirada (24 h).

**Telas:** [Privacidade](screens.md#privacidade).

---

## 19. Fundações transversais (cross-cutting)

Componentes compartilhados que sustentam os módulos acima.

- **Tema e aparência** (`app/ThemeProvider`, `lib/theme/preferences`): temas
  `light`, `dark` e `system`, com uma única cor de marca (sem paletas de
  destaque; [ADR-0029](adr/0029-design-system-v2-e-regra-de-cor.md)). A
  preferência é local ao navegador, em namespace por usuário, e não contém dados
  financeiros. A tela `/settings/preferences` aplica a escolha imediatamente.
- **Design system v2** (`styles/tokens.css`, `components/ui/v2`): tokens de cor
  (claro e escuro), escala tipográfica, fonte Inter auto-hospedada e componentes
  `Money`, `HeroFigure`, `MonthHeader`, `ListRow`, `ListSection`, `MeterBar`,
  `Sheet`, `AttentionRow`, `SyncPill`, `Sparkbars`, `SegmentedControl`,
  `GoalRing`, `Switch` e `NumericKeypad`, com máscara de privacidade. As telas
  atuais ainda não os usam (migração nas features 029–034). A galeria `/_ds`
  existe só em desenvolvimento ([ADR-0029](adr/0029-design-system-v2-e-regra-de-cor.md)).
- **Configurações** (`features/settings`): índice `/settings` com as cinco
  seções (Instituições, Categorias e regras, Preferências, Privacidade e Conta)
  em âncoras, além da navegação secundária compartilhada nas URLs antigas. A
  navegação principal (feature 026) expõe quatro destinos de rotina — Início,
  Extrato, Planejar e Patrimônio — com “+” central na barra inferior do celular
  e “Novo” na lateral do desktop; Configurações, tema e “Ocultar valores” ficam
  no menu do avatar. Contas fixas e Metas são seções de Planejar; Contas e
  cartões e Investimentos, de Patrimônio (F33: sem abas). Nenhuma URL deixou de existir.
- **Performance** (`app/lazy-pages.ts`, `RootLayout`, `AuthenticatedLayout`):
  páginas de negócio carregadas sob demanda por rota, com fallback de esqueleto
  dentro dos layouts. O chunk principal passou a ficar abaixo do limite de aviso
  de 500 kB; login, cadastro e Home pública continuam eager.
- **Auditoria de interface** (`client/e2e`): rotas em desktop/tablet/mobile,
  temas claro/escuro e estados de loading, vazio, erro, modal, drawer, dropdown,
  validação e ação em andamento, verificados por asserções e axe (sem capturas
  de tela).
- **Integração** (`features/integration`): estado geral derivado de todas as
  conexões, distinção entre falha temporária e ação necessária, histórico
  paginado com detalhes técnicos secundários e credenciais write-only.
- **Dinheiro** (`shared/money/Money`): `BigDecimal` obrigatório, escala 2 para
  BRL (`HALF_EVEN`), operações entre moedas diferentes falham; JSON sempre como
  string decimal (`MoneyJsonModule`).
- **Erros** (`shared/errors`): hierarquia `ApiException{status, code}` →
  `ValidationException` (422), `ConflictException` (409), `NotFoundException`
  (404), `InvalidCredentialsException`/`UnauthenticatedException` (401),
  `TooManyRequestsException` (429); `GlobalExceptionHandler` emite `ProblemDetail`
  RFC 9457 com `requestId` e erros por campo, sem vazar stack/SQL/segredos.
- **Idempotência** (`security/IdempotencyFilter`): `Idempotency-Key` para
  mutações críticas (transações, itens e pagamentos de fatura); reuso com corpo
  diferente → 409; resposta persistida por 24 h.
- **Auditoria** (`shared/audit`): `AuditService` grava eventos sanitizados
  (apenas IDs/códigos/contadores) em `audit_event`; 58 tipos em `AuditEventType`.
- **Paginação** (`shared/pagination/CursorPage`): cursor opaco, limite máximo 100.
- **Entidades** (`shared/persistence/BaseEntity`): id UUID gerado pela aplicação,
  `created_at`/`updated_at` UTC e `version` (locking otimista).
- **Relógio** (`shared/time/Clock`): abstração de relógio (injetável em testes).
- **Cancelamento** (`shared/sync/SyncCancellationRegistry`): encerramento seguro
  de sincronizações em curso (exclusão de conta/desconexão).
- **Logs** (`shared/logging`): campos MDC (`requestId`, `userId`, `event`,
  `outcome`, `errorCode`, `durationMs`) e `SensitiveDataMasker` (última linha de
  defesa contra vazamento de segredos).
- **Observabilidade** (`shared/config/ObservabilityConfig`): health do key ring,
  tags de métricas e info contributor.

## F02 — Jornada de instituições conectadas

- **Entradas**: “Conectar instituição” é CTA primária em Contas e Cartões e no
  estado vazio do Dashboard (quando não há conexões nem dados importados). A
  rota única é `/settings/integration/connect?from=<contexto>&step=<etapa>`.
- **Página central**: `/settings/integration` (“Instituições conectadas”), com
  CTA primária, banner de conexão criada, resumo de resultado, lista de
  conexões, limite do conector, painel de sincronização e configuração Meu Pluggy
  recolhível.
- **Wizard**: `intro` → `credentials` (somente se ausentes) → `code`. `from` e
  `step` vivem na URL; Client Secret e código da conexão ficam só em memória
  React e são redigitados após recarregar.
- **Importação inicial**: `POST /connections?enqueueInitialImport=true` valida,
  persiste e enfileira `SYNC_CONNECTION`; a navegação não espera a importação.
- **Resultado**: contagens separadas de contas e cartões via `GET
/connections/{id}/quality`, cobertura por produto e três dimensões temporais
  (provedor, consulta do Delta, importação local). `accountCount` é exibido como
  “contas e cartões importados”.
- **Estados canônicos**: Configuração incompleta, Credenciais inválidas, Código
  inválido, Limite do conector atingido, Ação necessária, Importação inicial em
  andamento, Importação parcial, Conexão pronta, Erro temporário, Dados não
  informados e Sem dados encontrados (`journeyState.ts`).
- **Limite**: é da modalidade Meu Pluggy, com quantidade usada, total e data de
  referência; nunca é limite de contas/cartões. `ITEM_UNAVAILABLE` não ocupa
  vaga; os demais estados ocupam.
- **Administração**: renomear/restaurar nome local, atualizar autorização na
  mesma conexão, verificar dados disponíveis, ver qualidade/cobertura, desativar
  (preserva histórico) e excluir (apaga transações importadas; notas e
  categorizações permanecem como metadados históricos cifrados em `V021`).
- **Contrato**: apenas o parâmetro opcional `enqueueInitialImport` em
  `POST /connections`; OpenAPI e `schema.d.ts` sincronizados. Nenhum endpoint de
  descoberta/Pluggy Connect.

## F15 — Ignorar nas análises

- **Escopo**: a escolha é por transação do titular e reversível. Ela não altera
  valor, sinal, data, status, saldo, extrato, itens da fatura nem o total oficial
  da fatura; apenas retira a origem das somas pessoais.
- **Ação individual**: menu da linha e detalhe oferecem “Ignorar nas análises” e
  “Incluir nas análises”. A gravação é atômica com o histórico cifrado
  (`field_name = excludedFromAnalysis`); repetir o estado é no-op e não gera nova
  correção. A linha marcada aparece esmaecida e com o texto **Ignorada**.
- **Projeção**: `reporting` classifica a origem como `IGNORED_BY_USER` antes de
  agregar, ratear créditos e calcular o orçamento. Compra marcada leva seus
  espelhos e parcelas; reembolso vinculado à compra marcada não abate outras
  despesas; marcar apenas o reembolso retira seu abatimento.
- **Leitura**: a lista padrão mostra marcadas e desmarcadas. `excludedFromAnalysis`
  combina com conta, período, busca e `toConfirm`; a barra informa
  “1 ignorada”/“N ignoradas” por origens distintas, inclusive em outras páginas.
  O filtro **Ignoradas** é preservado na URL.
- **Lote**: `SET_EXCLUDED` aceita `targetExcludedFromAnalysis` e
  `selectionMode = SELECTION | ALL_FILTER`; exige seleção explícita ou filtro com
  exceções. Candidato já no alvo aparece como “Já nesse estado” sem correção. O
  undo de 24 h restaura somente itens aplicados e ainda compatíveis.
- **Compatibilidade e privacidade**: migração `V036` aditiva, `false` para dados
  existentes. A importação preserva a escolha local. CSV/JSONL exportam
  `excludedFromAnalysis`. O histórico continua cifrado e a exclusão da conta o
  remove junto com os dados do titular.

## F16 — Tags em transações

- **Escopo**: catálogo privado de rótulos e associação N:N com lançamentos. Uma
  compra pode pertencer a “café” e “trabalho” ao mesmo tempo; cada recorte soma a
  origem uma única vez. Tags não substituem categorias nem alteram valores,
  saldos, faturas ou a marca de participação nas análises.
- **Marcação**: chips na linha e no detalhe, com seletor múltiplo e criação inline.
  A gravação é um `PUT` integral e idempotente; repetir o conjunto preserva
  vínculos, datas e versão. Tag arquivada pode ser mantida ou removida, mas só
  entra num lançamento após reativação.
- **Filtro e totais**: `tagId` na lista, no resumo e no relatório usa existência
  do vínculo por origem antes de contar, paginar, ratear ou limitar. A série de 12
  meses funciona com apenas a tag selecionada; receitas, exclusões, parcelas por
  vencimento e créditos marcados seguem as regras da F08/F15.
- **Gestão**: Configurações → Categorias inclui ativas e arquivadas, renomeação,
  cor `#RRGGBB`, reativação e exclusão com confirmação. Ativas e arquivadas
  compartilham a unicidade do nome; excluir libera o nome e remove somente os
  vínculos daquela tag.
- **Lote**: `ADD_TAG` e `REMOVE_TAG` reutilizam prévia, apply por item, retry
  parcial e undo de 24 h. Itens já no estado pedido aparecem como no-op; tag
  excluída após a prévia torna a aplicação obsoleta e o undo nunca recria a tag.
- **Privacidade e contrato**: nome cifrado com AAD individual e igualdade por
  HMAC escopado ao titular. Exportação inclui `tags` e `transaction_tags`;
  exclusão da conta remove catálogo e vínculos; rotação AES cobre `tag.name` e a
  troca da chave HMAC exige reindexação documentada. Migração `V037` aditiva, sem
  backfill. OpenAPI e `schema.d.ts` sincronizados.

## F27 — Regras de "conta nos gastos"

- **Uma ação** (`PUT /api/v1/transactions/{id}/analysis`, [ADR-0025](adr/0025-uma-acao-para-nao-contar-nos-gastos.md)):
  `{ counts, ownTransfer? }`. Não contar reutiliza a marca de ignorar (F15); "é
  entre minhas contas" reutiliza a escolha manual de transferência (F13), com ou
  sem contraparte. Voltar a contar desfaz a marca e um reconhecimento
  automático; uma transferência escolhida pelo titular responde
  `409 TRANSFER_CHOICE_CONFIRMED`. `PATCH excludedFromAnalysis`, o filtro
  `excludedFromAnalysis` e `POST /internal-matches` ficam obsoletos até a F35.
- **Motivos**: os nove motivos de exclusão continuam no detalhe (`reasonCode`);
  `reasonGroup` (`NOT_SPENDING`, `PENDING`, `OTHER_CURRENCY`) permite um único
  ícone por grupo.
- **Compras pendentes de cartão contam**: entram no mês do vencimento da fatura,
  no orçamento e no total da fatura, como as efetivadas, e mantêm o status
  `PENDING` para a marca discreta. A efetivação atualiza o mesmo registro e o
  mesmo item de fatura; a troca de id externo é reconciliada pelo `fingerprint`.
  Créditos pendentes e pendentes de conta bancária continuam fora dos totais e
  são os únicos que `pendingCount/pendingIncome/pendingExpenses` ainda resumem.
  "Precisa de atenção" não lista mais transações pendentes.
- **Lista**: sem `status`, lançamentos `SOURCE_REMOVED` não aparecem na lista, na
  contagem, na busca nem no resumo de exclusões; `status=ALL` os inclui.
- **Lançamento manual**: `POST /transactions` aceita `direction` (`IN`, `OUT`,
  `TRANSFER`); `type` continua aceito, inclusive `REFUND` e `CHARGEBACK`.

## F30 — Fatura do banco como verdade no cartão importado

- **Uma fatura por vencimento** ([ADR-0027](adr/0027-uma-fatura-por-vencimento-no-cartao-importado.md)):
  no cartão cuja conexão entrega Bills, a fatura do vencimento é a Bill. A compra
  se vincula a ela pelo mês informado pelo provedor ou pela janela de fechamento
  da Bill, sem ciclo inferido pelo dia do perfil; o pagamento quita a Bill
  anterior. Cartão manual, conexão sem Bills e datas fora de qualquer janela
  seguem o ciclo local. O total exibido é o da Bill (`BillInvoiceIT`).
- **Fusão dos dados existentes**: faturas locais com o mesmo vencimento de uma
  Bill são fundidas (itens, pagamentos, decisões, correspondências e transações
  re-vinculados). Runner `delta.maintenance.invoice-merge.enabled`, simulação por
  padrão (`...dry-run=true`), idempotente, relatório só com contagens; passo a
  passo em `runbooks/fusao-de-faturas.md`. Sem migração de esquema.
- **Visão geral dos cartões** (R13): `GET /cards/overview` expõe `invoiceSummary`
  (`amount`, `dueDate`, `status`), `availableLimit` e `overdueAmount` (só quando
  maior que zero). `usedAmount`, `outstanding`, `invoicedOutstanding`,
  `providerDifference` e os totais agregados equivalentes ficam obsoletos até a F35.
- **Divergência fora da tela**: a diferença entre compras locais e Bill vai para
  log sanitizado; `providerBill` não vem mais na lista de faturas nem na visão
  geral (o detalhe o mantém até a F33). A interface nova do cartão vem na F33.

## F29 — Início v2

- Página `features/dashboard/pages/HomePage.tsx` substitui a anterior em
  `/dashboard`; blocos e regras em [Início](screens.md#início).
- **Mês único**: título, resumo, categorias e barras dos seis meses derivam do
  mesmo mês (`?month=`); `from`/`to`/`period` da URL são ignorados. O chip
  “01/10 a 31/10” com o seletor em dezembro vinha do mock de e2e, que devolvia o
  período fixo; o servidor devolve o período pedido (`ReportingService`).
- Removidos do Início, sem API nova: `DashboardFilters`, `DashboardAnalysisDialog`,
  `DashboardPrimaryChart` (donut e evolução), `MonthResultCard`,
  `MonthHistoryBars`, `CategorySpendList`, `DashboardCurrentPositions`,
  `DashboardOpenInvoices` e `DashboardAttention`. O saldo consolidado volta no
  Patrimônio (F33).

## F35 — Limpeza

Última feature da refatoração de produto e UI. Remove o que as telas novas
substituíram; não cria funcionalidade.

- **Contrato e servidor**: saem as operações que eram `deprecated`
  (`PUT /accounts/{id}/reserved-balance-treatment`, `POST /invoices/{id}/reconcile-provider`,
  `POST /internal-matches`, `GET /investments/contributions`, `PUT /investments/preferences`,
  `GET /budgets/months/{month}/entries`, `GET|PUT /recurring/settings`) e os campos
  `Goal.legacyStatus`, `Account.reservedBalanceTreatment`, `InvestmentReturnSeries.preference`,
  `InvestmentReturnMonth.reference|differencePp`, `CardOverview.totalOutstanding|totalUsed` e
  `CardOverviewItem.usedAmount|outstanding|invoicedOutstanding|providerDifference`.
  O cliente migrou antes (escolha manual de conciliação usa `PUT /transactions/{id}/analysis`;
  o cartão mostra "Fatura do mês" a partir de `invoiceSummary`).
- **Mantido de propósito**: a tabela `investment_preference` (dados preservados; usada na
  rotação de chaves e na exclusão da conta, sem coluna removida); o filtro `excludedFromAnalysis`
  de `/transactions` ("Não contam", sem filtro substituto); `RecurringOccurrence.state`
  (deixou de ser `deprecated`: a agenda ainda depende de `MATCHED`/`SKIPPED`/`UPCOMING`);
  `CardOverviewView`, `AccountView.reservedBalanceTreatment` e `TransactionCorrectionRequest.excludedFromAnalysis`
  como campos internos fora do JSON; `app/legacy-redirects.tsx`; `InvoiceItemDialog`,
  `InvoicePaymentDialog` e `MatchReview` (ainda usados por cartão, contas fixas e recorrências).
- **Telas e componentes removidos**: páginas e componentes sem rota ou sem uso (lista de
  Contas e Cartões antigas, detalhe de fatura, `CardsSection`, `InvoiceProviderComparison`,
  `DashboardMovements`, `CredentialsDialog`, `InvestmentPositionDrawer`, `DataFreshnessBadge`,
  `Progress` e utilitários de donut e de data de análise).
- **Runners de manutenção**: 9 runners históricos removidos (ver
  [operações](operations.md#manutenção-histórica)).
- **Pendências herdadas**: a cobertura técnica de investimentos (`InvestmentCoverage`) ficou
  em Configurações → Instituições → Diagnóstico; `WealthItem.sourceType` inclui
  `RESERVED_BALANCE`; "Entrou" no Início abre o Extrato com `direction=IN`. O botão duplicado
  "Ocultar valores" já não existia no Início (o alternador fica no menu da conta).
- **Simplicidade**: tabela final em `client/e2e/simplicity/baseline/README.md`.
