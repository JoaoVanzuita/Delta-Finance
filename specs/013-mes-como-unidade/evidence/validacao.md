# Validação da F09

Base F08 em `5335a39`. A implementação usa o contrato de leitura presente no
checkout e as fixtures sintéticas de sessão, transações e recorrência.

| Verificação | Resultado |
| --- | --- |
| Cliente `npm run verify` | TypeScript, ESLint, Vitest (613 aprovados), build e OpenAPI aprovados. |
| `npm run format:check` | Prettier aprovado. |
| OpenAPI | Validação aprovada e tipos gerados idênticos aos do checkout. |
| Playwright · roteiro principal | 61 aprovados em Chromium, incluindo navegação, períodos, limites inclusivos, composição e matriz de acessibilidade. |
| Playwright · Transações | 1 aprovado, com busca mensal, filtros, detalhe e correção. |
| Maven `./mvnw verify` | Build aprovado com Docker. 302 testes unitários e 567 testes de integração aprovados. O teste de desempenho `SearchPerformanceIT` foi pulado pela configuração existente. |
| Isolamento | `FinalIsolationIT` aprovado. No navegador, o detalhe indisponível permite retomar a composição ou a lista e a sessão expirada redireciona ao login. |
| Projeção financeira | Os 13 testes de `TransactionSummaryIT` passaram. A regressão no navegador conferiu o valor por categoria em Transações, Dashboard, Orçamento e composição, com limites e revisão verificados nas requisições correspondentes. |
| Acessibilidade | Axe aprovado nas quatro telas, quatro larguras e dois temas. Teclado, foco e capturas registrados. Leitura manual com tecnologia assistiva pendente. |

## Revisão da entrega

Aplicação de [docs/review-checklist.md](../../../docs/review-checklist.md). As
consultas usam as chaves compartilhadas e as datas são formatadas por `lib/format`.
As novas derivações são de datas civis. Valores, classificação, cobertura e
autorização continuam vindo do servidor. O código conserva a seleção paginada e
usa as consultas de detalhe por ID e a revisão da composição. As telas exibem
carregamento, erro, vazio e o conteúdo do recorte ativo. A auditoria visual usa
exclusivamente fixtures sintéticas. O contrato HTTP e as migrações permanecem os
da base.

Os padrões de exclusão existentes atendem aos diretórios e saídas usados na
execução. O cliente é privado. A feature não introduz artefatos de publicação.

## Avisos preexistentes

- O lint de OpenAPI reporta ambiguidade entre `/transactions/{id}/category-history`
  e `/transactions/category-batches/{id}`.
- O ESLint reporta três avisos de Fast Refresh em `DashboardDrillDownDrawer.tsx`
  e `ValueVisibilityContext.tsx`.
