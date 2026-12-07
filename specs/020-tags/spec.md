# Especificação — Tags em transações

**F16 · 020-tags · 07/12/2026** · Branch `feature/simplificacao-conveniencia` · Pronta para planejamento. Origem na seção F16 do [plano técnico de simplificação](../../docs/plans/Delta%20Finance%20%E2%80%94%20Plano%20t%C3%A9cnico%20de%20implementa%C3%A7%C3%A3o%20%28simplifica%C3%A7%C3%A3o%29.md).

## Cenários de usuário e aceitação

### US1 — Marcar compras e descobrir quanto gastei com café (P1, MVP)

Tenho compras de café lançadas em categorias diferentes. Quero reunir essas compras e ver o total do mês, mantendo a categoria que já uso no orçamento.

1. Em Transações, abro o seletor de uma compra de R$ 12, escolho **Criar tag “café”** e salvo. A linha e o detalhe mostram “café”. Na compra de R$ 18 que já tem a tag “trabalho”, acrescento “café”. Vejo as duas tags depois de recarregar.
2. Seleciono “café” no filtro visível junto a Categoria. No mês com essas duas compras e uma terceira de R$ 40 sem a tag, vejo dois lançamentos, R$ 30 em saídas e a barra de R$ 30 no mês correspondente. Uma compra de R$ 9 marcada no mês anterior aparece na barra daquele mês. A navegação entre meses conserva o filtro.
3. Retiro “café” da compra de R$ 18. Sobram R$ 12 no recorte. A compra de R$ 18 conserva “trabalho”, sua categoria, seu valor e seu efeito no orçamento geral. Posso deixar uma transação com zero tags.
4. Ao combinar tag, categoria, conta ou busca, obtenho a interseção dos filtros. Ao reabrir o endereço, vejo o mesmo recorte. O total considera todas as páginas. A composição do relatório identifica as origens que contribuíram.

**Teste independente** — Usar os quatro lançamentos acima, criar o rótulo no próprio seletor e conferir a lista, a composição, o total e os 12 meses antes e depois de remover uma associação.

### US2 — Organizar minhas tags (P2)

Quero ajustar o nome e a cor dos rótulos que já uso e retirar os que perderam a utilidade. Uma única alteração deve valer em todas as compras associadas.

1. Em **Configurações → Categorias**, crio “Viagem”, renomeio para “Férias” e altero sua cor. As compras vinculadas passam a mostrar o nome e a cor escolhidos. O texto permite identificar a tag quando a cor não é perceptível.
2. “ Café ” e “CAFÉ” representam o mesmo nome para o titular. Criar ou renomear para um nome ocupado informa o conflito e preserva as escolhas anteriores. Outro titular pode usar o mesmo nome.
3. Arquivo uma tag. O histórico ainda mostra os vínculos e pode ser filtrado pela tag arquivada. Ela sai das opções para novas marcações. Posso reativá-la.
4. Ao confirmar **Excluir tag**, vejo que os vínculos serão removidos. Depois da exclusão, as transações e suas demais tags continuam disponíveis. O nome volta a estar livre.

**Teste independente** — Partir de duas transações com uma tag comum, editar, arquivar, reativar e excluir. Conferir os dois lançamentos e verificar o isolamento usando outro titular.

### US3 — Adicionar ou remover uma tag em lote (P3)

Quero marcar várias compras de uma viagem sem abrir cada uma e poder desfazer uma escolha errada.

1. Seleciono transações individuais ou todos os resultados de um filtro com exceções. Escolho **Adicionar tag** ou **Remover tag**, reviso a quantidade que mudará e confirmo. Quem já estava no estado solicitado conserva seus vínculos.
2. Filtro “café” e adiciono “trabalho” a todos os resultados, exceto uma linha. Só as selecionadas ganham “trabalho”. Também posso remover “café” do conjunto filtrado por “café”, inclusive quando ocupa várias páginas.
3. Ao desfazer no prazo do lote, a presença da tag-alvo volta ao estado anterior nos itens elegíveis. Uma edição posterior é preservada, e o resultado informa os itens pulados. Se a tag foi excluída, o lote explica por que a operação ficou indisponível.

**Teste independente** — Usar um conjunto misto de quatro transações, uma exceção e um item já no alvo. Aplicar, editar posteriormente um item e desfazer. Conferir os vínculos um a um.

### Casos de borda

