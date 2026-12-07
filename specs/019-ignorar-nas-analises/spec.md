# Especificação da F15 — Ignorar nas análises

**Feature** `019-ignorar-nas-analises` · **Branch** `feature/simplificacao-conveniencia` · **Criada em** 06/12/2026 · **Status** Especificada para planejamento.

**Origem** — Fase 3, F15 do [plano técnico de simplificação](../../docs/plans/Delta%20Finance%20%E2%80%94%20Plano%20t%C3%A9cnico%20de%20implementa%C3%A7%C3%A3o%20%28simplifica%C3%A7%C3%A3o%29.md).

## Cenários de usuário e aceitação

### US1 — Tirar uma movimentação do resultado pessoal (P1, MVP)

Paguei uma compra de outra pessoa no meu cartão. Quero consultar o que devo ao banco e, ao mesmo tempo, ver quanto gastei comigo. Posso corrigir essa escolha depois. Esta história entrega a regra financeira e a ação individual completa.

1. Dadas duas compras de R$ 80 e R$ 20 na mesma categoria e fatura, quando escolho **Ignorar nas análises** no menu da compra de R$ 80, então a fatura e o extrato continuam mostrando as duas compras. No mesmo mês de vencimento, Transações, Início, categoria, composição e realizado do orçamento mostram R$ 20 em despesas.
2. Quando abro a compra marcada no detalhe e escolho **Incluir nas análises**, a despesa volta a R$ 100 e as duas compras voltam à composição das despesas. As mesmas ações estão disponíveis pela linha e pelo detalhe.
3. Dado um crédito bancário efetivo de R$ 50, quando o ignoro, as entradas e o resultado do mês diminuem R$ 50. A linha do extrato, o valor do crédito e o saldo bancário continuam consultáveis.
4. Dada uma compra importada marcada, quando a instituição atualiza o lançamento e o titular exporta seus dados, a escolha continua ativa, aparece no arquivo pessoal e a alteração da escolha tem histórico.

**Teste independente** — Comparar as mesmas telas com o mesmo recorte antes de marcar, depois de marcar e depois de incluir a compra. Conferir valores, composição, série mensal e fatura nas três leituras.

### US2 — Saber o que ficou fora e encontrar a transação (P2)

Quero explicar um total consultando os lançamentos que eu mesmo tirei das análises. A contagem e o filtro permitem conferir a escolha mesmo em uma lista paginada.

1. Dadas duas movimentações marcadas e outra pendente, a barra de totais do recorte indica “2 ignoradas”. Ao ativar **Mais filtros → Ignoradas**, vejo somente as marcadas. O resumo do filtro mostra duas ignoradas e contribuição zero.
2. Quando combino o filtro com conta, período ou busca e reabro o endereço, a lista e a contagem refletem o mesmo recorte. Se incluo novamente a última marcada, a lista filtrada apresenta o estado vazio.
3. Quando uso teclado, tema escuro ou máscara de valores, identifico cada linha marcada pelo texto **Ignorada** e consigo abrir a ação inversa.

**Teste independente** — Partir de transações já marcadas, conferir o total entre páginas, combinar filtros e encontrar a linha marcada pelo texto.

### US3 — Aplicar e desfazer a escolha em lote (P3)

Quando adiantei várias despesas, quero revisar a seleção uma vez e mudar seu tratamento em conjunto. Posso também incluir de volta um grupo.

1. Dada uma seleção com lançamentos já marcados e desmarcados, a prévia indica o estado pretendido e quantos mudarão. Ao confirmar, só os que precisam mudar recebem correção. A categoria de cada item é preservada.
2. Dado um filtro com mais de uma página, ao selecionar todos os resultados e retirar uma linha da seleção, a prévia e a aplicação respeitam a seleção inteira e a exceção.
3. Ao desfazer dentro da janela de 24 horas, cada item aplicado e ainda compatível recupera seu estado anterior. Uma edição posterior é preservada e o resultado identifica os itens pulados. Se a prévia estiver vencida ou desatualizada, o titular pode gerar outra.

**Teste independente** — Com três itens em estados mistos e um quarto fora da seleção, simular prévia, aplicação e desfazer. Conferir estados individuais, correções, totais e a linha excluída da seleção.

### Casos de borda

