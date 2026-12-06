# Tarefas — Lançamento rápido e PWA

**F14 · 018-lancamento-rapido-pwa** · [Spec](spec.md) · [Plano](plan.md) · [Contrato do lançamento](contracts/lancamento.md) · [Contrato da PWA](contracts/pwa.md) · [Validação](quickstart.md)

Caminhos relativos à raiz. [P] indica trabalho em arquivos distintos que pode avançar em paralelo após os pré-requisitos da fase.

## Fase 1 · Preparação

- [X] T001 [P] Registrar em `specs/018-lancamento-rapido-pwa/evidence/antes.md` a tarefa de lançar um café partindo do Início e de Transações, nos dois tamanhos de tela. Medir passos, destinos e conceitos técnicos na primeira dobra; guardar valores sintéticos para comparação de saldos e totais.
- [X] T002 [P] Conferir o recorte de `specs/018-lancamento-rapido-pwa/contracts/lancamento.md` contra postTransactions em `specs/001-finance/contracts/openapi.yaml` e os tipos em `client/src/lib/api/schema.d.ts`. Registrar no arquivo de evidência de contrato da feature a cobertura existente de sessão, CSRF, 201, replay e transferência.

## Fase 2 · Fundamentos compartilhados

- [X] T003 Estender `client/src/lib/api/domains/transactions.ts` para aceitar chave opcional em createTransaction e encaminhá-la a api.post; reutilizar o gerador de `client/src/lib/api/client.ts` compatível com LAN. Preservar a assinatura utilizável pelos chamadores atuais.
- [X] T004 Organizar em `client/src/features/transactions/components/ManualEntryForm.tsx` e em código compartilhado colocalizado os campos comuns, construção tipada do corpo e ciclo de envio por intenção. Manter rascunho/chave em memória, congelar o corpo na primeira tentativa, conservar o par no retry, liberar nova intenção após sucesso e invalidar via `client/src/lib/invalidation.ts`. Preservar o fluxo atual e os campos avançados.

## Fase 3 · US1 · Registrar sem sair da tela (P1, MVP)

**Teste independente.** Abrir pelo + em 375 px e pelo cabeçalho/teclado no desktop. Registrar os três tipos e conferir lista, resultado e contexto anterior, inclusive depois de repetir o envio.

- [X] T005 [P] [US1] Cobrir em `client/src/features/transactions/__tests__/QuickEntryDrawer.test.tsx` os campos obrigatórios, data em São Paulo, conta importada, transferência, sucesso, falha, retry com mesmo corpo/chave e uma chave nova para compra igual após sucesso.
- [X] T006 [P] [US1] Estender `client/src/components/layout/__tests__/AppShell.test.tsx` para um único acionador visível por largura, foco, Escape, N desativado, digitação, modificadores, IME, repetição e sobreposição já aberta.
- [X] T007 [P] [US1] Conferir e completar em `server/src/test/java/com/deltafinance/integration/ManualEntriesIT.java` e `server/src/test/java/com/deltafinance/integration/IdempotencyIT.java` a cobertura de receita/despesa repetida e transferência repetida com duas pernas no total, 409 por corpo divergente, contas de outro titular, moeda incompatível e saldo importado. Reaproveitar casos já cobertos.
- [X] T008 [US1] Criar `client/src/features/transactions/components/QuickEntryDrawer.tsx` com Despesa, Receita e Transferência, valor decimal diferente de zero, descrição de 1–500 caracteres, categoria opcional em branco, conta e data de hoje editável. Exigir destino próprio ativo, distinto e de mesma moeda para transferir; omitir campos incompatíveis. Mostrar aviso quando origem ou destino for importado.
- [X] T009 [US1] Integrar `client/src/components/QuickEntryButton.tsx` ao `client/src/components/layout/AppShell.tsx`. Usar FAB acima da barra e safe area abaixo de 768 px, “Novo” no cabeçalho a partir de 768 px e um drawer autenticado. Convergir a CTA de criação em `client/src/features/transactions/pages/TransactionsPage.tsx` preservando acesso ao formulário completo.
- [X] T010 [US1] Ligar N ao painel em `client/src/components/layout/AppShell.tsx` e a opção de desativar o atalho em `client/src/features/settings/pages/PreferencesPage.tsx`. Ignorar edição, composição, modificadores de comando, repetição e outro diálogo; usar `client/src/components/ui/drawer.tsx` para foco, Escape e retorno ao acionador.
- [X] T011 [US1] Completar em `client/src/features/transactions/components/QuickEntryDrawer.tsx` o tratamento de carregamento, conta indisponível, falha de rede, validação, conflito, expiração e confirmação. Quando faltar conta ativa, orientar o cadastro pelo fluxo existente. Preservar campos durante a tentativa, prevenir envio concorrente e atualizar consultas sem navegar para outra página.
- [X] T012 [US1] Exercitar em `client/e2e/quick-entry.spec.ts` abertura nos seis destinos, registro de café em 375 px e valores/totais em receita e transferência. Verificar retorno a filtros e mês e simular resposta perdida seguida de repetição explícita.

