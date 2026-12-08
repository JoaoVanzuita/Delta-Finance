# Especificação F20 — Metas simples

**Feature** `022-metas-simples` · **Data** 07/12/2026 · **Estado** Implementada em 08/12/2026 · **Dependência** F11, navegação de Planejamento.

O titular quer responder “quanto já guardei e quanto falta?” em Planejamento → Metas. Cada meta acompanha uma conta, um investimento ou um valor informado pelo titular. [Plano técnico, F20](../../docs/plans/Delta%20Finance%20%E2%80%94%20Plano%20t%C3%A9cnico%20de%20implementa%C3%A7%C3%A3o%20%28simplifica%C3%A7%C3%A3o%29.md#f20--metas-simples)

## Cenários de uso e aceitação

### US1 — Criar e atualizar uma meta com uma fonte (P1, MVP)

Quero dar nome ao objetivo, informar o valor-alvo, escolher a fonte e, se quiser, definir um prazo. Essa é a jornada principal. **Teste independente:** criar uma meta de cada origem, atualizar a fonte e reabrir a lista.

1. Com R$ 1.200 em uma conta própria, ao criar “Reserva” com alvo de R$ 3.000 vejo R$ 1.200 guardados e R$ 1.800 restantes. Após o saldo passar a R$ 1.350, a meta acompanha esse saldo.
2. Com uma posição de R$ 3.200 e alvo de R$ 3.000, vejo os R$ 3.200 integrais, a barra em 100% e R$ 0 restantes. O mesmo vale para uma conta.
3. Ao trocar o valor manual de R$ 200 para R$ 350, a meta passa a R$ 350. Nenhum lançamento é criado. Uma segunda meta tentando usar a mesma conta recebe indicação de que a fonte já está em uso.
4. Ao pausar ou arquivar uma meta, o progresso exibido fica congelado. Ao reativá-la, volto a acompanhar a fonte. Posso editar ou excluir minhas metas pelas ações já existentes.

### US2 — Entender o prazo e a evolução (P2)

Quero abrir o detalhe e saber o que falta, quanto guardar por mês e quais meses têm observação da minha fonte. **Teste independente:** abrir uma meta com prazo e dois fechamentos mensais conhecidos separados por uma lacuna.

1. Em 7 de dezembro, com R$ 1.000 por guardar até 10 de fevereiro, vejo R$ 333,34 por mês, considerando dezembro, janeiro e fevereiro. Se o prazo for hoje, todo o restante cabe no mês corrente. Sem data, a indicação mensal fica ausente. Com prazo vencido e saldo insuficiente, vejo “Prazo vencido”.
2. Se a fonte tem registro de R$ 900 em setembro e R$ 1.200 em novembro, vejo as duas datas e valores. Outubro aparece sem observação. A data de referência distingue o fechamento do valor atual.
3. Uma meta manual apresenta o valor informado e explica que a fonte não tem histórico patrimonial mensal. Ao trocar uma conta por outra, o saldo passado da nova conta só pode aparecer a partir da data do vínculo atual.

### US3 — Reencontrar as metas após a atualização (P1 para publicar)

Quem já usa metas precisa reconhecer cada objetivo e entender como o progresso passou a funcionar. **Teste independente:** atualizar uma base com metas antigas, conferir valores antes e depois e abrir a mesma meta em duas sessões.

1. Uma meta com uma única alocação de 100% de conta ou posição elegível passa a acompanhar o saldo integral dessa fonte, inclusive acima do alvo. Nome, alvo, prazo e estado de pausa ou arquivamento são preservados.
2. Uma meta de patrimônio líquido com R$ 8.245,32 de progresso vira manual com R$ 8.245,32. O mesmo princípio vale para várias alocações, valor fixo, percentual parcial, item patrimonial manual ou ausência de alocações. Na primeira abertura, o titular vê o motivo e pode atualizar o valor. Após confirmar a leitura, o aviso deixa de aparecer inclusive em outro dispositivo.
3. Duas metas antigas que apontariam para a mesma fonte mantêm no máximo um vínculo automático. A mais antiga elegível fica com o vínculo. A outra recebe seu próprio progresso anterior como valor manual e o aviso. Uma meta pausada conserva o valor já congelado.
4. Se um valor indispensável à conversão não puder ser recuperado com segurança, o processo registra a pendência, conserva os dados e permite retomar. Repetir a conversão preserva o valor e a confirmação do aviso.

### Casos de borda

- Um saldo conhecido igual a zero é exibido como zero. Saldo negativo conhecido equivale a zero guardado e a interface identifica que a conta está negativa. Uma origem ausente, excluída ou sem valor confiável exibe indisponibilidade. Um último valor válido desatualizado vem com sua referência.
- A escolha de origem aceita conta de saldo (bancária, dinheiro ou carteira) ou posição elegível do titular em BRL. Cartão, passivo, ativo patrimonial manual e saldo em moeda desconhecida ou estrangeira ficam fora do seletor.
- Após ultrapassar o alvo, o restante e a parcela mensal na vigência do prazo valem zero. Histórico mensal sem observações é apresentado como tal. A máscara de valores também cobre o detalhe, a evolução e os textos acessíveis.
- O titular pode editar duas metas simultaneamente. A mesma fonte só pode ficar vinculada a uma delas. A tentativa de usar ou consultar um recurso de outra pessoa recebe o mesmo resultado de um recurso inexistente.

## Requisitos

### Requisitos funcionais

- **FR-001** Criar e editar em quatro campos lógicos: nome, alvo positivo em reais, data opcional e fonte. O campo fonte contém a escolha da conta, da posição ou a quantia manual não negativa. Remover tipos de objetivo, regras, alocações e capacidade do fluxo.
- **FR-002** Calcular o guardado pela totalidade do saldo elegível observado ou pelo último valor manual informado. Distinguir indisponível, desatualizado e zero. Vincular uma fonte uma única vez por titular.
- **FR-003** Exibir no detalhe origem, guardado, percentual, quanto falta e, quando aplicável, quanto guardar por mês, segundo US2. Listar, editar, pausar, reativar, arquivar e excluir continuam disponíveis.
- **FR-004** Apresentar a evolução mensal de fontes com registros existentes para a vigência do vínculo. Meses sem registro, valores manuais e substituição da fonte seguem US2. A consulta de metas dispensa paginação diária.
- **FR-005** Migrar cada meta conforme US3, preservando identificação, alvo, prazo e valor congelado das pausadas/arquivadas. Preservar os dados descritivos antigos na exportação pessoal.
- **FR-006** Identificar cada conversão para manual com aviso na primeira abertura daquela meta. A confirmação pertence ao titular e pode ser repetida com segurança.
- **FR-007** Disponibilizar dados novos e registros antigos na exportação pessoal durante a transição. A retirada dos registros de alocação e histórico diário só poderá ocorrer em migração posterior à exportação verificada. A exclusão dos dados pelo titular continua abrangendo os dois formatos.
- **FR-008** Restringir consultas, vínculos, alterações e avisos ao titular autenticado. Proteger nomes e quantias armazenados e respeitar a preferência de ocultação em lista, detalhe e histórico.
- **FR-009** Toda ação sobre metas afeta apenas o planejamento. Criar, atualizar, converter ou excluir uma meta preserva saldos, investimentos, patrimônio, transações e totais das análises.

### Entidades do produto

| Entidade | Significado |
| --- | --- |
| Meta | Objetivo pessoal com alvo em BRL, prazo opcional, estado e uma fonte. |
| Fonte de progresso | Uma conta de saldo, uma posição de investimento ou uma quantia manual substituível. |
| Observação mensal | Valor datado daquela fonte no mês do vínculo, com indicação de lacuna ou desatualização. |
| Aviso de conversão | Explicação associada à meta cujo progresso anterior passou a ser manual. |

## Critérios de sucesso

- **SC-001** Criar e editar as três variantes pelo mesmo formulário de quatro campos lógicos. Nenhum cenário exige repartir um saldo ou escolher uma regra de progresso.
- **SC-002** Em uma abertura do detalhe, identificar o guardado, o restante e, havendo prazo vigente, o valor mensal. Os exemplos de US1 e US2 conferem até o centavo.
- **SC-003** Cada meta antiga aparece exatamente uma vez após a atualização. Em todos os casos de conversão para manual, o valor corresponde ao progresso válido no corte. Cada aviso confirmado permanece dispensado após novo acesso.
- **SC-004** Em uma série com meses faltantes e uma troca de fonte, cada valor mostrado corresponde a uma observação identificável da fonte vigente. Quantias ocultas permanecem ocultas com leitor de tela.
- **SC-005** Em testes com dois titulares, nenhum acesso cruzado tem êxito. Os totais financeiros de ambos antes e depois das operações de meta são iguais.

## Premissas e limites

A F11 já oferece Planejamento → Metas. A data civil segue São Paulo. Para um prazo vigente, contam-se os meses civis inclusivos e a parcela é arredondada para cima ao centavo. Pressupõe-se que a exclusividade do vínculo dure até troca da fonte ou exclusão da meta, inclusive em pausa e arquivamento. A meta manual é uma informação pessoal que o titular mantém. A série patrimonial existente não mede essa quantia. A retirada física das tabelas e a criação de uma série histórica própria para valores manuais ficam fora desta entrega.
