# Feature Specification — F08 · Totais e série mensal do filtro em Transações

**Feature Branch** · `feature/simplificacao-conveniencia`
**Created** · 2026-12-05
**Status** · Draft
**Input** · Em Transações, qualquer busca ou filtro mostra o total em reais: Entradas, Saídas e Resultado, além do que ficou fora e por quê. Com busca ou categoria ativa, aparecem também barras com as saídas dos últimos 12 meses. O total segue a mesma regra do Dashboard e do Orçamento: transferências entre contas próprias nunca entram, e a fatura do cartão conta uma vez só. Ela conta pelas compras quando o cartão está no recorte, e pelo pagamento quando só a conta pagadora está.

## Contexto da baseline

- **Hoje** · Transações devolve a página, o cursor, a contagem de resultados e a cobertura da busca. Buscar "café" mostra "N resultados", sem a soma em reais. Para saber quanto gastou, o titular precisa abrir o Dashboard, achar a categoria e abrir a composição. Isso não funciona para uma busca por texto.
- **Regra de gasto (ADR-0013, ADR-0016)** · Dashboard e Orçamento usam a mesma apuração. Ela exclui transferências entre contas próprias, movimentos de investimento, pagamentos de fatura, lançamentos pendentes e outras moedas. Reembolsos abatem a compra até o valor original. Desde a F19, compras de cartão contam no mês de vencimento da fatura.
- **Decisões do titular (05/12/2026)** · "O que saiu do seu bolso, sem contar duas vezes". Transferências entre contas próprias nunca alteram Entradas nem Saídas. O pagamento de fatura pode contar como saída, mas só quando as compras daquele cartão não estão no recorte. A mesma regra vale no Dashboard filtrado por conta. O Orçamento, que sempre usa todas as contas, não muda.
- **Guardrails aplicados** · G1 e G3: sync, importação e faturas ficam inalterados. G5: tudo escopado pelo titular. G6: sem dado real em fixture, log ou evidência. G7: OpenAPI e `schema.d.ts` sincronizados. Valores continuam cifrados em repouso, e as somas são feitas depois da decifragem.

## Clarifications

### Session 2026-12-05

- Decisões fechadas antes desta sessão, que não são reabertas: a semântica "sem contar duas vezes" (transferências fora; fatura uma vez, contextual ao recorte); compras de cartão no mês de vencimento da fatura (F19); a regra contextual também no Dashboard filtrado por conta; o Orçamento sem mudança.
- Lacunas resolvidas sem pergunta, com default registrado em Assumptions. **Revisar antes de `/speckit-implement`.**
  - **Período da lista.** Com um período escolhido, a lista passa a incluir as compras de cartão pelo mês de vencimento da fatura, para que lista e total fechem. Cada linha mostra a data da compra e "Fatura vence dd/MM".
  - **Agrupamento.** Não há cabeçalho por fatura na lista. O texto secundário "Fatura vence dd/MM" faz esse papel, como na composição da F19. O agrupamento visual fica para depois, se for pedido.
  - **Sem período.** Sem período, a lista continua mostrando todo o histórico, mas o total cobre só os últimos 12 meses e diz isso na própria barra.
  - **Nome do terceiro número.** "Resultado", como no Dashboard. "Saldo" continua significando saldo de conta.
  - **O que ficou fora.** Em vez de um filtro novo, a barra mostra um resumo curto do que ficou fora, por motivo.

## User Scenarios & Testing

### User Story 1 — Saber quanto gastei com uma busca (P1)

Como titular, quero buscar "café" em Transações e ver na hora quanto saiu no período, para não precisar montar a conta em outra tela.

**Por que P1** · É o caso real que motivou a feature e o número que mais falta hoje. Sem ele, a busca só conta linhas.
**Teste independente** · Com lançamentos sintéticos "Café Centro" (R$ 12, R$ 15 e R$ 9 no mês), um reembolso de R$ 5 vinculado a um deles e uma transferência entre contas próprias com "café" na descrição, buscar "café" no mês e conferir a barra de totais.

