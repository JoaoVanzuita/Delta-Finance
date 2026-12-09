# Telas — Delta Finance

> Documentação descritiva das telas, componentes e sua relação com as
> funcionalidades. Documenta **o que já existe**; não propõe correções. As
> funcionalidades estão detalhadas em [`features.md`](features.md).

## Composição da aplicação

- **`client/src/app/App.tsx`**: raiz da SPA — `AppProviders` → `RouterProvider`.
- **`client/src/app/providers.tsx`**: único provider global é o
  `QueryClientProvider` (react-query: `retry: 1`, `staleTime: 30s`,
  `refetchOnWindowFocus: false`, `gcTime: 5min`; mutations `retry: 0`).
- **`client/src/app/router.tsx`**: `createBrowserRouter` com rota raiz `/`
  (`RootLayout`) e filhos listados abaixo.
- **`client/src/app/RootLayout.tsx`**: `AppShell` + `SessionExpiryListener` +
  `SessionExpiredBanner` + `<Outlet/>`.
- **`client/src/app/ProtectedRoute.tsx`**: usa `useSession()`; carregando →
  "Carregando sua sessão…"; erro 403 → "Acesso negado"; outro erro → "Tentar
  novamente" (+ `requestId`); sem usuário → redireciona para `/login` com
  `state.from`.
- **`client/src/components/layout/AppShell.tsx`** (feature 026): layout base
  com quatro destinos — Início, Extrato, Planejar e Patrimônio. A partir de
  768 px, lateral fixa com a marca, “Novo” (atalho `N`), os destinos e o avatar
  no rodapé (trilho só de ícones até 1023 px); abaixo disso, barra inferior com
  os quatro destinos e um “+” central elevado que abre o lançamento rápido. O
  cabeçalho não repete o nome da tela e leva o `SyncPill` (e o avatar no
  celular). O menu do avatar reúne tema, “Ocultar valores” (vale em todas as
  telas), Configurações e Sair. Até as telas novas (029–034), Planejar mostra
  as seções Orçamento, Contas fixas e Metas, e Patrimônio mostra Patrimônio,
  Contas e cartões e Investimentos (`PlanningLayout` e `WealthLayout`, em
  `app/section-layouts.tsx`). Configurações reúne Instituições, Categorias e
  regras, Preferências, Privacidade e Conta. O shell também monta o
  `QuickEntryProvider` e o `ValueVisibilityProvider`; consome `?new=1` na rota
  do Início.

### Sessão e expiração

- **`client/src/features/auth/hooks/useSession.ts`**: query `['session']` sobre
  `GET /auth/me`; 401 → usuário `null` + limpeza de cache; `useSessionExpiryListener`
  controla inatividade (30 min) e timeout absoluto (12 h) no cliente e revalida em
  `focus`/`pageshow`/`visibilitychange`.
- **Evento global `delta:unauthenticated`** (`lib/api/client.ts`): disparado em
  401 (somente quando há sessão estabelecida); aciona o banner e limpa a sessão.
- **`SessionExpiredBanner`**: aviso "Sua sessão expirou…" (dispensável).

---

## Rotas de desenvolvimento

### Design system (`/_ds`)

- **Arquivo:** `features/design-system/DesignSystemPage.tsx` · registrada em
  `app/dev-routes.tsx` **somente quando `import.meta.env.DEV`**; não existe no
  build de produção (cai no 404).
- **Propósito:** galeria dos componentes de `components/ui/v2` nos temas claro e
  escuro, com a chave "Ocultar valores". Sem dados reais.
- **Referência:** [ADR-0029](adr/0029-design-system-v2-e-regra-de-cor.md).

## Telas públicas

### Home (`/`)

- **Arquivo:** `app/HomePage.tsx` · acesso público.
- **Propósito:** página de apresentação; título/tagline, links "Entrar"
  (`/login`) e "Criar conta" (`/register`), seção "Módulos disponíveis" e link
  "Abrir dashboard" (`/dashboard`). Estática, sem dados.
- **Componentes:** apenas `Link` e ícone `Check` (lucide-react).
- **Funcionalidades:** nenhuma diretamente; porta de entrada.

### Login (`/login`)

- **Arquivo:** `features/auth/pages/LoginPage.tsx` · público.
- **Propósito:** autenticação. Ao entrar, navega para `state.from ?? '/dashboard'`.
- **Componentes:** `FormErrorSummary`.
- **Formulário** (react-hook-form + Zod `loginSchema`): `username`, `password`
  (obrigatórios). Erros de API mapeiam para campos; mensagem genérica para
  credenciais; `429` → "Muitas tentativas de login…" com retry-after.
- **API:** `useLogin()` → `POST /api/v1/auth/login`.
- **Estados:** resumo de erros + erros inline; botão "Entrando…" enquanto pendente;
  banner de sucesso quando veio de cadastro (`state.registered`).
