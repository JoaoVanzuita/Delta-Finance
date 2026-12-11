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
  escuro, com a chave "Ocultar valores". Sem dados reais. Inclui `Stat`,
  `CompositionBar`, `AmountInput` e `PageFrame`.
- **Referência:** [ADR-0029](adr/0029-design-system-v2-e-regra-de-cor.md).

## Telas públicas

### Home (`/`)

- **Arquivo:** `app/HomePage.tsx` · acesso público.
- **Propósito:** página de apresentação; título/tagline, links "Entrar"
  (`/login`) e "Criar conta" (`/register`), seção "Módulos disponíveis" e link
  "Abrir dashboard" (`/dashboard`). Estática, sem dados.
- **Componentes:** `Link`, ícone `Check` (lucide-react) e `Card` (v1, ainda em uso).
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

- **Arquivo:** `features/dashboard/pages/HomePage.tsx` · protegida · feature 029.
- **Propósito:** o **Início** responde “quanto sobrou (ou faltou) neste mês” e o
  que precisa de ação, sem filtros, análise nem chip de período.
- **Hierarquia (celular, uma coluna):** `MonthHeader` (mês civil; `h1`
  “Início” só para leitor de tela); `HeroFigure` “Sobrou/Faltou” com entrou e
  saiu; `Sparkbars` dos seis meses (cada barra troca o mês); “Precisa de você”
  (`AttentionRow`, só fatura vencendo/vencida, itens a confirmar e conexão que
  exige nova autorização) e “Ainda pode gastar” (sobra do limite geral do mês,
  só com limite); “Gastos” com as cinco maiores categorias (`MeterBar` relativa à
  maior) e “Ver todas” para o Extrato do mês; “Cartões” (fatura do mês, limite
  disponível e atraso de `/cards/overview`). **Desktop (≥ lg):** grade de 3
  colunas: resultado e barras em 2, “Precisa de você” + “Ainda pode gastar” em 1,
  gastos em 2, cartões em 1.
- **Período:** só o mês de referência (`?month=`); `from`/`to`/`period` na URL são
  ignorados. Título, resumo, categorias e barras usam o mesmo mês.
- **Removidos:** “Mais filtros”, “Ver análise” (donut/evolução), chip de período,
  “Atualizar dados” (o selo do casco atualiza), “Tudo em dia”, saldo/dívida
  consolidados (vão ao Patrimônio) e o botão “Ocultar valores” (agora no menu do
  avatar).
- **Componentes:** `HomeAttention`, `HomeCategories`, `HomeCards`
  (`components/HomeBlocks.tsx`); `visibility/` (máscara de valores);
  `DashboardStates` (erro, período vazio) e `DashboardEmptyOnboarding`.
- **API:** `GET /dashboard/summary`, `/dashboard/categories`,
  `/dashboard/timeseries?bucket=MONTH`, `/cards/overview`, `/budgets/months/{mês}`
  (só o limite geral), `/sync/status` e `/reports/entries?limit=1` (prova de vazio).
  Nenhuma API nova.
- **Estados:** skeleton; erro com retry; sem contas (primeiros passos); mês sem
  movimentação (ação “Ver mês anterior”); despesas desconhecidas (“Resultado” sem
  valor, link para conexões); dados parciais.
- **Acessibilidade:** `h1` oculto + `h2` do mês e das seções; barras e linhas com
  nome acessível; valores ocultos nunca vazam em texto nem em `aria-label`.