## Fase 4 · US2 · Última conta e formulário completo (P2)

**Teste independente.** Reabrir o painel com a origem usada no último sucesso, alternar titulares e passar um rascunho ao modo completo até registrar um ajuste com motivo.

- [X] T013 [P] [US2] Cobrir em `client/src/features/transactions/__tests__/quick-entry-preferences.test.ts` primeira utilização, dois titulares, conta arquivada/inexistente, ausência de sessão e armazenamento bloqueado. Cancelamento, falha e seleção de destino preservam a última origem confirmada.
- [X] T014 [P] [US2] Estender `client/src/features/transactions/__tests__/ManualEntryForm.test.tsx` para continuidade do rascunho e tipos avançados. Cobrir motivo de ajuste de até 500 caracteres, observações de até 2.000 e vínculo de reembolso/chargeback segundo o contrato.
- [X] T015 [US2] Implementar `client/src/features/transactions/quick-entry-preferences.ts` com namespace do usuário de `client/src/features/auth/hooks/useSession.ts`. Persistir apenas UUID da origem após sucesso de criação rápida ou completa e revalidar entre contas ativas antes de aplicar; usar seleção manual se não houver conta elegível.
- [X] T016 [US2] Acrescentar “Mais opções” a `client/src/features/transactions/components/QuickEntryDrawer.tsx` e integrar `client/src/features/transactions/components/ManualEntryForm.tsx` sem recarregar a tela. Preservar rascunho compatível e intenção, oferecer os tipos avançados e manter `client/src/features/transactions/pages/ManualEntryPage.tsx` acessível diretamente.
- [X] T017 [US2] Verificar em `client/e2e/quick-entry.spec.ts` última conta após sucesso, alternância de titular, descarte de rascunho e uma única submissão após alternar para o formulário completo. Conferir ausência de valores e descrições na URL e no armazenamento local.

## Fase 5 · US3 · Instalar e abrir o atalho (P2)

**Teste independente.** Instalar o build distribuído, abrir pelo ícone e pelo atalho após login, consultar dados, cortar a rede e confirmar a limpeza ao sair.