1. **Dado** três compras com "café" no mês, de R$ 12, R$ 15 e R$ 9, **quando** o titular busca "café" com o período do mês, **então** vê Saídas R$ 36,00, Entradas R$ 0,00 e Resultado −R$ 36,00 acima da lista.
2. **Dado** um reembolso de R$ 5 vinculado à compra de R$ 15, **quando** o titular repete a busca, **então** as Saídas passam a R$ 31,00. O reembolso aparece na lista e não soma como Entrada.
3. **Dado** uma transferência entre contas próprias com "café" na descrição, **quando** o titular busca "café", **então** ela aparece na lista, mas fica fora de Entradas e Saídas, e a barra mostra "Entre suas contas: R$ X".
4. **Dado** que a cobertura da busca está parcial ou sendo reconstruída, **quando** o titular busca, **então** o total aparece rotulado como parcial, com o mesmo aviso de cobertura que a lista já mostra.
5. **Dado** que a máscara de valores está ativa, **quando** o titular busca, **então** todos os valores da barra ficam mascarados, inclusive para leitores de tela.

### User Story 2 — Ver o mês anterior sem trocar de tela (P1)

Como titular, quero ver as saídas dos últimos 12 meses da minha busca ou categoria, para saber se o gasto está subindo.

**Por que P1** · O "antes" é a segunda pergunta mais frequente depois do total, e hoje exige repetir a busca mês a mês.
**Teste independente** · Com compras de "café" espalhadas por 12 meses sintéticos, buscar "café" e conferir as 12 barras.

1. **Dado** compras de "café" em vários meses, **quando** o titular busca "café", **então** vê 12 barras, uma por mês civil, terminando no mês do fim do período. Cada barra corresponde às saídas daquele mês.
2. **Dado** que a soma das barras de um mês é conferida com a busca restrita a esse mês, **quando** o titular compara, **então** os valores são iguais ao centavo.
3. **Dado** um filtro só de conta ou de tipo, sem busca nem categoria, **quando** o titular abre Transações, **então** as barras não aparecem e a barra de totais continua visível.
4. **Dado** que a máscara de valores está ativa, **quando** o titular vê as barras, **então** os valores ficam mascarados. A altura relativa das barras continua visível.

### User Story 3 — O total de Transações é o mesmo do Dashboard (P1)

Como titular, quero que o total de uma categoria em Transações seja igual ao valor da mesma categoria no Dashboard e no Orçamento, para confiar no número.

**Por que P1** · Dois números diferentes para o mesmo recorte destroem a confiança e anulam a simplificação.
**Teste independente** · Com o cenário sintético da F19 (cartão com fechamento no dia 25 e vencimento no dia 5), filtrar Transações por Alimentação em novembro e comparar com o Dashboard e o Orçamento de novembro.

1. **Dado** compras de cartão em outubro na fatura que vence em 05/11, **quando** o titular filtra Transações por novembro, **então** a lista inclui essas compras com a data da compra e "Fatura vence 05/11", e as Saídas incluem os valores delas.
2. **Dado** Alimentação com R$ 140,00 no Dashboard de novembro, **quando** o titular filtra Transações por Alimentação em novembro, **então** as Saídas são R$ 140,00.
3. **Dado** uma compra de R$ 300 parcelada em 3×, **quando** o titular filtra o mês da segunda parcela, **então** as Saídas incluem R$ 100 dessa parcela, e a barra informa "Inclui parcelas de compras anteriores: R$ 100,00".
4. **Dado** uma compra em dólar, **quando** o titular filtra o mês, **então** ela aparece na lista, não soma em Entradas nem em Saídas, e a barra mostra o valor separado na moeda original.
5. **Dado** um lançamento pendente, **quando** o titular filtra o mês, **então** ele aparece na lista e conta como fora do resultado ("pendente"), como no Dashboard.

### User Story 4 — Pagamento de fatura conta só quando as compras não estão no recorte (P2)

Como titular, quero que, ao filtrar só a conta corrente, o pagamento da fatura apareça como saída, como no extrato do banco. Com todas as contas, ele não deve somar de novo.

**Por que P2** · É a decisão de semântica tomada pelo titular. Sem ela, o filtro por conta corrente esconde a maior saída do mês, ou a soma com todas as contas conta a fatura duas vezes.
**Teste independente** · Com o cenário da F19 e o pagamento de R$ 150 da fatura de novembro pela conta corrente, comparar Transações e Dashboard com e sem filtro de conta.