- Uma tag marca o lançamento inteiro. Se o recibo do mercado tem café e outros produtos numa única transação de R$ 40, marcar essa transação atribui os R$ 40 ao recorte. A descrição do banco e a categoria permanecem disponíveis.
- A competência das parcelas acompanha a compra de origem em cada vencimento. Um reembolso vinculado é um lançamento próprio. Quando marcado, pode abater segundo as regras vigentes do recorte. A marcação da compra, por si só, não atribui tags ao crédito nem ao pagamento da fatura.
- Transferências internas, pendentes, ignoradas e moedas estrangeiras preservam o tratamento financeiro vigente. Uma tag sem movimentação no período apresenta resultado vazio ou zero conforme os dados e mantém os meses anteriores consultáveis.
- Se um vínculo especificado for inválido, a gravação inteira falha e a seleção anterior pode ser consultada. Repetir uma gravação concluída não duplica tags. Falha de gravação ou sessão expirada permite retomar após recarregar o estado efetivo.

## Requisitos

### Requisitos funcionais

- **FR-001** — Cada titular pode criar tags próprias com nome e cor, inclusive durante a edição das tags de um lançamento. Cada nome é único entre suas tags ativas e arquivadas.
- **FR-002** — Uma transação manual ou importada pode ter zero, uma ou várias tags. O titular pode revisar e substituir o conjunto completo. Os rótulos aparecem na linha e no detalhe e sobrevivem à reimportação da mesma transação.
- **FR-003** — O filtro por uma tag fica visível junto de Categoria, combina com os filtros existentes e persiste na navegação por endereço e mês. A lista, os totais, as barras e o detalhe dos relatórios respeitam o recorte compatível.
- **FR-004** — Com uma tag ativa no filtro, Transações mostra entradas, saídas, resultado, exclusões aplicáveis e saídas nos últimos 12 meses, ainda que a busca e a categoria estejam vazias. Cada contribuição financeira é contada uma vez no recorte.
- **FR-005** — Editar, arquivar, reativar e excluir em Configurações → Categorias deve produzir os resultados da US2. O titular pode filtrar o histórico arquivado e retirar a tag de um lançamento previamente marcado.
- **FR-006** — Os dois modos de lote permitem escolher uma tag-alvo independente da tag usada como filtro, com a prévia, confirmação, seleção, exceções, resultados e desfazer da US3.
- **FR-007** — Adicionar, remover, renomear ou excluir tags preserva categorias, regras de categorização, valores efetivos, saldos, faturas e totais sem filtro. As tags exprimem uma escolha manual do titular.
- **FR-008** — Só o titular autenticado pode consultar e alterar seu catálogo e seus vínculos. Um identificador pessoal alheio recebe a mesma resposta que um inexistente. O nome é dado pessoal protegido, inclusive em registros de diagnóstico.
- **FR-009** — A exportação pessoal inclui catálogo e associações identificáveis. A exclusão da conta elimina ambos para aquele titular. A manutenção das chaves preserva leitura, unicidade do nome e integridade dos vínculos.
- **FR-010** — Filtro, criação, edição e lote funcionam por teclado e com leitor de tela. A interface confirma o resultado de ações, distingue carregamento, falha e vazio e respeita a máscara de valores.

### Entidades principais

**Tag** é um rótulo nomeado, colorido e privado de um titular, ativo ou arquivado. **Vínculo** associa uma tag a uma transação do mesmo titular. **Lote** registra a tag-alvo, a seleção conferida e quais vínculos foram efetivamente alterados.

## Critérios de sucesso

| ID | Resultado verificável |
| --- | --- |
| SC-001 | Na US1, selecionar a tag a partir da lista visível leva até duas ações. As saídas do mês são R$ 30, as do mês anterior são R$ 9 e, após retirar a associação de R$ 18, as do mês selecionado são R$ 12. |
| SC-002 | Em uma consulta com mais de uma página, o total é igual à soma das contribuições elegíveis no mesmo recorte. Uma compra com duas tags aparece uma única vez ao filtrar por qualquer uma delas. |
| SC-003 | Após editar, arquivar e reativar, 100% dos vínculos originais são recuperáveis. Após excluir, há zero vínculos com a tag removida e variação de R$ 0,00 no saldo, na fatura e no orçamento geral. |
| SC-004 | Em um lote com exceções e estados mistos, todas as alterações se restringem à seleção confirmada. O desfazer restaura todos os itens ainda elegíveis e identifica conflitos. |
| SC-005 | Dois titulares podem usar “café”. Após reimportar, rotacionar chaves e exportar, cada um identifica somente suas tags e vínculos. A exclusão da conta de um preserva todos os dados do outro. |

## Premissas e dependências

A F08 fornece as somas e a série, e a F15 fornece a regra para lançamentos ignorados e o fluxo de lote. O filtro aceita uma tag por vez. Arquivar preserva a história e reserva o nome. Excluir remove os vínculos e libera o nome. A atribuição é por transação; rateio de um recibo por produto, tags em regras automáticas e filtros novos em Orçamento ou Início ficam fora da F16.
