# Especificação F26 — Shell e navegação em 4 destinos

**Feature** `026-shell-4-destinos` · **Data** 09/12/2026 · **Estado** Implementada · **Dependência** 025 (design system v2; destrava 029–034). [Plano técnico, 026](../../docs/plans/Delta%20Finance%20%E2%80%94%20Refatora%C3%A7%C3%A3o%20de%20produto%20e%20UI%20%28plano%20t%C3%A9cnico%29.md#026--shell-e-navega%C3%A7%C3%A3o-em-4-destinos)

O Delta passa de cinco destinos de rotina para quatro: **Início**, **Extrato**, **Planejar** e **Patrimônio**, com o lançamento rápido ("+", "Novo") sempre à mão. Contas, cartões, investimentos, metas e contas fixas deixam de ser destinos e passam a ser seções de Planejar e Patrimônio. As telas novas de cada destino vêm nas features 029–034; **aqui só muda o casco** (barra, lateral, cabeçalho e menu do avatar), e as páginas atuais continuam sendo renderizadas dentro dele.

## Cenários de uso e aceitação

### US1 — Quatro destinos no celular e no desktop (P1, MVP)

**Teste independente:** abrir o app em 390 px e em 1440 px e percorrer os quatro destinos.

1. Navegação fixa e ordenada: Início (`/dashboard`), Extrato (`/transactions`), Planejar (`/budgets`), Patrimônio (`/wealth`). Configurações fica só no menu do avatar.
2. Celular (< 768 px): barra inferior com os quatro destinos e um "+" central elevado (botão "Novo lançamento") que abre o lançamento rápido já existente.
3. Desktop (≥ 768 px): lateral fixa com a marca, o botão "Novo" (atalho `N`), os quatro destinos e o avatar no rodapé. Entre 768 e 1023 px a lateral é um trilho só de ícones (o nome continua acessível).
4. O destino ativo cobre as rotas que ele absorve (ver US3) e o contador de ação necessária (confirmar transferências) fica em Extrato.
5. O mês de referência continua sendo levado entre Início, Extrato e Planejar.
6. Rótulos curtos que cabem em 320 px sem truncar nem estourar a barra.

### US2 — Cabeçalho limpo e menu do avatar (P1)

1. O cabeçalho não repete o nome da tela (a página já tem o `h1`) nem mostra o rodapé "saldos consolidados em BRL", que é removido.
2. No cabeçalho ficam o `SyncPill` (v2) e, no celular, o avatar; no desktop o avatar vai para o rodapé da lateral. Há um único `SyncPill` no app; tocar nele atualiza os dados. Sem conexão bancária ele não aparece.
3. O menu do avatar reúne tema (Claro, Escuro, Automático), "Ocultar valores", Configurações e Sair. "Ocultar valores" vale em todas as telas e persiste por usuário como antes.

### US3 — Telas atuais seguem acessíveis (P1)

Nenhuma URL deixa de existir, então **não há adaptador novo** em `app/legacy-redirects.tsx`.

1. Planejar (`/budgets`) mostra, no topo, as seções Orçamento, Contas fixas (`/recurring`) e Metas (`/goals`); as três ficam sob o destino Planejar.
2. Patrimônio (`/wealth`) mostra, no topo, as seções Patrimônio, Contas e cartões (`/accounts`) e Investimentos (`/investments`); `/cards/*`, `/accounts/:id` e `/invoices/:id` também ficam sob Patrimônio.
3. As seções são as abas já usadas (links reais, com o mês preservado), sem tela nova. As telas redesenhadas (029–034) substituem essas páginas depois.
4. Links internos e favoritos existentes (`/accounts`, `/cards`, `/investments`, `/goals`, `/recurring`, `/reconciliation`) continuam funcionando como antes.

## Fora do escopo

Telas novas de Início, Extrato, Planejar e Patrimônio; remover as rotas antigas (feature 035); mudar a lógica do lançamento rápido.

## Decisões registradas

- **Abas em vez de âncoras.** O plano previa adaptadores com âncora; como as rotas continuam existentes e as abas já são o padrão de Planejamento, o acesso é por abas no topo do destino (sem redirecionar).
- **Avatar em um só lugar por largura** (cabeçalho no celular, lateral no desktop), montado por `useMediaQuery`, para existir um único "Menu da conta" no DOM.
- **"Ocultar valores" global.** `ValueVisibilityProvider` passa a viver no casco; os provedores das páginas reaproveitam o do casco quando existe, para o botão do menu valer na tela aberta. O botão próprio do Início sai na 029.
- **ADR.** Sem ADR nova: a ADR-0009 ganha nota de substituição parcial.
