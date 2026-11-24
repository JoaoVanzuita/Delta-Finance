# Quickstart — validação da F03

**Feature**: `005-navigation-dashboard-simplified`
**Contratos**: [dashboard-summary](./contracts/dashboard-summary.md),
[navigation-shell](./contracts/navigation-shell.md),
[dashboard-filters](./contracts/dashboard-filters.md),
[value-visibility](./contracts/value-visibility.md)
**Modelo de dados**: [data-model.md](./data-model.md)
**Pesquisa**: [research.md](./research.md)

Este guia descreve como validar a implementação quando ela existir. Não contém implementação nem
substitui `tasks.md`.

## Pré-requisitos

- Node/npm e dependências do cliente instaladas.
- Java 25/Maven wrapper disponível no servidor.
- Docker/Testcontainers para os testes de integração do backend.
- Harness de screenshots com Chromium instalado (`npx playwright install chromium` se necessário).
- Nenhum dado real: todas as fixtures são sintéticas (`alice.familia`, outubro/2026).

## Comandos de gate

```bash
# Frontend
cd client
npm run verify
npm run format:check
npm run test:e2e
npm run openapi:check

# Backend (falhas preexistentes KF-001–KF-003 não são regressão da F03)
cd ../server
./mvnw verify

# Screenshots determinísticos (antes/depois)
cd ../client
npm run screenshots -- --grep "10-dashboard|10-navigation"
```

Para uma validação focada durante o desenvolvimento:

```bash
cd client
npx vitest run src/features/dashboard src/components/layout src/app/__tests__
npx playwright test e2e/dashboard.spec.ts e2e/a11y-app.spec.ts
```

## Roteiro manual/automatizado

### 1. Navegação agrupada e deep links

1. Abrir uma rota autenticada em 1440, 1024 e 390 px.
2. Confirmar cinco grupos na ordem: Início, Movimentações, Contas e cartões, Planejamento,
   Configurações.
3. Confirmar 13 destinos existentes; Configurações por último, sem destaque primário.
4. Abrir diretamente `/transactions`, `/reconciliation`, `/cards/acc-card`,
   `/invoices/inv-open`, `/investments?tab=contributions`, `/wealth`, `/goals`,
   `/settings/integration`, `/settings/preferences`, `/settings/privacy` e `/account`.
5. Em 1024 px, confirmar rail com tooltip. Em 390 px, abrir o drawer, confirmar grupo atual aberto,
   demais acessíveis em até duas interações, Escape fecha e foco retorna.
6. Com `pendingInternalMatches > 0`, confirmar badge em Reconciliação; com zero, nenhum badge.

**Evidência**: `AppShell.test.tsx`, `layouts.test.tsx`, `a11y-app.spec.ts`, capturas de navegação.

### 2. Primeira dobra do Dashboard

Em 1280×900/390×844 (critério funcional de primeira dobra) e em 1440/1024/390 (evidência F03), com fixture padrão:

1. O saldo em contas é o número-âncora; o rótulo explica BANK/CASH/WALLET ativas em BRL e a
   fronteira de investimento.
2. A composição do resultado mostra receitas, despesas e resultado líquido com o período; não é
   rotulada como fluxo de caixa.
3. Contar `[data-dashboard-block]` iniciados antes da rolagem: no máximo 4.
4. Confirmar um único gráfico visível; alternar Evolução/Despesas/Receitas e confirmar que apenas
   um permanece montado.
5. Confirmar que nenhum valor de posições de investimento, patrimônio ou metas aparece acima do
   gráfico; “Aportes no período” não está na primeira dobra.
6. Confirmar que a dívida de cartões é secundária e não um segundo número-âncora.

**Evidência**: `dashboard.spec.ts`, `Dashboard.test.tsx`, capturas `10-dashboard*`.

### 3. Cobertura e frescor independentes

1. Com referência fresca e cobertura completa: estado compacto, sem alerta/ação.
2. Com referência > limite de frescor e cobertura completa: “Desatualizado” + ação de verificar
   dados; não “parcial”.
3. Com cobertura parcial/desconhecida: “Cobertura parcial”/“não informada”, saldo qualificado como
   incompleto, nunca “saldo total”; ação de revisar cobertura.
4. Com ambas: os dois estados aparecem separados, com ações distintas.
5. Em 1280/390 e nas capturas 1440/1024/390, a referência e o selo de frescor não ficam órfãos (`VIS-004`).

**Evidência**: novos testes de `DashboardHero`/`Dashboard.test.tsx` cobrindo SC-007; capturas antes/depois.

### 4. Atenção acionável

1. Com transações pendentes e movimentos internos: dois itens, cada um com uma ação.
2. Com fatura em aberto e vencimento em até 7 dias (ou vencida): item “Fatura próxima/vencida” com
   cartão, data e ação.