1. **Dado** o pagamento de R$ 150 em 05/11 pela conta corrente, **quando** o titular filtra Transações pela conta corrente em novembro, **então** as Saídas incluem R$ 150 do pagamento.
2. **Dado** o mesmo cenário, **quando** o titular vê Transações com todas as contas em novembro, **então** as Saídas incluem as compras da fatura (R$ 150) uma única vez, e a barra mostra o pagamento como "Pagamento de fatura · compras já somadas", fora do total.
3. **Dado** o filtro pelo cartão, **quando** o titular vê novembro, **então** as Saídas são as compras da fatura, e o pagamento não aparece no recorte.
4. **Dado** o filtro pela conta corrente no Dashboard em novembro, **quando** o titular vê o resumo e as categorias, **então** as despesas incluem o pagamento de R$ 150, iguais às Saídas de Transações com o mesmo filtro.
5. **Dado** o Orçamento de novembro, **quando** o titular o abre, **então** nada muda: o pagamento continua fora, e as compras contam pela fatura.

### Edge Cases

| Situação | Resultado observável |
| --- | --- |
| Busca com mais de 20 mil lançamentos no recorte | O total não é calculado. A barra pede um período menor; a lista continua funcionando. |
| Sem período escolhido | A lista mostra todo o histórico. O total e as barras cobrem os últimos 12 meses, e a barra diz "Últimos 12 meses". |
| Período de um dia, semana ou intervalo livre | O total cobre exatamente o período. As barras mostram os 12 meses até o fim do período. |
| Filtro por status pendente | A lista mostra os pendentes. Entradas e Saídas ficam em zero, e a barra mostra quantos estão fora por serem pendentes. |
| Filtro por moeda estrangeira | Entradas e Saídas em BRL ficam em zero, e o total aparece separado na moeda escolhida. |
| Faixa de valor (mínimo e máximo) | O total respeita a mesma faixa aplicada à lista. |
| "Sem categoria" | O total é o do grupo "Sem categoria" do Dashboard no mesmo período. |
| Aporte ou resgate em conta de investimento | Fica fora de Entradas e Saídas, junto com "Entre suas contas", como no Dashboard. |
| Pagamento de fatura quando o filtro inclui a conta pagadora e o cartão | As compras contam, e o pagamento fica fora ("compras já somadas"). |
| Pagamento de fatura de um cartão em outra moeda | Fica fora do total em BRL, como qualquer valor em outra moeda. |
| Correção de categoria, lote, desfazer ou exclusão | A barra se atualiza junto com a lista, sem recarregar a página. |
| Compra de cartão sem fatura e cartão sem ciclo | Entra na data da compra, identificada como "Data estimada" (regra da F19). |
| Busca desabilitada ou índice indisponível | A lista mostra o erro atual da busca, e a barra não aparece. |
| Outro titular | Nenhum lançamento, total ou mês de outro titular é visível ou inferível. |

## Requirements

### Functional Requirements

- **FR-001 — Totais do recorte.** Para qualquer combinação de busca e filtros de Transações (texto, conta, categoria, sem categoria, status, tipo, origem, período, faixa de valor e moeda), o titular vê Entradas, Saídas e Resultado em BRL, calculados pela mesma apuração do Dashboard e do Orçamento.
- **FR-002 — Sem contar duas vezes.** Transferências entre contas próprias e movimentos de investimento nunca entram em Entradas nem em Saídas. Eles aparecem numa linha "Entre suas contas", com o valor movimentado.
- **FR-003 — Fatura contextual.** Se o cartão de uma fatura está no recorte de contas, a fatura conta pelas compras, e o pagamento fica fora, identificado como "Pagamento de fatura · compras já somadas". Se só a conta pagadora está no recorte, o pagamento conta como saída. Sem filtro de conta, todas as contas estão no recorte.
- **FR-004 — Mesma regra no Dashboard.** O resumo, as categorias, a série e a composição do Dashboard filtrados por uma conta aplicam a FR-003. Sem filtro de conta, o Dashboard não muda. O Orçamento não muda.
- **FR-005 — Mês de análise na lista.** Com período escolhido, a lista de Transações inclui as compras de cartão cuja fatura vence no período, mesmo que a data da compra seja anterior, e exclui as que vencem fora dele. A linha mostra a data da compra e o texto secundário da F19 ("Fatura vence dd/MM"). Compras de cartão ainda sem fatura e lançamentos de contas que não são cartão continuam pela própria data.
- **FR-006 — Reembolsos e parcelas.** Reembolsos vinculados abatem a compra até o valor original, como no Dashboard. Parcelas de compras feitas em meses anteriores entram nas Saídas do mês da sua fatura, e a barra informa o valor delas ("Inclui parcelas de compras anteriores").
- **FR-007 — O que ficou fora.** A barra mostra, de forma compacta, quantos lançamentos da lista ficaram fora do resultado e por quê: entre suas contas, pagamento de fatura, pendente, outra moeda e outros. Valores em outra moeda aparecem separados por moeda e nunca somam em BRL.
- **FR-008 — Série de 12 meses.** Com busca ou categoria ativa, o titular vê as saídas de cada um dos 12 meses civis (America/Sao_Paulo) que terminam no mês do fim do período, com a mesma regra dos totais. A série ignora o início do período, para mostrar o "antes".
- **FR-009 — Sem período.** Sem período escolhido, o total e a série cobrem os últimos 12 meses até hoje, e a barra declara isso.
- **FR-010 — Limite.** Acima de 20 mil lançamentos no recorte, o total não é calculado. O titular recebe uma mensagem pedindo um período menor, e a lista continua funcionando.
- **FR-011 — Cobertura da busca.** Se a cobertura da busca não está completa, o total é rotulado como parcial, com o mesmo texto de cobertura da lista.
- **FR-012 — Atualização.** Correções, lotes, desfazer, exclusão e lançamento manual atualizam a barra e as barras mensais junto com a lista.
- **FR-013 — Privacidade.** A máscara de valores cobre a barra e as barras mensais, inclusive em rótulos acessíveis. Tudo é escopado pelo titular autenticado, e o acesso cruzado não revela existência. Testes e evidências usam dados sintéticos.
- **FR-014 — Documentação.** Uma decisão de arquitetura registra o cálculo de totais de lista sobre a projeção de gastos, com o limite de linhas e a regra contextual da fatura. `docs/features.md` e `docs/screens.md` descrevem a barra, a série e a regra.