- **Funcionalidade:** [Dashboard e relatórios](features.md#13-dashboard-e-relatórios).

---

## Contas

### Contas (`/accounts`) — adaptador

- **Desde a F33** não há tela própria: `/accounts` redireciona para `/wealth#contas`
  (preservando busca e, se houver, a âncora, como `#cartoes`). A lista de contas é a
  seção **Contas** de Patrimônio; cada linha abre a folha da conta (saldo, reserva,
  últimos lançamentos e atalhos para o Extrato da conta e para o detalhe).
- `features/accounts/pages/AccountsPage.tsx` permanece no repositório até a limpeza
  (F35); não é roteado.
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

### Cartões (`/cards`) — adaptador

- **Desde a F33** `/cards` redireciona para `/wealth#cartoes`. A seção **Cartões**
  de Patrimônio lista cada cartão ativo em BRL como passivo (fatura do mês, vencimento
  ou “em atraso”); a linha abre a folha do cartão: fatura do mês com ‹ ›, itens e
  limite disponível, só leitura (sem botão de pagar no cartão importado), com o
  atalho “Abrir cartão” para a página mensal.
- **API:** `GET /api/v1/cards/overview` (`invoiceSummary`, `availableLimit`,
  `overdueAmount`) e `GET /api/v1/cards/{id}/invoices/by-month/{mês}`.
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

> **F31 (Extrato v2):** `MonthHeader` + barra fixa ↓ entradas · ↑ saídas · = resultado; lista por dia
> (`ListSection`/`ListRow`, total do dia); compras de cartão agrupadas no cliente por fatura
> ("Fatura X · vence dd/mm · N compras", expansível); busca em ícone; filtros em `Sheet` (conta,
> categoria, tag, "A confirmar", "Não contam") com chips só dos ativos; seleção por toque longo ou
> "Selecionar" (desktop); detalhe em `Sheet` com chave "Conta nos gastos" (`PUT /analysis`); "+"
> (`QuickEntrySheet`) com teclado numérico e `direction`. A série de 12 meses saiu do Extrato.
> Detalhes abaixo valem onde não contradizem esta nota.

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
  consolidados e nomes desconhecidos vão para “Outros”. A lista tem 14 categorias
  canônicas (ADR-0026); só `Transferências` (movimento interno) e `Investimentos`
  (aplicação e resgate, direção pelo sinal) ficam fora de receitas e despesas.
  `Pix e transferências` é despesa; o Pix recebido aparece como “Outras receitas”.
  Descrições que nomeiam conta própria (por exemplo, “conta investimento” ou
  “mesma titularidade”) prevalecem sobre o rótulo genérico e permanecem como
  transferência interna. Aplicações, Resgates e Aportes antigos ficam inativos,
  com o histórico preservado em `Investimentos`. O conceito de **aporte** continua
  no relatório de investimentos.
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
`SettingsNav` (oculta no índice). `/settings` é uma única lista de seções
(`ListSection` com `ListRow`): Instituições, Categorias e regras, Tags, Aparência,
Privacidade e Conta. Cada linha abre a página que já existe:

- Instituições → `/settings/integration` (e `/settings/integration/connect`)
- Categorias e regras → `/categories` (e `/categories/rules`)
- Tags → `/categories#tags`
- Aparência → `/settings/preferences`
- Privacidade → `/settings/privacy`
- Conta → `/account`

No celular, puxar para baixo no topo do índice pede a consulta de todas as
conexões (`POST /api/v1/connections/{id}/sync`, a mesma chamada do selo de cada
instituição) e recarrega o estado de sincronização.

O avatar no topo abre `/settings` e indica o contexto administrativo em
subrotas. A navegação global não inclui Configurações.

### Configurações (`/settings`)

- **Arquivo:** `features/settings/pages/SettingsPage.tsx` · protegida.
- **Propósito:** índice único das seções administrativas. Sem formulários
  próprios; cada linha abre a área correspondente.
- **Componentes:** `PageHeader`, `ListSection`, `ListRow` (com chevron).
- **Gesto:** puxar para baixo no topo (touch) dispara `usePullToSync`, que pede a
  sincronização de todas as conexões e depois invalida o estado de sincronização.
- **Estados:** pedido em andamento; pedido aceito (`n de m instituições`); erro.

### Aparência (`/settings/preferences`)

- **Arquivo:** `features/settings/pages/PreferencesPage.tsx` · protegida.
- **Propósito:** escolher só o tema (Sistema, Claro, Escuro) com
  `SegmentedControl`. Sem prévia, sem paletas (removidas na feature 025) e sem
  preferência do atalho `N`: o atalho está sempre ativo e continua ignorado dentro
  de campos de texto, com modificadores ou com outro diálogo aberto.
- **Persistência:** apenas `theme` em `localStorage`, namespaced por
  usuário (`delta.prefs.<userId>`; `guest` antes da sessão). Nenhum
  dado financeiro, credencial ou identificador adicional é gravado. Não há
  sincronização entre dispositivos.
- **Componentes:** `useTheme`, `ListSection`, `ListRow`, `SegmentedControl`.
- **Estados:** tema resolvido exibido; contraste preservado nos dois temas.
- **Funcionalidade:** [Fundações transversais](features.md#19-fundações-transversais-cross-cutting).

### Integração (`/settings/integration`)

- **Arquivo:** `features/integration/pages/IntegrationSetupPage.tsx` · protegida.
- **Propósito:** acompanhar as instituições conectadas e, em Diagnóstico, as
  datas, a cobertura, o histórico de execuções e as credenciais do Meu Pluggy.
- **Hierarquia:** uma linha por conexão com `SyncPill` próprio (tocar no selo
  pede a consulta dessa conexão); seção **Diagnóstico** recolhida por padrão, com
  `SyncStatusPanel`, `ConnectionsList` (cartões com detalhes, ações e remoção) e
  "Configuração Meu Pluggy". O botão "Administrar conexões" do limite abre o
  Diagnóstico e rola até a lista.
- **Componentes:** `ConnectionRows` (lista e selos), `SyncStatusPanel`,
  `ConnectionsList`, `ConnectionQualityDrawer`, `ConnectionLimitNotice`,
  `CredentialsDialog`, `SecretField`.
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
- **Propósito (F33):** uma tela, sem abas. `MonthHeader`; herói **Rendimento do mês**
  (R$ de `/investments/returns`, % no mês e valor investido); pergunta do perímetro
  só quando há mais de uma candidata (R20); **posições por classe** em lista
  (`ListSection` por classe com as posições ativas; sem donut); linha de
  **proventos dos últimos 12 meses** que abre a lista (Drawer) com cadastro manual.
- **Detalhe da posição** (`InvestmentHoldingDrawer`): resultado da instituição, resultado
  estimado, custo informado e classificação. O resultado da instituição só aparece aqui.
- **Fora da tela:** taxa de referência pessoal (Q8; `PUT /investments/preferences` e
  `reference*` ficam `deprecated` até a F35), série mensal e tabela de rendimento,
  alocação em donut, histórico por classe e cobertura técnica
  (`InvestmentCoverage`, para Configurações na F34).
- **Endereços antigos:** `?tab=income` abre a lista de proventos; as demais abas
  (`returns`, `summary`, `positions`, `contributions`) apenas abrem a tela única.
- **Estados:** skeleton; erro; sem posições (“Nenhuma posição ativa.”); sem proventos;
  dados parciais no mês.
- **Funcionalidade:** [Investimentos](features.md#14-investimentos).

### Componentes de investimentos

- **`InvestmentPerimeterSuggestions`**: confirma sozinha a conta quando a conexão tem
  exatamente uma candidata; com mais de uma (ou se a confirmação falhar) mostra uma
  pergunta em linha.
- **`InvestmentCoverage`**: cobertura e recursos por conexão. Fora da tela de
  Investimentos; reaproveitável por Configurações (F34): `sources` e `connectionNames`.
- **`InvestmentHoldingDrawer`**: detalhes do provedor, resultado estimado e
  configuração de custo/classificação.
- **`InvestmentIncomeChart`** e **`InvestmentIncomeSection`**: gráfico mensal,
  agrupamento por ativo, lista e ações (abrir lançamento ou editar manual).
- **`InvestmentIncomeForm`**: provento manual, vinculado a uma posição, com aviso
  quando já há crédito de conta próximo da data.

---

## Patrimônio

### Patrimônio (`/wealth`)

- **Arquivo:** `features/wealth/pages/WealthPage.tsx` · protegida.
- **Propósito (F33):** o destino único de “quanto eu tenho”, sem abas. Herói
  **Patrimônio líquido** (`HeroFigure`, com “ocultar valores”) e `Sparkbars` dos 12
  últimos meses (snapshots do fechamento mensal; mês sem registro aparece como barra
  mínima, nunca como valor inventado). Seções, cada uma com total e âncora:
  - **Contas** (`#contas`): contas incluídas no patrimônio; a linha abre `AccountSheet`
    (saldo, reserva que soma no patrimônio, últimos lançamentos, “Ver no Extrato”).
    “Nova conta” leva a `/accounts/new`.
  - **Investimentos** (`#investimentos`): total e, na cabeça da seção, o **rendimento do
    mês** (R$ e %); leva a `/investments`.
  - **Cartões** (`#cartoes`): passivo (fatura do mês e vencimento); a linha abre
    `CardSheet` (fatura com ‹ ›, itens, disponível; só leitura).
  - **Outros bens** (`#bens`): itens manuais (ativos e passivos), com criação/edição em
    `Sheet` e exclusão com confirmação.
- **Regras:** cartões são passivos; itens fora do cálculo não viram linha e a página
  mostra apenas “Total parcial.”; nenhuma soma entre moedas. **Reserva (R19, Q6):**
  o padrão é `SEPARATE_ASSET`, então a reserva soma no patrimônio sem pergunta na
  interface; meses anteriores à mudança não são reescritos e a página avisa
  “Meses antigos sem reservas.” quando há reserva.
- **Layout:** `WealthLayout` não tem mais abas; em `/investments` mostra “Voltar para
  Patrimônio”.
- **API:** `GET /api/v1/wealth/overview`, `GET /api/v1/wealth/history`,
  `GET /api/v1/wealth/manual-items`, `POST/PATCH/DELETE /api/v1/wealth/manual-items[/{id}]`,
  `GET /api/v1/cards/overview`, `GET /api/v1/investments/returns`, `GET /api/v1/accounts/{id}`.
- **Estados:** skeleton; erro; sem dados (não mostra zero); `PARTIAL`.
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

### Planejar (`/budgets`)

- **Arquivo:** `features/budgets/pages/BudgetsPage.tsx` · protegida. `/goals` redireciona
  para `/budgets#metas`; `/recurring` segue como detalhe de regras, com "Voltar para Planejar".
- **Propósito:** uma página com três seções (Orçamento, Contas fixas, Metas), sem abas.
- **Hierarquia:** cabeçalho do mês; herói "Ainda pode gastar" (ou "Acima do limite" /
  "Gasto no mês" sem limite) com `MeterBar` e "gasto de limite · faltam N dias"; lista de
  categorias com `MeterBar`; seção Contas fixas ("2 de 4 pagas", Paga / A vencer / Atrasada);
  seção Metas com anel de progresso.
- **Limite:** tocar no valor abre o campo no lugar (Enter salva, Esc cancela); em mês
  passado aparece "Só este mês / Daqui em diante"; "Limite para outra categoria" abre a
  folha de criação. O geral calculado pela soma das categorias não é editável.
- **Composição:** tocar na categoria abre o Extrato com o mês e a categoria; não há
  "Ver composição".
- **Estados:** carregando; erro com retry; UNKNOWN com orientação; PARTIAL com "Dados parciais".
- **API:** `GET /api/v1/budgets/months/{month}`, `.../limits`,
  `PUT/DELETE .../limits/general|categories/{id}?apply=`, `GET /recurring/occurrences`,
  `GET /goals`. Cabeçalho `Budget-Precondition` na escrita.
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

| Destino       | Rota            | Abas e telas                                                                                                                 | Funcionalidades                                       |
| ------------- | --------------- | ---------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------- |
| Início        | `/dashboard`    | Início do mês: resultado, seis meses, atenção, gastos e cartões                                                              | Início e relatórios                                   |
| Extrato       | `/transactions` | Lista, busca, filtros, “A confirmar” e lançamento rápido                                                                     | Transações; Reconciliação; Ignorar nas análises; Tags |
| Planejar      | `/budgets`      | Seções Orçamento, Contas fixas (`/recurring`) e Metas (`/goals`)                                                             | Orçamento mensal por categoria; Recorrência; Metas    |
| Patrimônio    | `/wealth`       | Uma página: herói, Contas, Investimentos (detalhe em `/investments`), Cartões e Outros bens; contas e cartões abrem em folha | Patrimônio; Contas; Cartões; Faturas; Investimentos   |
| Configurações | `/settings`     | Lista de seções: Instituições, Categorias e regras, Tags, Aparência, Privacidade e Conta                                     | Índice das seções administrativas                     |

### Telas com endereço próprio

| Tela (rota)                                               | Destino       | Funcionalidade(s) principal(is)     |
| --------------------------------------------------------- | ------------- | ----------------------------------- |
| Home (`/`)                                                | —             | Apresentação                        |
| Login (`/login`)                                          | —             | Identidade e sessão                 |
| Cadastro (`/register`)                                    | —             | Identidade e sessão                 |
| Detalhe da conta (`/accounts/:id`)                        | Patrimônio    | Contas                              |
| Nova/Editar conta (`/accounts/new`, `/accounts/:id/edit`) | Patrimônio    | Contas                              |
| Detalhe do cartão (`/cards/:accountId`)                   | Patrimônio    | Cartões; Faturas                    |
| Novo lançamento (`/transactions/new`)                     | Extrato       | Transações                          |
| Contas fixas (`/recurring`)                               | Planejar      | Recorrência                         |
| Metas (`/goals`)                                          | Planejar      | Metas                               |
| Patrimônio (`/wealth`)                                    | Patrimônio    | Patrimônio                          |
| Aparência (`/settings/preferences`)                       | Configurações | Tema e persistência local           |
| Instituições (`/settings/integration`)                    | Configurações | Integração; Conexões; Sincronização |
| Conectar instituição (`/settings/integration/connect`)    | Configurações | Integração; Conexões                |
| Categorias (`/categories`) e regras (`/categories/rules`) | Configurações | Categorias                          |
| Privacidade (`/settings/privacy`)                         | Configurações | Privacidade e ciclo de vida         |
| Conta (`/account`)                                        | Configurações | Identidade e sessão                 |
| Página não encontrada (`*`)                               | —             | —                                   |

### Endereços antigos mantidos por adaptador

| Endereço                     | Resolve para                                                                                                       |
| ---------------------------- | ------------------------------------------------------------------------------------------------------------------ |
| `/reconciliation`            | `/transactions?toConfirm=true`                                                                                     |
| `/cards`                     | `/wealth#cartoes`, preservando a busca                                                                             |
| `/accounts`                  | `/wealth#contas`, preservando a busca                                                                              |
| `/cards/:accountId/invoices` | `/cards/:accountId?month=...`, preservando `tab`                                                                   |
| `/invoices/:id`              | `/cards/:accountId?month=<vencimento>&invoiceId=...`, preservando `itemId`, `paymentId` e `returnTo` de `/budgets` |

## F02 — Instituições conectadas

| Tela/estado                 | Rota                                       | Descrição                                                                                                                                                                                      |
| --------------------------- | ------------------------------------------ | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Instituições conectadas     | `/settings/integration`                    | CTA “Conectar instituição”, banner `?connected=1`, resumo do resultado, uma linha por conexão com selo, limite do conector e Diagnóstico recolhido (datas, cobertura, histórico e Meu Pluggy). |
| Resultado pendente          | `/settings/integration?connected=1`        | Importação inicial em andamento; contagens “em andamento”, sem zero artificial.                                                                                                                |
| Resultado concluído/parcial | idem                                       | Contagens separadas, cobertura por produto e timestamps distintos.                                                                                                                             |
| Wizard — introdução         | `/settings/integration/connect?step=intro` | Explica Meu Pluggy, leitura autorizada, ausência de pagamentos, cadência do provedor e necessidade do código.                                                                                  |
| Wizard — credenciais        | `?step=credentials`                        | Seção avançada com Client ID, Client Secret write-only e validação antes de salvar.                                                                                                            |
| Wizard — código             | `?step=code`                               | Campo “Código da conexão” (ajuda “também chamado de Item ID”), exemplo, colagem, limite e erro acessível.                                                                                      |
| Remoção                     | diálogo na página central                  | “Desativar e manter dados” (seguro) e “Excluir conexão e dados” (confirmação deliberada), com consequências explícitas.                                                                        |
| Dashboard vazio             | `/dashboard`                               | “Comece conectando uma instituição” somente sem conexões e sem dados.                                                                                                                          |
| Navegação                   | Configurações                              | Rótulo curto “Instituições” mantendo `/settings/integration`.                                                                                                                                  |

Os dados fictícios dos testes (`client/e2e/mocks/`) não contêm Item ID integral,
Client Secret, API Key, PII ou valor financeiro real.

## F15 — Ignorar nas análises

| Tela/estado     | Rota                                      | Descrição                                                                                          |
| --------------- | ----------------------------------------- | -------------------------------------------------------------------------------------------------- |
| Linha marcada   | `/transactions`                           | Texto **Ignorada**, linha esmaecida e ação inversa no menu “Ignorar/Incluir nas análises”.         |
| Detalhe         | drawer da transação                       | Badge “Ignorada nas análises”, explicação de que extrato/saldo/fatura não mudam e ação inversa.    |
| Filtro          | `/transactions?excludedFromAnalysis=true` | “Mais filtros → Ignoradas nas análises”; chip removível e estado vazio quando a última é incluída. |
| Barra de totais | `/transactions`                           | “1 ignorada”/“N ignoradas nas análises”, com contagem de origens mesmo fora da página visível.     |
| Composições     | Início, Orçamento e detalhes              | Motivo textual “Ignorada nas análises” nas linhas de exclusão.                                     |
| Lote            | seleção em `/transactions`                | “Ignorar nas análises” e “Incluir nas análises” abrem a prévia com estado pretendido e contagens.  |

## F35 — Limpeza

- **Início**: "Entrou" é um link para `/transactions?month=…&direction=IN`. Fatura vencida
  mostra "venceu em dd/mm/aaaa". Os avisos só para leitor de tela (atualização do painel e
  mês) aparecem somente depois de uma mudança.
- **Extrato**: o total por dia saiu; a barra de totais do mês continua.
- **Cartão**: no lugar de "Utilizado" e "Saldo devedor", mostra "Fatura do mês" (valor da
  fatura e vencimento) e o atrasado quando existe. Um aviso aparece só quando a fatura do
  banco está indisponível ou a última consulta falhou.
- **Configurações → Instituições → Diagnóstico**: inclui a cobertura técnica de investimentos
  ("Dados compartilhados da importação").
- Telas e componentes sem rota foram removidos; `legacy-redirects` mantém os favoritos antigos.