3. Sem fatura elegível: nenhum item inventado.
4. Com “sem categoria” em volume: não aparece na atenção; permanece no gráfico/tabela.
5. Sem pendências: apenas linha compacta “Tudo em dia”, sem card/alerta de sucesso/heading.
6. Falha temporária: mensagem de preservação dos dados, sem instrução falsa de credenciais.
7. Status de sync indisponível: saldo/resultado continuam; retry disponível.

**Evidência**: `DashboardAttention` tests, `dashboard.spec.ts`, `DashboardIT`.

### 5. Filtros, URL e histórico

1. Aplicar período, conta, categoria, tipo e faixa; conferir URL e chamadas.
2. Recarregar; conferir chips e recorte.
3. `goBack` remove o último filtro e restaura o anterior.
4. Copiar a URL filtrada e abrir em nova aba/contexto; mesmo estado.
5. Aplicar filtro de conta e conferir que o saldo/hero indicam o recorte selecionado.
6. Intervalo > 366 dias/inválido: erro explicável, sem recorte silencioso.

**Evidência**: `dashboard.spec.ts`, `Dashboard.test.tsx`, `contracts/dashboard-filters.md`.

### 6. Ocultação de valores

1. Ativar “Ocultar valores” no cabeçalho.
2. Confirmar máscara no hero, composição, atenção, chips, movimentações, drawer, gráfico,
   tooltips, tabelas e região viva.
3. Inspecionar `aria-label`, `title`, `<text>` do SVG e tabelas: nenhum montante real.
4. Alternar para “Mostrar valores”: retorno imediato, sem refetch/URL.
5. Recarregar/navegar e voltar: preferência restaurada para o usuário.
6. Com drawer aberto, alternar: máscara atualiza sem fechar.
7. Teclado/leitor de tela: `aria-pressed`, foco visível, “Valor oculto”.

**Evidência**: `value-visibility.md`, novos testes de componente/E2E, captura
`10-dashboard-values-hidden`.

### 7. Estados vazios, parciais e erro

1. Sem contas/conexões: apenas onboarding com uma CTA primária; nenhum `R$ 0,00` artificial.
2. Contas existentes, período sem movimentações: saldo preservado; resultado “Sem movimentações no
   período”; ações de período anterior/limpar filtros.
3. Filtros sem resultado: mensagem distinta e ação de limpar.
4. Erro do summary: `DashboardError` + retry; nenhum zero.
5. Erro de série/categorias: hero/resultado válidos + aviso parcial.
6. Loading: skeleton com dimensões finais; sem salto relevante.

**Evidência**: `Dashboard.test.tsx`, `dashboard.spec.ts`, capturas de estados.

### 8. Performance e contrato

1. `QueryBudgetIT.dashboardResumeDentroDoOrcamentoDeConsultas` continua `< 80`.
2. O hero usa o summary; apenas o gráfico ativo consulta; abrir drawer não refaz summary.
3. `npm run openapi:check` limpo; `schema.d.ts` regenerado.
4. `./mvnw verify` sem novas falhas (KF-001–KF-003 preexistentes).
5. `npm run verify`, `format:check`, `test:e2e` e axe sem regressões.

**Evidência**: `QueryBudgetIT`, `openapi:check`, logs de CI/execução local.

## Evidência visual antes/depois

- Antes: `npm run screenshots -- --grep "10-dashboard|10-navigation"` (17 capturas existentes de Dashboard + novas variantes F03; baseline atual
  `specs/002-baseline-inventory/baseline/visual/` não deve ser reescrita) e registro em
  **1440/1024/390 light/dark** para as rotas afetadas.
- Depois: mesmas entradas de Dashboard + capturas novas de navegação mobile e valores ocultos, em
  **1440/1024/390 light/dark**.
- Comparar apenas Dashboard/navegação; registrar hashes e diferenças no artefato da F03.
- Não criar screenshots manuais; usar `client/screenshots-output/` e o harness.

## Validação manual de usabilidade

- SC-001, SC-013 e SC-014 são métricas de resultado com pessoas em teste; os testes automatizados
  cobrem o comportamento, não os percentuais. Registrar protocolo, amostra e resultado — ou
  classificar explicitamente como validação pós-entrega — em `specs/005-navigation-dashboard-simplified/evidence/validation.md`.

## Critérios de saída

- [ ] 5 grupos, 13 destinos, URLs/deep links preservados.
- [ ] Primeira dobra ≤ 4 blocos primários em 1280/390; capturas 1440/1024/390 light/dark.
- [ ] Um único gráfico visível; detalhes sob demanda.
- [ ] Cobertura e frescor independentes; parcial nunca é “total”.
- [ ] Atenção inclui fatura próxima; “sem categoria” fica secundária.
- [ ] Filtros na URL, back/forward/reload/cópia preservados.
- [ ] Ocultação cobre texto, gráficos, tooltips, tabelas, aria e região viva.
- [ ] `QueryBudgetIT` < 80; `openapi:check` limpo; testes/axe/screenshots sem regressões.