### Key Entities

- **Recorte** · Busca e filtros de Transações. É a mesma definição usada pela lista.
- **Totais do recorte** · Entradas, Saídas e Resultado em BRL, mais a contagem de lançamentos considerados.
- **Fora do resultado** · Grupos de lançamentos da lista que não somam, cada um com motivo, contagem e valor. Outras moedas vêm separadas por moeda.
- **Série mensal** · Saídas de cada um dos 12 meses civis que terminam no fim do período.
- **Mês de análise** · Mês em que um lançamento conta: a data do lançamento para contas e o vencimento da fatura para cartões (F19).

## Success Criteria

### Measurable Outcomes

- **SC-001** · "Quanto gastei com café neste mês" é respondido em no máximo 2 ações a partir de Transações: digitar a busca e ler a barra. Hoje são 5 ou mais.
- **SC-002** · Para o mesmo titular, período e filtros sem busca, as Saídas de Transações são iguais ao total de despesas do Dashboard. Com filtro de categoria, também são iguais à categoria no Dashboard e no Orçamento, ao centavo, em 100% dos cenários de aceitação e nos testes de invariante.
- **SC-003** · Nenhuma fatura de cartão é contada duas vezes em nenhum recorte de contas (cartão, conta pagadora, ambos ou todos) num intervalo de 12 meses com dados sintéticos.
- **SC-004** · O total de uma busca com até 2 mil lançamentos no recorte aparece em até 1 segundo no ambiente de referência. Com 20 mil lançamentos, aparece sem erro.
- **SC-005** · O resumo do Dashboard filtrado por conta não fica mais de 20% mais lento, e não ganha mais que uma consulta, em relação à baseline da F19.
- **SC-006** · Com a máscara ativa, nenhum valor da barra ou das barras mensais aparece no texto da página nem em atributos acessíveis.

## Assumptions

- O cálculo é feito sobre a mesma projeção de gastos do Dashboard (ADR-0013 e ADR-0016). Nenhuma soma é persistida.
- A série mostra só as saídas. É a pergunta frequente ("estou gastando mais?"); entradas por mês continuam no Dashboard.
- O limite de 20 mil lançamentos vem do plano técnico e é configurável.
- Tags (F16), ignorar nas análises (F15), seletor de mês global (F09) e a nova tela Início (F10) ficam fora desta feature. Quando chegarem, reaproveitam a barra e o endpoint de totais.
- A busca usa o índice cego existente, com a mesma cobertura e o mesmo limite de requisições.
- Em transição, uma compra de cartão ainda sem fatura, num cartão com ciclo, aparece na lista pela data da compra, enquanto o total já usa o vencimento previsto. Isso dura até a fatura ser gerada, normalmente na mesma sincronização, e está registrado no research.
