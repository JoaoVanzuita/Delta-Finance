# Plano de implementação — Ignorar nas análises

**F15 · 019-ignorar-nas-analises · 06/12/2026** · Branch de trabalho `feature/simplificacao-conveniencia` · [Especificação](spec.md)

## Resumo

Guardar a escolha na transação e aplicá-la ao montar as entradas analíticas, antes de somar receitas, ratear abatimentos ou calcular o orçamento. A fatura continua representando a dívida real. Por exemplo, ignorar uma compra de R$ 80 em uma fatura de R$ 100 reduz a despesa analisada para R$ 20. O titular vê a compra no extrato, entende sua exclusão e pode incluí-la novamente.

## Contexto técnico

| Área | Decisão |
| --- | --- |
| Plataforma | Monólito modular Java 25 e Spring Boot 4.1, PostgreSQL e Flyway. Aplicação web React 19, TypeScript, TanStack Query e Vite. Deploy self-hosted atual. |
| Autoridade de cálculo | `reporting` produz as linhas, exclusões, motivos e revisão. `budgets` consome a projeção. A interface envia intenções e apresenta as respostas. |
| Escala e custo | Preservar o teto de 20 mil linhas da F08 por padrão, a série de 12 meses, a paginação e o teto configurável de lote (10 mil candidatos por padrão). Usar o índice parcial para filtrar o titular e carregar as origens em conjunto quando necessário. Verificar o orçamento de consultas inclusive para parcelas. |
| Compatibilidade | Mudança aditiva para transações e leitura de lotes existentes. Conferir o próximo número livre de migração e ADR antes de integrá-los. As integrações bancárias e o processamento de faturas continuam usando os fatos completos. |
| Testes | JUnit, PostgreSQL via Testcontainers, ArchUnit, Vitest, Testing Library, Playwright e axe. Cenários e comandos em [quickstart.md](quickstart.md). |

## Constitution Check

Checagem de desenho antes da pesquisa e após definir o modelo e o contrato, segundo a [constituição](../../.specify/memory/constitution.md).

| Princípios | Decisão que atende ao portão | Verificação na implementação |
| --- | --- | --- |
| I, II, XI · Integridade, unicidade e cálculo | Competência vigente, BRL e valores decimais no servidor. Excluir a origem e seus espelhos antes de somar e ratear. | Comparar F08, Início, Orçamento e composições com fatura, saldo, parcelas, reembolsos e moeda estrangeira. |
| III, IV, XIV · Titular, criptografia e auditoria | Titular vem da sessão. Metadado booleano em claro, correções cifradas e auditoria sanitizada. | Dois titulares, 404, reimportação, exportação, rotação e exclusão da conta. |
| V–IX · Módulos, compatibilidade, contrato e importação | Reusar serviços, endpoints, lote e contratos entre módulos. Migração nova preserva dados históricos. O provedor não é dono da marca. | Contrato primeiro, tipos regenerados, ArchUnit, migração em banco vazio e atualizado. Reprocessar a mesma janela. |
| X · Reversibilidade | Correção atômica por transição e versões de prévia/aplicação no lote. | PATCH repetido e misto, prévia obsoleta, corrida no apply, undo com edição posterior e retry parcial. |
| XII, XIII, XV · Experiência, testes e evidência | Ações reversíveis, rótulo textual e filtro persistente. Evidências sintéticas e documentação da semântica. | Teclado, axe, máscara, quatro larguras, testes cruzados, ADR e medição de passos. |

O desenho atende aos portões sem exceções. A comprovação por execução pertence às tarefas de implementação.

## Estrutura no repositório

| Caminho | Responsabilidade na F15 |
| --- | --- |
| `server/src/main/resources/db/migration/` | Coluna e índice, constraints de correção e lote e snapshots por item. |
| `server/src/main/java/com/deltafinance/transactions/` | Escrita, histórico, busca, listagem, visão efetiva e lotes. |
| `server/src/main/java/com/deltafinance/{reporting,budgets,invoices}/` | Classificação, série, exclusões e revisão. Validar a integridade do espelho e a leitura do orçamento pela projeção compartilhada. |
| `server/src/main/java/com/deltafinance/privacy/` | Exportação e ciclo de vida dos dados. |
| `client/src/features/{transactions,dashboard,budgets}/` e `client/src/lib/` | Menu, detalhe, rótulo, filtro, barra de totais, lotes e invalidação. |
| `specs/001-finance/contracts/openapi.yaml` e `client/src/lib/api/schema.d.ts` | Contrato canônico e tipos gerados durante a implementação. |

## Sequência de entrega

1. **Contrato e fundação.** Aplicar o [recorte da API](contracts/api.md) e a evolução do [modelo](data-model.md). Preservar o domínio das colunas e as constraints dos modos legados. Medir o fluxo atual antes da mudança.
2. **US1 · marca individual.** Integrar o campo ao histórico e exportação. Verificar as mudanças efetivas de um PATCH antes de publicar eventos que acionam espelhos. Na montagem compartilhada, representar a escolha como exclusão com origem, categoria e data de análise. Cobrir entradas, despesas, série, receitas diretas, pendências analíticas, meses anteriores, parcelas, tetos de abatimento e fatura oficial. A ação individual invalida consultas relacionadas assim que a gravação confirma.
3. **US2 · descoberta.** Adotar o mesmo seletor na listagem com e sem busca, detalhe, resumo e URL. Aplicar o filtro antes de paginar e na série inteira. Contar origens distintas em `excluded[]`, exibir o motivo na barra e nos detalhes de exclusão. Preservar a identificação da marca por teclado e com valores mascarados.
4. **US3 · lote.** Estender prévia, itens, aplicação e desfazer para aceitar um estado alvo. Congelar o recorte incluindo exceções e tratar candidatos já no alvo. Reusar a mesma semântica de correção da US1 e as proteções de concorrência do lote. A categoria, sua proveniência e a regra de classificação continuam sendo propriedades independentes desta escolha.
5. **Fechamento.** Executar o [roteiro de validação](quickstart.md), aplicar os gates locais e atualizar telas, funcionalidades e ADR. As [tarefas](tasks.md) detalham entregas e dependências.

A [pesquisa](research.md) documenta as diferenças entre o roteiro original e a branch. O [checklist de requisitos](checklists/requirements.md) registra a revisão da especificação.