- **Funcionalidade:** [Identidade, autenticação e sessão](features.md#1-identidade-autenticação-e-sessão).

### Cadastro (`/register`)

- **Arquivo:** `features/auth/pages/RegisterPage.tsx` · público.
- **Propósito:** criar conta; ao concluir navega para `/login` com
  `{registered, username}`.
- **Componentes:** `FormErrorSummary`.
- **Formulário** (Zod `registerSchema`): `username` (3–40) e `password` (≥12).
  `USERNAME_TAKEN` → erro no campo username.
- **API:** `useRegister()` → `POST /api/v1/auth/register`.
- **Estados:** resumo + erros inline; "Criando conta…".
- **Funcionalidade:** [Identidade, autenticação e sessão](features.md#1-identidade-autenticação-e-sessão).

### Página não encontrada (`*`)

- **Arquivo:** `app/NotFoundPage.tsx` · público.
- **Propósito:** 404 com links para `/` e `/login`. Estática.

---

## Dashboard

### Início (`/dashboard`)

- **Arquivo:** `features/dashboard/pages/DashboardPage.tsx` · protegida.
- **Propósito:** o **Início** responde “quanto entrou, saiu e sobrou” no mês
  escolhido e permite comparar seis meses, conferir categorias e ver saldo,
  dívida e atualização sem abrir filtros ou drawers.
- **Hierarquia:** cabeçalho + seletor de mês; `MonthResultCard`; seis meses em
  `MonthHistoryBars`; `CategorySpendList`; `DashboardCurrentPositions`;
  `DashboardFreshnessBadge`; `DashboardAttention` abaixo das categorias. A
  análise detalhada fica em `DashboardAnalysisDialog`, um modal amplo aberto por “Ver análise”.
  Abas de análise, donut e últimas movimentações não ocupam a primeira dobra.
- **Período:** seletor do mês civil de São Paulo. Em “Mais filtros”, é possível
  consultar semana, ano ou intervalo livre e combinar contas, categoria, tipo,
  origem e valor. Remover o chip de período recupera o mês de referência. O
  histórico de seis meses só aparece no modo mensal.
- **Análise detalhada:** `DashboardAnalysisDialog` contém
  `DashboardPrimaryChart` com abas `Evolução`, `Despesas` e `Receitas`; apenas o
  painel ativo é montado. Evolução usa a série legada; despesas/receitas usam
  donut + tabela acessível. A série mensal do Início usa `bucket=MONTH` e não se
  confunde com a evolução antiga. Nenhum total abre detalhe próprio: cada um
  navega para a lista de Transações do mesmo recorte.
- **Componentes:**
  - `MonthResultCard`: veredito em português e Entrou/Saiu/Sobrou do mesmo
    recorte. Distingue sobra, déficit, equilíbrio, vazio comprovado,
    parcialidade e despesas desconhecidas; com a máscara, a frase fica neutra.
  - `MonthHistoryBars`: seis meses em ordem cronológica, com sobra/déficit/
    equilíbrio identificados por texto, símbolo e cor; cada barra é um botão de
    44 px que troca o mês em uma ação.
  - `CategorySpendList`: despesas por categoria em ordem decrescente, com valor
    e barra horizontal. Categoria normal, “Sem categoria” e “Cartão sem
    detalhamento” têm destinos públicos; toda linha é um link para Transações no
    mesmo mês e categoria, inclusive com várias contas (a conta entra no link só
    quando o filtro tem uma).
  - `DashboardCurrentPositions`: saldo atual em contas, dívida atual de cartões,
    `DashboardOpenInvoices` e link para cartões. Em mês passado, os valores
    continuam rotulados como atuais.
  - `DashboardFreshnessBadge`: selo local com ação necessária, conexão atrasada,
    atualização parcial/desconhecida ou atualização recente; o clique abre a
    qualidade da conexão. Substitui a legenda de referência/frescor/cobertura.
  - `DashboardFilters`: período/intervalo visíveis; filtros avançados em `Drawer`;
    chips removíveis; validação de intervalo e faixa de valor.
  - `DashboardAttention`: pendências acionáveis (transações, correspondências
    globais, fatura em até 7 dias/vencida, conexão e falha temporária). Cada item
    tem uma única ação; sem itens, apenas “Tudo em dia”.
  - `visibility/`: `ValueVisibilityProvider`, `MoneyText` e
    `useValueVisibility` mascaram valores em texto, gráficos, barras, tooltips,
    tabelas, drawers, `aria-label` e região viva, com preferência por usuário.
  - `DashboardStates`: skeleton, erro geral, erro parcial, período sem dados,
    filtros sem resultado e ausência de conta elegível.
- **API:** `dashboardApi.summary` → `GET /api/v1/dashboard/summary`;
  `dashboardApi.categories` → `GET /api/v1/dashboard/categories`;
  `dashboardApi.timeseries` → `GET /api/v1/dashboard/timeseries` (aceita
  `bucket=MONTH`); `dashboardApi.entries` → `GET /api/v1/reports/entries`
  (somente a prova de vazio com `limit=1`; o detalhe de um recorte é a lista de
  Transações).
- **Estados:** carregamento com skeleton; erro geral com retry; falhas parciais
  de categorias/histórico/selo sem derrubar o resultado; período vazio com saldo
  preservado; filtros sem resultado com ação de limpar; ausência de contas
  elegíveis; sincronização pendente, ação necessária ou indisponível.
- **Acessibilidade:** um `h1`; seções com `h2`; barras com nome acessível;
  gráficos com resumo e tabela; modal amplo com foco preso, `Escape`, retorno de foco
  e fundo inerte; pontos do gráfico alcançáveis por teclado; cores não são o
  único canal.
- **Funcionalidade:** [Dashboard e relatórios](features.md#13-dashboard-e-relatórios).

---

## Contas

### Contas (`/accounts`)

- **Arquivo:** `features/accounts/pages/AccountsPage.tsx` · protegida.
- **Propósito:** saldos de contas não-crédito, agrupados por instituição, com
  total consolidado apenas de contas ativas em BRL e seção secundária para contas
  inativas ou em outra moeda. O total do hero soma apenas `currentBalance`; saldos
  reservados aparecem como informação separada.
- **Componentes:** `AccountCard` (local) — apelido, tipo, origem, saldo atual,
  total reservado quando houver, referência/data para conta manual, status,
  atualização e links para detalhe e transações. `PageHeader`, `Card`, `Badge`,
  `EmptyState`, `Skeleton`.
- **Organização:** total no hero; grupos por instituição em “Contas em uso”;
  “Outras contas” em disclosure, sem competir com o saldo principal. Contas com
  reserva exibem o badge `Reserva` e a linha “Reservado: …” abaixo do saldo.
- **API:** `accountsApi.accounts` → `GET /api/v1/accounts`.
- **Estados:** skeleton; erro; vazio; aviso de moeda estrangeira; total ausente
  quando não há conta elegível (nunca zero artificial).
- **Funcionalidades:** [Contas](features.md#7-contas-manuais-e-importadas),
  [Cartões](features.md#8-cartões-de-crédito).

### Detalhe da conta (`/accounts/:id`)

- **Arquivo:** `features/accounts/pages/AccountDetailPage.tsx` · protegida.
- **Propósito:** detalhe de conta em abas `Visão geral`, `Movimentações` e
  `Configurações`, preservadas em `?tab=`.
- **Abas:**
  - `Visão geral`: saldo atual e, quando o tratamento efetivo é
    `SEPARATE_ASSET`, “Total com reservas”; seção `Saldos reservados` em uma
    linha informativa com o total agregado, o nome de exibição editável de cada
    reserva, valor, data de referência e aviso de lacuna quando o provedor
    sinaliza reserva sem detalhe; dados da conta; alerta de moeda estrangeira.
    O seletor de tratamento no patrimônio e o disclosure `Evolução mensal da
    reserva` saíram na F21: o tratamento efetivo continua valendo no patrimônio,
    sem decisão do titular.
  - `Movimentações`: últimas 20 transações.
  - `Configurações`: nome de exibição para conta importada ou edição para conta
    manual; em conta importada, marcação do perímetro de investimento
    (`investmentAccount`) com explicação de aportes, aplicações e resgates; origem
    dos dados.
- **API:** `GET /api/v1/accounts/{id}`;
  `GET /api/v1/transactions?accountId=&limit=20`;
  `PUT/DELETE /api/v1/accounts/{id}/display-name`;
  `GET /api/v1/accounts/{id}/reserved-balances`;
  `PUT/DELETE /api/v1/reserved-balances/{id}/display-name`;
  `PUT /api/v1/accounts/{id}/investment`.
- **Contas de cartão:** `/accounts/:id` de um `CREDIT` redireciona para
  `/cards/:id`, preservando a rota antiga.
- **Estados:** skeleton; erro; abas vazias; conta em moeda estrangeira destacada;
  reservas carregando, indisponíveis ou sem detalhe; marcação de investimento
  pendente ou com erro.
- **Funcionalidades:** [Contas](features.md#7-contas-manuais-e-importadas),
  [Cartões](features.md#8-cartões-de-crédito).

### Nova/Editar conta manual (`/accounts/new`, `/accounts/:id/edit`)

- **Arquivo:** `features/accounts/pages/ManualAccountPage.tsx` · protegida.
- **Propósito:** criar ou editar conta manual com divulgação progressiva.
- **Seções:** dados principais (`type`, `alias`, `status` na edição); saldo de
  referência (`referenceBalance`, `referenceDate`); observações recolhidas.
- **Regras:** tipo imutável após criação; conta importada não é editável.
- **API:** `POST /api/v1/accounts`; `PATCH /api/v1/accounts/{id}`.
- **Estados:** saving; mensagem de sucesso; erro preservando os campos.
- **Funcionalidade:** [Contas](features.md#7-contas-manuais-e-importadas).

---

## Cartões

### Cartões (`/cards`)

- **Arquivo:** `features/cards/pages/CardsPage.tsx` · protegida.
- **Propósito:** dívida total em BRL, limite, próximo vencimento e cartões
  individuais com saldo devedor, limite, disponível, utilização e vencimento.
- **Hierarquia:** hero de dívida; resumo sem recalcular utilização agregada;
  cards compactos com a utilização informada por cartão.
- **Multi-moeda:** cartões em outra moeda aparecem na moeda original e não entram
  no total em BRL.
- **Fatura:** “Fatura atual” somente quando `status=OPEN`; fechada/paga aparece
  como “Última fatura”.
- **API:** `GET /api/v1/cards/overview`.
- **Estados:** skeleton; erro; vazio; ciclo não configurado; compras não alocadas;
  fatura vencida.
- **Funcionalidade:** [Cartões](features.md#8-cartões-de-crédito).

### Detalhe do cartão (`/cards/:accountId`)

- **Arquivo:** `features/cards/pages/CardDetailPage.tsx` · protegida.
- **Propósito:** cartão e fatura do mês em uma única página. O mês da URL
  (`?month=AAAA-MM`) é o **mês de vencimento**; sem mês válido, aplica o padrão
  da F09. `?invoiceId=` seleciona um ciclo quando dois vencem no mesmo mês.
- **Cabeçalho e resumo:** nome e proveniência, limite total, utilizado (com
  qualificação de estimativa), disponível e saldo devedor. O seletor mensal é o
  mesmo `MonthStepper` das demais telas.
- **Fatura do mês:** situação, vencimento, total da fatura, total de compras
  (bruto e autoritativo), pago, saldo devedor e crédito aplicado. O item conserva
  a data original da compra, parcelas, sinais e efeitos. A ação de pagamento usa
  o ID da fatura selecionada, mantém a chave de idempotência e relê as consultas.
- **Mês vazio:** mantém cabeçalho e seletor e oferece a fatura disponível mais
  próxima (menor afastamento em meses civis; anterior no empate). A URL só muda
  por ação do titular; sem histórico, orienta a primeira fatura.
- **Ciclos coincidentes:** exibe as referências do mês e grava `invoiceId` na
  URL, limpando destaques e alvo de pagamento anteriores.
- **Compras sem fatura:** seção recolhida com contagens do overview do cartão e
  amostra paginada de movimentos, link para Transações e créditos não alocados.
- **Ajustes:** engrenagem abre uma gaveta com identificação (`DisplayNameEditor`)
  e `CardCycleSettings`. Ciclo oficial completo dispensa as datas; salvar apenas
  o limite conserva a origem. Fechar a gaveta devolve o foco à engrenagem.
- **URLs antigas:** `?tab=transactions` mostra os movimentos do cartão;
  `?tab=settings` abre a gaveta; `?tab=summary` e `?tab=invoices` caem na página
  mensal.
- **API:** `GET /api/v1/accounts/{id}`, `GET /api/v1/cards/overview`,
  `GET /api/v1/cards/{accountId}/invoices/by-month/{month}`,
  `GET /api/v1/transactions?accountId=&limit=100` (sob demanda).
- **Multi-moeda:** todos os valores usam `account.currency`.
- **Funcionalidades:** [Cartões](features.md#8-cartões-de-crédito),
  [Faturas](features.md#11-faturas-de-cartão).

### Faturas do cartão (URL legada)

- **Rota:** `/cards/:accountId/invoices` · adaptador em
  `app/legacy-redirects.tsx`.
- **Propósito:** preservar favoritos e links antigos. Redireciona com `replace`
  para `/cards/:accountId?month=...`, traduzindo `tab=settings` para a gaveta e
  `tab=transactions` para a consulta de movimentos.

---

## Transações

### Transações (`/transactions`)

- **Arquivo:** `features/transactions/pages/TransactionsPage.tsx` · protegida.
- **Propósito:** lista agrupada por data com busca no servidor, seleção múltipla,
  prévia de lote, detalhe e correção.
- **Período:** o seletor muda o mês com uma ação. Em “Mais filtros”, escolha
  intervalo personalizado ou todo o histórico. Remover o chip de período
  recupera o mês de referência. A troca reinicia a página e a seleção.
- **Busca:** lista, resumo e prévia por filtro usam o mesmo recorte. A busca
  espera 300 ms antes de atualizar a URL. Recarregar ou voltar recupera termo,
  filtros e página da entrada. A cobertura informa as limitações do índice.
- **Totais:** região "Totais do filtro" abaixo dos filtros, com Entradas, Saídas
  e Resultado, o que ficou fora por motivo, outra moeda, parcelas de compras
  anteriores, "Últimos 12 meses" quando não há período e "Total parcial" quando a
  busca não cobre tudo. Estados de carregando, erro com "Tentar de novo" e
  recorte grande demais. Respeita a ocultação de valores.
- **Saídas por mês:** com busca, categoria, tag ou "sem categoria", 12 barras
  que aplicam o mês tocado em `month`.
- **Linha:** categoria com ícone/cor determinística, descrição, tipo, conta,
  chips de tag, "Fatura vence dd/MM" nas compras em fatura,
  status técnico quando aplicável, valor alinhado e checkbox de seleção; ações
  secundárias em menu contextual com edição rápida de categoria.
- **Detalhe:** `TransactionDetailDrawer` com a primeira camada em categoria,
  conta, data, valor e observações; conciliação; seletor de tags com criação
  inline; vínculo de reembolso/chargeback, fatura, correção e exclusão de
  lançamento manual. O disclosure `Detalhes técnicos` (“auditoria e suporte”)
  guarda proveniência da categoria, regra/versão/prioridade/condição
  correspondida, aviso de regra alterada desde a classificação, categoria do
  provedor, descrição/valor/moeda de origem, ID externo mascarado (últimos 4),
  histórico de categoria com regra, reversão e `editedFields`; sem nada disso o
  bloco mostra um estado vazio explícito. Erro do detalhe é explícito e permite
  tentar novamente.
- **Correção de categoria:** `CategoryQuickEdit` oferece criar a regra depois de
  salvar, com o trecho da descrição preenchido e o efeito explicado; a oferta
  some em transferência, pagamento de fatura, categoria limpa e regra
  equivalente.
- **Lote:** `BatchToolbar` (rótulo “Aplicar categoria”) + `BatchPreviewDialog`.
  Até 50 lançamentos sem sobrescrever correção manual o lote é aplicado direto,
  com aviso, resultado por transação, “Repetir o que falhou” e “Desfazer” dentro
  das 24 h do servidor; acima disso, ou quando há override, a prévia continua
  obrigatória com conjunto exato, critério de semelhança/campos afetados,
  protegidos, moedas e cobertura parcial quando houver termo.
- **API:** `GET /api/v1/transactions` (cursor, limite 50, `total`/`coverage`),
  `GET /api/v1/transactions/summary` (totais e série do filtro),
  `GET /api/v1/transactions/{id}`, `GET /api/v1/transactions/{id}/category-history`,
  `PATCH`/`DELETE`, `POST /api/v1/transactions/category-batches/preview`,
  `GET .../{id}`, `GET .../{id}/items`, `POST .../{id}/apply` e `POST .../{id}/undo`.
- **Estados:** skeleton; erro; sem transações; busca sem resultado; busca parcial;
  índice indisponível; filtros sem resultado; carregar mais.
- **Regras:** link para `/categories/rules` a partir de Categorias, sem novo
  destino no menu.
- **Funcionalidade:** [Transações](features.md#9-transações-e-lançamentos-manuais).

### Lançamento rápido (drawer global)

- **Arquivos:** `features/transactions/components/QuickEntryProvider.tsx`,
  `QuickEntryButton.tsx`, `QuickEntryDrawer.tsx` e `ManualEntryFields.tsx`.
- **Propósito:** registrar despesa, receita ou transferência sobre a tela
  atual, sem navegar, inclusive a partir dos quatro destinos autenticados.
- **Acionadores:** “+” central elevado da barra inferior abaixo de 768 px,
  “Novo” na lateral a partir de 768 px e tecla `N` fora de campos/overlays. O atalho pode ser desligado em
  Configurações → Preferências.
- **Fluxo:** tipo (Despesa padrão), conta ativa do titular, valor decimal não
  nulo, descrição, categoria opcional em branco e data de hoje de São Paulo
  editável. Transferência exige destino próprio, ativo, distinto e da mesma
  moeda; campos incompatíveis somem. Origem/destino importados exibem aviso de
  que o saldo do banco não é ajustado.
- **Intenção:** corpo e `Idempotency-Key` congelados em memória; falha de
  transporte oferece “Repetir envio” com o mesmo par, enquanto erro definitivo
  permite corrigir com nova chave. Após sucesso, uma compra idêntica é um novo
  lançamento. Duplo toque e envio concorrente ficam bloqueados.
- **Mais opções:** abre o `ManualEntryForm` completo no mesmo drawer, com os
  campos compatíveis preenchidos, sem segundo diálogo; `/transactions/new`
  continua acessível diretamente.
- **Preferência:** a origem do último sucesso (rápido ou completo) é gravada
  por titular apenas como UUID e revalidada entre contas ativas. Cancelar ou
  falhar em outra conta preserva a última seleção confirmada.
- **PWA:** o manifesto (`/manifest.webmanifest`), os ícones 192/512/maskable e
  o `/sw.js` ficam no build. O atalho “Novo lançamento” aponta para
  `/dashboard?new=1`; a intenção é consumida uma vez com `replace`. O worker
  guarda apenas a lista pública do build, nunca API, POST ou consultas, e o
  logout apaga todos os caches do shell.

### Novo lançamento manual (`/transactions/new`)

- **Arquivo:** `features/transactions/pages/ManualEntryPage.tsx` · protegida.
- **Propósito:** wrapper do formulário de novo lançamento manual.
- **Componentes:** `ManualEntryForm`.
- **Fluxo:** tipo primeiro; resumo do efeito (entrada/saída/transferência);
  conta, valor, data, descrição e categoria; campos condicionais para
  transferência, reembolso/chargeback e ajuste; observações recolhidas.
- **API:** `POST /api/v1/transactions` com `Idempotency-Key` no cliente; repetir
  após falha de transporte conserva o par chave/corpo até o sucesso.
- **Estados:** validação antes do envio; erro preservando dados; sucesso.
- **Continuidade:** aceita o rascunho em memória do lançamento rápido e grava a
  conta de origem na preferência local do titular após o sucesso.
- **Conta importada:** aviso explícito de que o lançamento entra no histórico e
  nos relatórios, mas não ajusta o saldo atual informado pelo provedor.
- **Funcionalidade:** [Transações](features.md#9-transações-e-lançamentos-manuais).

---

## Categorias

### Categorias (`/categories`)

- **Arquivo:** `features/categories/pages/CategoriesPage.tsx` · protegida.
- **Propósito:** gerenciar categorias predefinidas e personalizadas, agrupadas
  por tipo e com busca local.
- **Identidade:** `CategoryIcon` + cores determinísticas por `predefinedKey`/nome
  canônico ou hash estável do `id` para personalizadas; fallback `Tag`.
- **Taxonomia:** importações usam `CategoryTaxonomy`; nomes conhecidos são
  consolidados e nomes desconhecidos vão para “Outros”. A lista local foi
  reduzida de 47 para 16 categorias canônicas após o backfill (incluindo
  Rendimentos de investimentos, Aplicações, Resgates e Transferências externas).
  `Transferências` representa movimentos internos; `Transferências externas`
  representa TED/PIX/DOC com terceiros e entra em receitas ou despesas conforme
  a direção. Descrições que nomeiam conta própria (por exemplo, “conta
  investimento” ou “mesma titularidade”) prevalecem sobre o rótulo genérico e
  permanecem como transferência interna, inclusive em dados importados antes
  dessa regra. `Aplicações` e `Resgates` são movimentos patrimoniais (aplicação e venda de
  ativo), ficam no grupo de transferências e não entram em receitas/despesas.
  O conceito de **aporte** continua no relatório de investimentos.
- **Formulários:** criação/edição em dialog (`name`, `kind`); desativação em
  dialog com reatribuição (`reassignTo`) e explicação do impacto.
- **Tags:** seção própria lista ativas e arquivadas, com criação/edição, cor,
  arquivamento, reativação e exclusão confirmada. O nome é único no catálogo do
  titular; a exclusão remove os vínculos e libera o nome.
- **API:** `GET/POST /api/v1/categories`, `PATCH/DELETE /api/v1/categories/{id}`,
  `GET/POST /api/v1/tags` e `PATCH/DELETE /api/v1/tags/{id}`.
- **Estados:** loading; erro; vazio; busca sem resultado; mensagens por dialog.
- **Funcionalidade:** [Categorias](features.md#10-categorias) e
  [Tags](features.md#f16--tags-em-transações).

---

## Confirmar transferências

### Confirmação na transação (`/transactions?toConfirm=true`)

- **Arquivo:** `features/transactions/pages/TransactionsPage.tsx` e
  `TransactionDetailDrawer.tsx` · protegida.
- **Propósito:** encontrar dúvidas no próprio recorte de Transações, comparar
  contrapartes e decidir no detalhe. O chip “A confirmar (N)” usa
  `toConfirmCount` antes da paginação.
- **Rótulos:** “Entre suas contas”, “Pagamento de fatura”, “Conta fixa”,
  “Automática” e “Sua escolha”. Nenhuma pontuação ou critério técnico aparece.
- **Ações:** “Não é” desfaz AUTO; confirmar/rejeitar sugestões; “É transferência
  minha” compara contrapartes reais ou aplica a categoria Transferências para
  carteira não conectada.
- **API:** `GET /api/v1/transactions?toConfirm=true`,
  `GET /api/v1/transactions/{id}/transfer-candidates`,
  `POST /api/v1/internal-matches`, `POST /api/v1/internal-matches/{id}/undo`.
- **Compatibilidade:** `/reconciliation` redireciona com `replace` para
  `/transactions?toConfirm=true`, preservando favoritos e o botão voltar.
- **Estados:** skeleton; erro de leitura com reconsulta; conflito; vazio “Tudo em
  dia”; ação em andamento; foco devolvido ao fechar.
- **Funcionalidade:** [Reconciliação](features.md#12-reconciliação-de-movimentos-internos).

---

## Faturas

### Detalhe da fatura (`/invoices/:id`)

- **Arquivo:** `features/invoices/pages/InvoiceDetailPage.tsx` · protegida;
  a rota `/invoices/:id` resolve o detalhe autorizado e redireciona com `replace`
  para `/cards/:accountId?month=<vencimento>&invoiceId=<id>`, preservando
  `itemId`, `paymentId` e `returnTo` interno de `/budgets`. 404 não redireciona
  para cartão arbitrário; falha transitória permite repetir.
- **Propósito:** detalhe de uma fatura — status, total oficial do provedor
  quando houver, compras pendentes, itens e pagamentos.
- **Hierarquia:** `PageHeader` fornece o único `h1` (“Detalhe da fatura” ou
  “Fatura paga”); `InvoiceStatus` usa `h2` para o ciclo e os totais.
- **Itens:** compras/encargos e créditos/estornos com sinal coerente com
  `reportingEffect`; crédito reduz a fatura e não é exibido como despesa.
- **Pagamentos:** `InvoicePaymentDialog` mostra fatura, saldo devedor, valor,
  conta de origem, data e crédito excedente. A seleção exclui contas inativas,
  cartões de crédito e moeda diferente da fatura; o servidor repete a validação
  em `InvoicePaymentService`.
- **API:** `GET /api/v1/invoices/{id}`, `GET /api/v1/accounts`,
  `GET /api/v1/transactions?accountId=&limit=200`,
  `DELETE /api/v1/invoice-items/{id}`,
  `GET /api/v1/invoice-items/{id}/corrections`.
- **Estados:** loading; erro; fatura paga sem ações; itens/pagamentos vazios;
  histórico incompleto; Bill divergente.
- **Funcionalidade:** [Faturas](features.md#11-faturas-de-cartão).

### Componentes de faturas

- **`CardCycleSettings`**: configura fechamento/vencimento/limite na moeda do
  cartão. Usa `PUT /api/v1/cards/{accountId}/profile`.
- **`InvoiceItemDialog`**: adiciona/edita item manual ou vínculo de transação.
- **`InvoicePaymentDialog`**: registra pagamento total/parcial em conta ativa e
  compatível; excedente vira crédito.
- **`InvoiceStatus`**: status, ajustes, totais, progresso e crédito acumulado.
  Quando a fatura vem do provedor, o total é o do banco (`totalSource`) e a
  diferença para a soma dos itens locais aparece como informação; não há mais
  diálogo de conciliação com a Bill.

---

## Configurações

As áreas administrativas compartilham `SettingsLayout`
(`features/settings/pages/SettingsLayout.tsx`) e a navegação secundária
`SettingsNav`. `/settings` é o índice com cinco seções ancoradas — Instituições,
Categorias e regras, Preferências, Privacidade e Conta —, reutilizando os
formulários de cada área. As URLs antigas continuam disponíveis e abrem a mesma
seção em seu contexto:

- `/settings/preferences`
- `/settings/integration` (e `/settings/integration/connect`)
- `/settings/privacy`
- `/categories` (e `/categories/rules`)
- `/account`

O avatar no topo abre `/settings` e indica o contexto administrativo em
subrotas. A navegação global não inclui Configurações.

### Preferências (`/settings/preferences`)

- **Arquivo:** `features/settings/pages/PreferencesPage.tsx` · protegida.
- **Propósito:** escolher tema (Sistema, Claro, Escuro), com pré-visualização;
  ligar/desligar o atalho `N` do lançamento rápido. Não há escolha de cor
  principal (removida na feature 025).
- **Persistência:** apenas `theme` em `localStorage`, namespaced por
  usuário (`delta.prefs.<userId>`; `guest` antes da sessão), e a preferência
  booleana do atalho em `delta.quick-entry.shortcut-disabled.<userId>`. Nenhum
  dado financeiro, credencial ou identificador adicional é gravado. Não há
  sincronização entre dispositivos.
- **Componentes:** `useTheme`, `Card`, `Button`, `Badge`, `Progress`.
- **Estados:** tema resolvido exibido; prévia com valores explicitamente
  ilustrativos; contraste preservado nos dois temas.
- **Funcionalidade:** [Fundações transversais](features.md#19-fundações-transversais-cross-cutting).

### Integração (`/settings/integration`)

- **Arquivo:** `features/integration/pages/IntegrationSetupPage.tsx` · protegida.
- **Propósito:** acompanhar o estado da integração, gerenciar conexões, consultar
  o histórico e configurar credenciais do Meu Pluggy.
- **Hierarquia:** estado geral e sincronização; conexões; adicionar conexão;
  credenciais/limites em seção própria.
- **Componentes:** `SyncStatusPanel`, `ConnectionsList`, `ConnectionQualityDrawer`,
  `ConnectionForm`, `ConnectionLimitNotice`, `CredentialsDialog`, `SecretField`.
- **Formulários:** credenciais em dialog (`clientId`, `clientSecret` write-only)
  com "Salvar credenciais" e "Validar sem salvar"; adição de conexão (`itemId`);
  atualização de autorização na própria conexão.
- **API:** `GET /api/v1/integrations/pluggy`, `GET /api/v1/connections`,
  `GET /api/v1/connections/{id}/quality`, `GET /api/v1/sync/status`,
  `GET /api/v1/sync/runs`, `PUT /api/v1/integrations/pluggy`,
  `POST /api/v1/integrations/pluggy/validate`.
- **Estados:** configuração incompleta, conectado, sincronizando, sincronizada,
  provedor atualizado/possivelmente desatualizado, frescor desconhecido,
  importação pendente/parcial, erro temporário, ação necessária, sem dados,
  cobertura completa/parcial/desconhecida; erros de carregamento; histórico vazio.
- **Funcionalidades:** [Integração](features.md#4-integração-meu-pluggy),
  [Conexões](features.md#5-conexões-itens-e-importação-de-dados-bancários),
  [Sincronização](features.md#6-sincronização-programada-e-recuperação).

### Componentes de integração

- **`CredentialsDialog`**: formulário de credenciais em dialog acessível; limpa o
  segredo após envio e mantém os valores quando a API falha.
- **`ConnectionForm`**: adiciona `itemId`. Usa `POST /api/v1/connections`.
- **`ConnectionLimitNotice`**: "X de Y conexões configuradas" + aviso ao atingir.
- **`ConnectionsList`**: cards com instituição, status, as três referências
  temporais (sincronização no provedor, consulta do Delta e importação local),
  contas, consentimento e resumo de cobertura. Ações seguras ("Verificar dados
  disponíveis", "Atualizar autorização", renomear) ficam separadas da remoção; o
  dialog de remoção distingue desativar (preserva histórico) de excluir dados
  importados. Cada conexão também define o tratamento padrão de saldos reservados
  herdado pelas contas (`UNKNOWN`, `INCLUDED_IN_BALANCE`, `SEPARATE_ASSET`) via
  `PUT /api/v1/connections/{id}/reserved-balance-treatment`. "Verificar dados
  disponíveis" não solicita atualização imediata à instituição.
- **`ConnectionQualityDrawer`**: detalhe sob demanda com estado/motivo/ação,
  timestamps primários, timestamps de cobertura em disclosure técnico, tabela de
  produtos (contas, cartões, transações e investimentos), contagens, origem,
  importação local e erro. Não usa zero quando a cobertura é desconhecida.
- **`SecretField`**: campo de senha write-only (nunca hidratado; sem localStorage).
- **`SyncStatusPanel`**: estado geral a partir de todas as conexões, última
  tentativa, última bem-sucedida, fila, ações necessárias, falhas temporárias e
  histórico paginado. Códigos de diagnóstico ficam em disclosure secundário.

---

## Investimentos

### Investimentos (`/investments`)

- **Arquivo:** `features/investments/pages/InvestmentsPage.tsx` · protegida.
- **Propósito:** acompanhar o rendimento e as posições importadas do provedor em
  quatro abas preservadas em `?tab=`: `Rendimento` (padrão), `Resumo`, `Posições`
  e `Proventos`. O mês civil é preservado em `?month=` e compartilhado com
  Patrimônio. `?tab=contributions` da aba Aportes, removida na F21, cai em
  `Rendimento`.
- **Rendimento:** resumo do mês com ganho, taxa, referência pessoal e diferença
  em p.p.; aplicado líquido, proventos, valorização e acumulado; filtro de classe;
  barras mensais com tabela acessível equivalente; motivos de cobertura por mês;
  formulário para salvar rótulo e taxa mensal; cobertura e frescor por conexão.
  Mês em curso indica “até hoje” e a data de corte. A máscara de valores cobre o
  resumo, o gráfico, a tabela e as descrições acessíveis.
- **Resumo:** valor atual em destaque; proventos dos últimos 12 meses e posições
  não disponíveis; posições ativas/encerradas/indisponíveis; alocação em donut por
  classe, com detalhe das posições ao clicar na categoria; evolução mensal do valor
  investido por classe; cobertura da importação por conexão. Resultado do
  provedor e estimativa ficam no drawer da posição.
- **Dados compartilhados:** `overview.coverage` é apresentado com estados
  `AVAILABLE`, `NOT_SHARED`, `PENDING_AUTHORIZATION`, `UNKNOWN` e `ERROR`.
  Ausência de posição não é tratada como saldo zero.
- **Posições:** busca local por nome/código/ISIN, filtros de situação e classe,
  cards compactos e carregamento progressivo. Detalhes e edição em drawer.
- **Proventos:** total do período, gráfico mensal, agrupamento por ativo, lista de
  lançamentos e cadastro/edição manual em drawer. Cada item indica a origem
  “Instituição”, “Manual” ou “Conta de investimento”. O item de conta é somente
  leitura e oferece “Abrir lançamento”; em Transações, “Voltar para
  Investimentos” retorna à aba. Um manual próximo de um crédito de conta recebe o
  selo “Possível duplicidade”, e o formulário avisa sem bloquear. A aba não tem
  filtro de período; sem proventos, informa o intervalo consultado. O crédito de
  conta que corresponde a um registro da instituição ou manual é exibido uma vez
  só ([regra](../specs/010-proventos-conta-investimento/spec.md)).
- **API:** `GET /api/v1/investments/overview`,
  `GET /api/v1/investments/holdings`, `GET /api/v1/investments/history`,
  `GET /api/v1/investments/income`,
  `GET /api/v1/investments/returns?from&to&assetClass`,
  `PUT /api/v1/investments/preferences`,
  `GET /api/v1/investments/perimeter-suggestions`,
  `PATCH /api/v1/investments/holdings/{id}/cost-basis`,
  `PATCH /api/v1/investments/holdings/{id}/asset-class`,
  `POST/PATCH/DELETE /api/v1/investments/income`.
- **Estados:** skeleton; erro geral; erro por aba; sem posições; sem proventos;
  cobertura indisponível; perímetro não configurado; referência antiga.
- **Funcionalidade:** [Investimentos](features.md#14-investimentos).

### Componentes de investimentos

- **`InvestmentSummary`**: valor atual, proventos e posições não disponíveis.
  Resultado do provedor e estimativa aparecem no detalhe da posição.
- **`InvestmentReturnSection`**: resumo do mês, decomposição, referência pessoal,
  série mensal em barras, tabela acessível, acumulado e cobertura por motivo.
- **`InvestmentPerimeterSuggestions`**: pergunta contextual com as contas
  candidatas da conexão, confirmação explícita e nova tentativa em caso de falha.
- **`InvestmentAllocation`**: donut por classe com total no centro, legenda
  interativa e tabela acessível; percentuais vêm do backend. Cada classe abre o
  `InvestmentClassDrawer` com as posições que compõem a fatia.
- **`InvestmentClassDrawer`**: detalhe da classe com valor, participação,
  posições ativas e acesso ao `InvestmentHoldingDrawer`.
- **`InvestmentCoverage`**: cobertura e recursos por conexão, sem inventar dados.
- **`InvestmentHoldings`** e **`InvestmentHoldingDrawer`**: cards compactos e
  detalhes do provedor, resultado estimado e configuração de custo/classificação.
- **`InvestmentIncomeChart`** e **`InvestmentIncomeSection`**: gráfico mensal,
  agrupamento por ativo, lista e ações (abrir lançamento ou editar manual).
- **`InvestmentIncomeForm`**: provento manual em drawer, vinculado a uma posição,
  com aviso quando já há crédito de conta próximo da data.

---

## Patrimônio

### Patrimônio (`/wealth`)

- **Arquivo:** `features/wealth/pages/WealthPage.tsx` · protegida.
- **Propósito:** patrimônio líquido, ativos brutos, passivos, composição por
  fonte e itens manuais.
- **Hierarquia:** patrimônio líquido em destaque; ativos e passivos separados;
  composição com gráficos por fonte; itens fora do cálculo com motivo.
- **Regras:** cartões aparecem como passivos; itens excluídos não entram nos
  totais; nenhuma soma entre moedas. Saldos reservados aparecem como fonte
  `Saldo reservado` apenas quando o tratamento efetivo é `SEPARATE_ASSET`; com
  `INCLUDED_IN_BALANCE` ficam só no detalhamento do saldo e com `UNKNOWN` não
  somam. Reserva sem detalhe vira lacuna explícita, não zero.
- **Composição:** ativos por fonte (conta, saldo reservado, investimento, ativo
  manual) e passivos por fonte (cartão, passivo manual), com tabela acessível e
  itens fora do cálculo com o motivo.
- **Evolução:** gráfico mensal de ativos, passivos e patrimônio líquido, com
  tabela acessível e sem coluna de detalhe: o registro não abre drawer. A série é
  produzida pelo fechamento mensal, sem ação de registrar posição; mês sem
  registro aparece como ausência com o último registro conhecido, nunca como
  zero. Histórico começa no primeiro snapshot real; meses anteriores não são
  reconstruídos.
- **Itens manuais:** listados por natureza, com criação/edição em drawer e
  exclusão com confirmação explícita.
- **API:** `GET /api/v1/wealth/overview`, `GET /api/v1/wealth/history`,
  `GET /api/v1/wealth/manual-items`,
  `POST/PATCH/DELETE /api/v1/wealth/manual-items[/{id}]`.
- **Estados:** skeleton; erro; sem dados (`Sem dados suficientes`, não zero);
  `COMPLETE`/`PARTIAL`/`ESTIMATED`; série vazia (“o primeiro registro é criado no
  próximo fechamento mensal”); item manual vazio.
- **Funcionalidade:** [Patrimônio](features.md#15-patrimônio).

---

## Metas

### Metas (`/goals`)

- **Arquivo:** `features/goals/pages/GoalsPage.tsx` · protegida.
- **Propósito:** listar metas com fonte, prazo, valores e status; detalhes e ações
  em drawer; criação/edição em drawer com quatro campos lógicos.
- **Cards:** nome, fonte e prazo, status, qualidade, barra de progresso, alvo,
  guardado, restante e parcela mensal quando houver prazo vigente. Avisos discretos
  para saldo negativo, indisponibilidade e conversão pendente.
- **Detalhe:** fonte, qualidade e data de referência, guardado, alvo, falta,
  parcela mensal, quantia manual, aviso de conversão com “Entendi” e tabela mensal
  da fonte (mês, captura, referência e valor), com lacunas explícitas. Meta manual
  explica a ausência de série patrimonial. A máscara de valores cobre cards,
  detalhe, tabela e textos acessíveis.
- **Formulário:** nome, valor-alvo, data-alvo e fonte. O seletor reúne contas de
  saldo ativas em BRL, posições elegíveis e “Valor manual”; a quantia aparece
  apenas na variante manual. Conflito de fonte em uso retorna alerta acessível.
- **Ações:** editar, pausar, reativar, arquivar, excluir com confirmação e
  reconhecer alteração. A URL e a navegação de Planejamento permanecem as mesmas.
- **API:** `GET /api/v1/goals`, `POST /api/v1/goals`, `PATCH /api/v1/goals/{id}`,
  `POST /api/v1/goals/{id}/status`, `DELETE /api/v1/goals/{id}`,
  `GET /api/v1/goals/{id}/progress` e
  `PUT /api/v1/goals/{id}/migration-notice/acknowledgement`.
- **Estados:** skeleton; erro; vazio; todos os status; qualidade indisponível;
  valor desatualizado; congelado; série vazia ou com lacunas; erro de formulário.
- **Funcionalidade:** [Metas](features.md#16-metas).

---

## Orçamento

### Orçamento (`/budgets`)

- **Arquivo:** `features/budgets/pages/BudgetsPage.tsx` · protegida.
- **Propósito:** acompanhar o gasto do mês e definir/editar o limite do mês
  inteiro ou de uma categoria. A composição do recorte é a lista de Transações,
  aberta por link — o Orçamento não mantém drawer próprio.
- **Hierarquia:** seletor de mês; resumo “Mês inteiro” com gasto, limite,
  restante e percentual; lista de categorias com limite, gasto ou exclusões.
  O limite geral é independente da soma dos individuais.
- **Período:** o seletor compartilha o mês com as outras telas. Ao trocar, fecha
  o editor; os links de composição e de exclusões levam o mês escolhido.
- **Estados:** carregando (“Carregando orçamento…”); erro com retry; vazio com
  uma CTA; COMPLETE com zero conhecido; PARTIAL com “Dados parciais” uma vez e
  “Detalhes”; UNKNOWN preserva o limite e omite métricas de gasto.
- **Editor:** “Definir limite”/“Editar limite”, alvo e mês no contexto, campo
  “Valor em reais”, `Budget-Precondition` de criação ou token observado,
  mensagens de validação, conflito e falha, foco e Escape.
- **Composição:** `Ver lançamentos` abre a lista de Transações com o mês e a
  categoria; `N lançamentos fora do gasto` abre a mesma lista com
  `excludedFromAnalysis=true`. Sinais +/−, “Valor recebido”, “Aplicado ao gasto”
  e “Excedente” continuam no lançamento.
- **API:** `GET /api/v1/budgets/months/{month}`, `.../limits`,
  `PUT/DELETE .../limits/general`, `PUT/DELETE .../limits/categories/{id}`.
  Cabeçalho `Budget-Precondition` na escrita.
- **Funcionalidade:** [Orçamento mensal por categoria](features.md#17-orçamento-mensal-por-categoria).

---

## Contas fixas

### Contas fixas (`/recurring`)

- O seletor no cabeçalho aplica a mesma janela inclusiva à agenda e ao resumo.
  Ao trocar de mês, a agenda preserva os filtros de conta e categoria.

## Privacidade e Conta

### Privacidade (`/settings/privacy`)

- **Arquivo:** `features/privacy/pages/PrivacySettingsPage.tsx` · protegida.
- **Propósito:** exportação de dados, desconexão da integração (com opção de
  excluir dados importados) e exclusão de conta.
- **Hierarquia:** exportação; desconexão; exclusão em superfície de perigo com
  resumo das consequências antes da confirmação.
- **Formulários/diálogos:**
  - Exportação: botão (baixa `delta-finance-export.zip`).
  - Desconexão: checkbox `deleteImportedData` + diálogo de confirmação.
  - Exclusão: resumo de retenção + `password` (obrigatório), `confirmation`
    (= `EXCLUIR`) e `policyAcknowledged` (obrigatório).
- **API:** `GET /api/v1/integrations/pluggy`,
  `DELETE /api/v1/integrations/pluggy?deleteImportedData=`,
  `POST /api/v1/me/delete`, `GET /api/v1/me/export` (download).
- **Estados:** exportando; sucesso/erro de exportação; carregamento/erro da
  integração; sucesso/erro de desconexão; erro de exclusão. Após exclusão:
  limpa sessão e navega para `/login` com `{accountDeleted:true}`.
- **Funcionalidade:** [Privacidade e ciclo de vida](features.md#18-privacidade-e-ciclo-de-vida).

### Conta (configurações) (`/account`)

- **Arquivo:** `features/auth/pages/AccountSettingsPage.tsx` · protegida.
- **Propósito:** exibir identidade (username, data de criação), alterar senha e
  sair.
- **Componentes:** `PageHeader`, `Card`, `SectionHeader`, `Field`, `Input`,
  `Button`, `Alert`, `FormErrorSummary`.
- **Formulário** (Zod `passwordChangeSchema`): `currentPassword`, `newPassword`,
  `confirmNewPassword` (confirmação de igualdade). Logout como ação.
- **API:** `PUT /api/v1/auth/password`; `POST /api/v1/auth/logout`;
  `GET /api/v1/auth/me`.
- **Estados:** "Senha alterada. As outras sessões foram encerradas."; erros;
  identidade com "—" quando ausente. Não há promessa de recuperação de senha
  automatizada.
- **Funcionalidade:** [Identidade, autenticação e sessão](features.md#1-identidade-autenticação-e-sessão).

---

## Componente compartilhado

- **`components/DisplayNameEditor.tsx`**: edição inline de nome de exibição
  (renomear/restaurar nome original do provedor). Props: `currentName`,
  `originalName`, `customized`, `disabled`, `onRename`, `onReset`. Valida vazio e
  > 120; mensagens "Nome de exibição atualizado." / "Nome original restaurado.".
  > Usado em Detalhe da conta, Detalhe do cartão, `ConnectionsList` e nos saldos
  > reservados.

---

## Mapa telas ↔ funcionalidades

Os cinco destinos do produto — quatro de rotina e Configurações no avatar — e as
abas que cada um reúne. Toda rota listada aqui existe em `app/router.tsx`; os
endereços marcados como **adaptador** não têm tela própria e apenas resolvem para
o destino atual.

### Destinos do menu

| Destino       | Rota       | Abas e telas                                                                  | Funcionalidades                      |
| ------------- | ---------- | ----------------------------------------------------------------------------- | ------------------------------------ |
| Início        | `/dashboard` | Início, com a gaveta “Ver análise” (evolução e categorias)                    | Início e relatórios                  |
| Extrato       | `/transactions` | Lista, busca, filtros, “A confirmar” e lançamento rápido                  | Transações; Reconciliação; Ignorar nas análises; Tags |
| Planejar      | `/budgets` | Seções Orçamento, Contas fixas (`/recurring`) e Metas (`/goals`)              | Orçamento mensal por categoria; Recorrência; Metas |
| Patrimônio    | `/wealth` | Seções Patrimônio, Contas e cartões (`/accounts`, com o cartão abrindo em uma página mensal) e Investimentos (`/investments`) | Patrimônio; Contas; Cartões; Faturas; Investimentos |
| Configurações | `/settings` | Instituições, Categorias e regras, Preferências, Privacidade e Conta, em âncoras | Índice das cinco seções administrativas |

### Telas com endereço próprio

| Tela (rota)                                                | Destino       | Funcionalidade(s) principal(is)        |
| ---------------------------------------------------------- | ------------- | -------------------------------------- |
| Home (`/`)                                                 | —             | Apresentação                           |
| Login (`/login`)                                           | —             | Identidade e sessão                    |
| Cadastro (`/register`)                                     | —             | Identidade e sessão                    |
| Detalhe da conta (`/accounts/:id`)                         | Patrimônio    | Contas                                 |
| Nova/Editar conta (`/accounts/new`, `/accounts/:id/edit`)   | Patrimônio    | Contas                                 |
| Detalhe do cartão (`/cards/:accountId`)                    | Patrimônio    | Cartões; Faturas                       |
| Novo lançamento (`/transactions/new`)                      | Extrato       | Transações                             |
| Contas fixas (`/recurring`)                                | Planejar      | Recorrência                            |
| Metas (`/goals`)                                           | Planejar      | Metas                                  |
| Patrimônio (`/wealth`)                                     | Patrimônio    | Patrimônio                             |
| Preferências (`/settings/preferences`)                     | Configurações | Tema e persistência local              |
| Instituições (`/settings/integration`)                     | Configurações | Integração; Conexões; Sincronização    |
| Conectar instituição (`/settings/integration/connect`)     | Configurações | Integração; Conexões                   |
| Categorias (`/categories`) e regras (`/categories/rules`)   | Configurações | Categorias                             |
| Privacidade (`/settings/privacy`)                          | Configurações | Privacidade e ciclo de vida            |
| Conta (`/account`)                                         | Configurações | Identidade e sessão                    |
| Página não encontrada (`*`)                                | —             | —                                      |

### Endereços antigos mantidos por adaptador

| Endereço                                    | Resolve para                                                    |
| ------------------------------------------- | --------------------------------------------------------------- |
| `/reconciliation`                           | `/transactions?toConfirm=true`                                  |
| `/cards`                                    | `/accounts#cartoes`, preservando a busca                        |
| `/cards/:accountId/invoices`                | `/cards/:accountId?month=...`, preservando `tab`                |
| `/invoices/:id`                             | `/cards/:accountId?month=<vencimento>&invoiceId=...`, preservando `itemId`, `paymentId` e `returnTo` de `/budgets` |

## F02 — Instituições conectadas

| Tela/estado                 | Rota                                       | Descrição                                                                                                                                           |
| --------------------------- | ------------------------------------------ | --------------------------------------------------------------------------------------------------------------------------------------------------- |
| Instituições conectadas     | `/settings/integration`                    | CTA “Conectar instituição”, banner `?connected=1`, resumo do resultado, lista de conexões, limite do conector e configuração Meu Pluggy recolhível. |
| Resultado pendente          | `/settings/integration?connected=1`        | Importação inicial em andamento; contagens “em andamento”, sem zero artificial.                                                                     |
| Resultado concluído/parcial | idem                                       | Contagens separadas, cobertura por produto e timestamps distintos.                                                                                  |
| Wizard — introdução         | `/settings/integration/connect?step=intro` | Explica Meu Pluggy, leitura autorizada, ausência de pagamentos, cadência do provedor e necessidade do código.                                       |
| Wizard — credenciais        | `?step=credentials`                        | Seção avançada com Client ID, Client Secret write-only e validação antes de salvar.                                                                 |
| Wizard — código             | `?step=code`                               | Campo “Código da conexão” (ajuda “também chamado de Item ID”), exemplo, colagem, limite e erro acessível.                                           |
| Remoção                     | diálogo na página central                  | “Desativar e manter dados” (seguro) e “Excluir conexão e dados” (confirmação deliberada), com consequências explícitas.                             |
| Dashboard vazio             | `/dashboard`                               | “Comece conectando uma instituição” somente sem conexões e sem dados.                                                                               |
| Navegação                   | Configurações                              | Rótulo curto “Instituições” mantendo `/settings/integration`.                                                                                       |

Os dados fictícios dos testes (`client/e2e/mocks/`) não contêm Item ID integral,
Client Secret, API Key, PII ou valor financeiro real.

## F15 — Ignorar nas análises

| Tela/estado            | Rota                          | Descrição                                                                                                 |
| ---------------------- | ----------------------------- | --------------------------------------------------------------------------------------------------------- |
| Linha marcada          | `/transactions`               | Texto **Ignorada**, linha esmaecida e ação inversa no menu “Ignorar/Incluir nas análises”.                |
| Detalhe                | drawer da transação           | Badge “Ignorada nas análises”, explicação de que extrato/saldo/fatura não mudam e ação inversa.            |
| Filtro                 | `/transactions?excludedFromAnalysis=true` | “Mais filtros → Ignoradas nas análises”; chip removível e estado vazio quando a última é incluída. |
| Barra de totais        | `/transactions`               | “1 ignorada”/“N ignoradas nas análises”, com contagem de origens mesmo fora da página visível.             |
| Composições            | Início, Orçamento e detalhes  | Motivo textual “Ignorada nas análises” nas linhas de exclusão.                                            |
| Lote                   | seleção em `/transactions`    | “Ignorar nas análises” e “Incluir nas análises” abrem a prévia com estado pretendido e contagens.          |
