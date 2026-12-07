# Plano de implementação — Tags

**F16 · 020-tags · 07/12/2026** · Branch de trabalho `feature/simplificacao-conveniencia` · [Especificação](spec.md)

## Resumo

Adicionar um catálogo privado de tags e associações entre tags e transações. O caso mínimo entrega criação inline, marcação e filtro com total e histórico mensal. A análise usa a transação de origem para selecionar as contribuições de cada tag. Isso permite atribuir a mesma compra a “café” e “trabalho” e ainda somá-la uma vez em cada recorte.

## Contexto técnico

| Área | Decisão |
| --- | --- |
| Plataforma | Java 25, Spring Boot 4.1, PostgreSQL/Flyway, React 19, TypeScript, Vite e TanStack Query na instalação atual. |
| Contrato e persistência | Integrar o [recorte de API](contracts/api.md) ao OpenAPI central antes do código. Usar a próxima migração livre, hoje V037, para catálogo, vínculos, índices e extensão de lote. Nenhum backfill para lançamentos históricos. |
| Segurança e privacidade | Aplicar sessão, CSRF, escopo por titular, FKs compostas, cifragem com AAD individual, HMAC separado por finalidade e exportação controlada. |
| Limites e desempenho | Filtrar antes da contagem e paginação. Preservar os limites configuráveis da F08 e dos lotes (padrões de 20 mil linhas e 10 mil candidatos). Uma consulta em conjunto carrega os chips da página. Nas análises, buscar apenas as associações necessárias para selecionar as origens. |
| Testes e plataforma-alvo | JUnit/Testcontainers, ArchUnit, Vitest, Testing Library, Playwright e axe. Aplicação web self-hosted, desktop e mobile, sem dependência nova de serviço externo. |

## Constitution Check

Revisão prévia e após o desenho conforme a [constituição](../../.specify/memory/constitution.md).

| Princípios | Decisão de desenho | Evidência exigida durante a implementação |
| --- | --- | --- |
| I, II, XI · integridade e autoridade de cálculo | Usar a projeção vigente, competência das parcelas e contribuição monetária decidida pelo servidor. Marcar uma transação muda sua associação. | Reconciliar lista elegível, F08 e composição no mesmo recorte. Comparar os totais gerais, fatura e saldo antes e depois. |
| III, IV, XIV · isolamento e proteção | Titular obtido da sessão, nome cifrado, HMAC escopado, erros e auditoria sanitizados. | Dois titulares com nomes iguais, associações cruzadas, exportação, tombstone e rotação das chaves. |
| V–IX · arquitetura, persistência e contrato | Subpacote de categorias, FKs por titular, migração incremental, OpenAPI e tipos gerados. Tags pertencem à transação local reimportada. | ArchUnit, migração vazia e upgrade de V036, regressões de clientes/lotes e reimportação repetida. |
| X · explicabilidade e reversibilidade | PUT atômico e idempotente. Prévia congela a seleção. Undo verifica estado e versão. | Testes de concorrência, prévia vencida, aplicação parcial, retry e exclusão do alvo. |
| XII, XIII, XV · experiência e qualidade | Rótulo textual com cor acessível, filtro principal, feedback e manutenção em Configurações. | Cenários de teclado, máscara e axe nos quatro breakpoints, documentos e evidências antes/depois. |

Desenho compatível com os princípios, sem exceções. Os gates de execução estão no [roteiro](quickstart.md).

## Estrutura do projeto e sequência

1. **Preparação e fundação.** Gerar tipos a partir de `specs/001-finance/contracts/openapi.yaml`. Modelar catálogo e associação em `server/src/main/java/com/deltafinance/categories/tags/` e adaptar as constraints de V036 conforme o [modelo de dados](data-model.md). Incluir o catálogo no ciclo de privacidade e rotação antes de disponibilizar gravação em produção.
2. **US1 · criação, marcação e filtro.** Orquestrar o PUT em `transactions/application/`, mantendo a direção de dependências. Carregar chips para lista/detalhe em conjunto. Acrescentar o predicado de existência no SQL de listagem simples e busca indexada. Selecionar as origens do período e das parcelas por vencimento, preservando créditos, exclusões e contexto de fatura. Em `reporting/application/`, usar o mesmo recorte na F08, série e relatório, com categoria de destino após rateio. Em `client/src/features/transactions/`, integrar seletor com criação inline, chips, filtro principal e barras.
3. **US2 · gestão.** Reusar a seção de Categorias em Configurações. PATCH gerencia nome, cor e arquivamento. DELETE elimina catálogo e vínculos com confirmação. Atualizar os leitores que já estavam abertos. Se uma URL apontar para tag removida, informar indisponibilidade e oferecer limpar o filtro.
4. **US3 · operações em lote.** Estender `CategoryBatchService` e `client/src/features/transactions/components/BatchPreviewDialog.tsx`. Usar o filtro da lista para “todos os resultados” e tag-alvo independente. Revalidar alvo e versão durante apply/undo. Preservar a categoria e a preferência da F15 em todos os caminhos.
5. **Verificação e documentação.** Conferir desempenho, segurança e invariantes nos testes de integração e na UI. Registrar casos executados em `specs/020-tags/evidence/` durante a implementação e atualizar telas, funcionalidades e runbooks pertinentes.

A [pesquisa](research.md) registra os pontos de integração e as alternativas avaliadas. A [lista de tarefas](tasks.md) organiza os incrementos por história.