- [X] T018 [P] [US3] Especificar em `client/e2e/pwa.spec.ts` manifesto, ícones, cores, atalho, shell offline, lista fechada de URLs e versões do cache. Rodar com service worker habilitado, exercitar GET de API e POST reais contra fixture controlada e verificar que nenhum deles é servido, gravado ou reenviado pelo worker.
- [X] T019 [P] [US3] Cobrir em `client/src/features/auth/__tests__/AuthFlow.test.tsx` e `client/src/app/__tests__/router.test.tsx` o retorno autenticado a /dashboard?new=1, a abertura única e a limpeza de cache no logout, inclusive sem controlador ativo.
- [X] T020 [P] [US3] Publicar `client/public/manifest.webmanifest`, PNGs 192 e 512 e versão maskable em `client/public/icons/`. Vincular o manifesto em `client/index.html`. Usar nome Delta Finance, standalone, start_url /dashboard, escopo raiz e atalho “Novo lançamento” para /dashboard?new=1.
- [X] T021 [US3] Em `client/src/components/layout/AppShell.tsx`, consumir uma única vez new=1 na rota do Dashboard após autenticação; usar replace preservando os demais parâmetros. Integrar com `client/src/app/ProtectedRoute.tsx` e `client/src/features/auth/pages/LoginPage.tsx` sem persistir conteúdo do rascunho.
- [X] T022 [US3] Gerar em `client/vite.config.ts` a lista fechada de recursos públicos do build para `client/public/sw.js` (saída /sw.js). Versionar cache, validar tipo/origem e ignorar API antes do fallback, métodos diferentes de GET, terceiros, consultas e dados privados. Tratar falha de instalação/atualização sem misturar versões.
- [X] T023 [US3] Registrar o worker pelo `client/src/main.tsx` no build suportado. Integrar expurgo de todas as versões de cache próprias a `client/src/features/auth/hooks/useSession.ts`, coordenando worker e abas. Preservar limpeza financeira em memória, limpar mesmo sem controlador e evitar repovoamento por requisições anteriores ao logout.
- [X] T024 [US3] Ajustar `deploy/client.Caddyfile` e `deploy/client-tls.Caddyfile` para servir manifesto, ícones e worker como arquivos reais. Definir application/manifest+json e MIME JavaScript correto, no-cache no worker, 404 em arquivo ausente e manter proxy /api, CSP, no-store de HTML e cache imutável de assets com hash.
- [X] T025 [US3] Executar `specs/018-lancamento-rapido-pwa/quickstart.md` em preview e aparelho com CA confiável ou domínio ACME. Conferir cores fornecidas por `client/public/theme-bootstrap.js` e `client/src/lib/theme/preferences.ts`, diagnóstico de instalação, ícone/atalho, sessão expirada e limpeza em duas abas. Guardar evidência de versão do navegador e auditoria Lighthouse quando disponível em `specs/018-lancamento-rapido-pwa/evidence/instalacao.md`.

## Fase 6 · Verificação e documentação

- [X] T026 [P] Validar teclado, axe e máscara em `client/e2e/a11y-app.spec.ts` e `client/e2e/quick-entry.spec.ts` nas larguras 320, 375, 768 e 1280, nos dois temas. Registrar capturas sintéticas e comparação dos passos antes/depois em `specs/018-lancamento-rapido-pwa/evidence/depois.md`.
- [X] T027 [P] Atualizar `docs/features.md`, `docs/screens.md` e `deploy/release/README.md` com ação global, formulário completo, instalação em HTTPS confiável, uso da CA da LAN ou ACME, atalho e comportamento sem rede.
- [X] T028 Executar os gates do `specs/018-lancamento-rapido-pwa/quickstart.md`, incluindo OpenAPI, tipos, suíte financeira, headers das duas configurações e ausência de dados financeiros em cache. Aplicar `docs/review-checklist.md` e registrar resultados e diferenças frente à baseline em `specs/018-lancamento-rapido-pwa/evidence/`.

## Dependências, paralelismo e entrega

Preparação → estado e transporte compartilhados → US1 (MVP). Com US1 pronta, US2 e US3 podem avançar em paralelo. O atalho instalado depende do acionador da US1; o manifesto e os testes de hospedagem podem ser preparados separadamente. O fechamento depende das três histórias.

- **US1** — T005, T006 e T007 trabalham em suítes distintas. T012 comprova a jornada do primeiro incremento.
- **US2** — T013 e T014 podem começar juntas. T016 integra preferência e formulário depois de T015.
- **US3** — T018, T019 e T020 podem começar juntas. T023 depende de T022; T025 valida a integração de T020 a T024.
- **Fechamento** — T026 e T027 podem avançar juntas, com revisão final em T028.