- Uma compra parcelada afeta cada mês de vencimento. Se todas as compras detalhadas forem ignoradas, a despesa detalhada do cartão zera. O valor oficial da fatura continua disponível em Contas e cartões.
- Uma movimentação já fora do resultado (transferência própria, pendência ou outra moeda) pode receber a marca. Ela aparece uma vez como ignorada no recorte. Ao incluí-la de volta, reaplicam-se as regras originais.
- Um reembolso vinculado só abate despesa elegível. Marcar a compra impede o crédito de abater outras compras. Marcar apenas o reembolso retira seu abatimento. O vínculo e os registros bancários são preservados.
- Diante de falha de gravação ou de sessão expirada, a interface informa o resultado e permite retomar a operação. Repetir o mesmo estado preserva o histórico de mudanças efetivas.

## Requisitos

### Requisitos funcionais

- **FR-001** — O titular pode marcar ou incluir novamente uma transação manual ou importada pelo menu da linha e pelo detalhe. Transações preexistentes e novas começam incluídas nas análises conforme suas regras financeiras.
- **FR-002** — A escolha deve afetar entradas, saídas, resultado, categorias, série, realizado e disponível do orçamento, composição dos indicadores e totais filtrados de Transações. O resultado de cada tela deve ser rastreável no mesmo recorte.
- **FR-003** — O extrato, o saldo, os valores, os itens e o estado de pagamento da fatura devem preservar o fato financeiro. Espelhos e parcelas seguem a escolha da transação de origem em cada mês de análise.
- **FR-004** — A lista padrão mostra as marcadas, esmaecidas e com o texto “Ignorada” legível. O filtro “Ignoradas” pode ser combinado com os demais filtros e preservado no endereço.
- **FR-005** — A barra informa quantas transações distintas do recorte estão ignoradas, inclusive em outras páginas. A contagem usa um único motivo por transação marcada e distingue singular e plural.
- **FR-006** — Toda mudança efetiva tem histórico, prevalece em nova importação e consta no estado atual exportado pelo titular. A ação inversa restaura a elegibilidade segundo os dados vigentes.
- **FR-007** — Seleção explícita e todos os resultados com exceções permitem ignorar e incluir em lote, com prévia, aplicação, resultado por item e desfazer nas condições atuais do lote.
- **FR-008** — A mudança confirmada, individual ou em lote, deve atualizar as telas afetadas e a composição do orçamento. Uma composição aberta sobre dados antigos deve poder ser recarregada.
- **FR-009** — Somente o titular autenticado consulta, marca, exporta ou desfaz. Um recurso de outro titular e um recurso inexistente produzem a mesma resposta. A marca é uma preferência pessoal de análise, e os dados financeiros e o histórico mantêm sua proteção atual.

### Entidades

- **Transação** — movimentação de um titular, com valor, conta, data, categoria e escolha de participação nas análises.
- **Item de fatura** — representa a compra ou parcela no ciclo do cartão. Um item vinculado acompanha a escolha da compra.
- **Correção e lote** — registram a mudança efetiva e, no lote, quais transações foram selecionadas, alteradas e revertidas.

## Critérios de sucesso

| ID | Resultado verificável |
| --- | --- |
| SC-001 | No exemplo de R$ 100, todas as visões de despesa do mesmo recorte passam a R$ 20 e voltam a R$ 100. A diferença no saldo e no total da fatura é R$ 0,00 nas três leituras. |
| SC-002 | A compra de terceiro pode ser ignorada em duas ações a partir da linha visível. Cada linha marcada é identificável por texto, inclusive com valores ocultos. |
| SC-003 | Duas marcadas produzem “2 ignoradas” em todo o recorte, mesmo com paginação. No filtro exclusivo, ambas têm contribuição zero e continuam consultáveis. |
| SC-004 | Após duas importações da mesma janela e exportação, a preferência de cada transação do cenário coincide com a última escolha. Repetir a escolha produz zero correções adicionais. |
| SC-005 | No lote misto, 100% dos itens aplicados e elegíveis ao desfazer recuperam seu estado anterior. Há zero alterações nos itens fora da seleção e nos de outro titular. |

## Premissas e dependências

A F15 depende dos totais da F08 e usa a competência de cartão e a reconciliação vigentes. Opera sobre dados locais mesmo quando a instituição está indisponível. A marca é por transação. Um pagamento de fatura que representa saída no recorte só da conta pagadora conserva o tratamento próprio desse pagamento. A F15 abrange a escolha individual e em lote. Tags, regras automáticas para ignorar e alterações manuais de itens sem transação de origem ficam para outros escopos.
