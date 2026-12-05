# Feature Specification — F19 · Compras de cartão no mês de vencimento da fatura

**Feature Branch** · `feature/simplificacao-conveniencia`
**Created** · 2026-12-05
**Status** · Draft
**Input** · Toda análise mensal passa a contar as compras de cartão no mês de vencimento da fatura, como o Mobills, em vez da data da compra. A fatura entra uma vez como despesa no mês em que vence, dividida pelas categorias das compras. O pagamento da fatura não soma de novo. A data de cada compra continua no detalhe da fatura. O Dashboard mostra a fatura aberta de cada cartão para que os gastos do mês corrente não fiquem invisíveis.

## Contexto da baseline

- **Regra atual (F06, FR-003; ADR-0013)** · O consumo de cartão é reconhecido na data da compra (`postedOn` da transação ou `occurredOn` do item de fatura). "Fechamento, vencimento, sincronização e pagamento não deslocam o consumo." O pagamento da fatura é exclusão com motivo "Pagamento de fatura".
- **Decisão do titular (05/12/2026)** · Manter a data da fatura, como o Mobills. A data da compra continua consultável no detalhe da fatura, o que evita uma segunda visão do mesmo dado. Registrada no plano técnico de simplificação (decisões tomadas) e no relatório Delta × Mobills.
- **Dados já existentes** · Cada compra de cartão alocada guarda a fatura a que pertence; cada fatura guarda fechamento e vencimento; cada item de fatura guarda a data de ocorrência. A projeção de gastos compartilhada (ADR-0013) alimenta resumo, categorias, série, composição do Dashboard e Orçamento. Por isso a regra muda em um lugar só.
- **Guardrails aplicados** · G1 e G3: sync, importação, geração de faturas e idempotência ficam inalterados. G5: tudo escopado pelo titular. G6: sem dado real em fixture, log ou evidência. G7: OpenAPI e `schema.d.ts` sincronizados. A F19 não cria nem altera faturas, itens ou pagamentos; muda apenas em que mês a análise os reconhece.

## Clarifications

### Session 2026-12-05

- Decisões fechadas antes desta sessão, que não são reabertas: data da fatura para toda análise mensal (Dashboard, Orçamento, categorias, série, composição); sem opção de alternar para a data da compra; transferências entre contas próprias continuam fora de receitas e despesas.
- Lacunas resolvidas sem pergunta, com default documentado em Assumptions: meses passados são recalculados com a nova regra (não há totais persistidos); o vencimento usado é o informado pela fatura, sem ajuste por fim de semana ou feriado; a regra contextual de pagamento de fatura por filtro de conta pertence à F08 e não entra aqui.

## User Scenarios & Testing

### User Story 1 — Ver o mês como o extrato do cartão (P1)

Como titular, quero que o gasto do mês inclua a fatura que vence nesse mês, com as compras separadas por categoria, para que o resultado do mês bata com o dinheiro que efetivamente sai da minha conta.

**Por que P1** · É a decisão central da feature. Sem ela, o resultado do mês mistura compras que só serão pagas no mês seguinte com o pagamento da fatura do mês anterior, e o titular não reconhece o número.
**Teste independente** · Com um cartão sintético de fechamento dia 25 e vencimento dia 5, compras em outubro e novembro e o pagamento da fatura de novembro, abrir o Dashboard em novembro e dezembro e conferir despesas, categorias e composição.

1. **Dado** um cartão com fechamento em 25/10 e vencimento em 05/11, e compras de R$ 100 (Alimentação, 10/10) e R$ 50 (Transporte, 20/10), **quando** o titular consulta novembro, **então** as despesas de cartão do mês são R$ 150, com R$ 100 em Alimentação e R$ 50 em Transporte. Outubro não mostra essas compras.
2. **Dado** uma compra de R$ 80 em 28/10 no mesmo cartão (depois do fechamento de 25/10), **quando** o titular consulta novembro e dezembro, **então** a compra não entra em novembro e entra em dezembro, mês do vencimento da fatura seguinte.
3. **Dado** o pagamento de R$ 150 da fatura de novembro debitado da conta corrente em 05/11, **quando** o titular consulta novembro com todas as contas, **então** as despesas do mês são R$ 150, não R$ 300. O pagamento aparece entre as exclusões com o motivo "Pagamento de fatura".
4. **Dado** o mesmo cenário, **quando** o titular abre a composição de Alimentação em novembro, **então** vê a compra de R$ 100 com a data da compra (10/10) e a fatura a que pertence ("Fatura vence 05/11"). A soma das linhas da composição é igual ao total da categoria.
5. **Dado** um débito de R$ 40 em Alimentação na conta corrente em 12/11, **quando** o titular consulta novembro, **então** Alimentação mostra R$ 140 (R$ 100 do cartão + R$ 40 do débito). Débitos em conta continuam na própria data.

### User Story 2 — Orçamento acompanha a mesma regra (P1)

Como titular, quero que o limite de Alimentação de novembro seja consumido pelo mesmo valor que o Dashboard mostra para novembro, para não ter dois números diferentes para o mesmo mês.

**Por que P1** · Dashboard e Orçamento já compartilham a apuração (ADR-0013); divergir agora quebraria uma invariante entregue na F06.
**Teste independente** · Com o cenário da US1 e um limite de R$ 120 em Alimentação para novembro, abrir Orçamento em novembro e comparar com o Dashboard.

1. **Dado** o limite de R$ 120 em Alimentação em novembro e o cenário da US1-5, **quando** o titular abre Orçamento em novembro, **então** o gasto é R$ 140, o excesso é R$ 20 e o destaque é "ultrapassado", iguais ao Dashboard.
2. **Dado** a compra de 28/10 (US1-2), **quando** o titular abre Orçamento em outubro, **então** ela não consome o limite de outubro; consome o de dezembro.
3. **Dado** um mês com limite configurado antes desta feature, **quando** o titular o reabre, **então** o limite salvo continua igual e o gasto é recalculado pela regra nova. Nenhum limite é alterado pela mudança de regra.

### User Story 3 — Continuar vendo os gastos do cartão antes do vencimento (P2)

Como titular, quero ver quanto já gastei no cartão na fatura em aberto, mesmo que esse valor só entre no resultado no mês do vencimento, para não ser surpreendido.

**Por que P2** · Com a data da fatura, as compras do mês corrente saem do resultado do mês. Sem uma indicação, o titular teria a impressão de que gastou menos.
**Teste independente** · Com um cartão com compras de R$ 830 na fatura que vence em 10/12, abrir o Dashboard em novembro.

1. **Dado** uma fatura aberta de R$ 830 que vence em 10/12, **quando** o titular abre o Dashboard em novembro, **então** vê "Fatura aberta do Nubank: R$ 830,00 · vence 10/12", fora dos totais do mês.
2. **Dado** dois cartões com faturas abertas, **quando** o titular abre o Dashboard, **então** vê uma linha por cartão, ordenadas pelo vencimento mais próximo.
3. **Dado** que a máscara de valores está ativa, **quando** o titular abre o Dashboard, **então** o valor da fatura aberta também fica mascarado, inclusive para leitores de tela.
4. **Dado** um cartão sem compras na fatura aberta, **quando** o titular abre o Dashboard, **então** a linha desse cartão não aparece.

### User Story 4 — Consultar a data de cada compra no detalhe da fatura (P3)

Como titular, quero abrir a fatura e ver a data em que cada compra foi feita, para não precisar de uma segunda visão por data de compra.

**Por que P3** · A informação já existe; a feature só garante que ela permaneça visível e que a composição leve até ela.
**Teste independente** · Abrir uma fatura com três compras em datas diferentes e conferir a data exibida em cada item.

1. **Dado** uma fatura com compras em 02/10, 15/10 e 24/10, **quando** o titular abre o detalhe, **então** cada item mostra a sua data de compra.
2. **Dado** uma linha de cartão na composição do Dashboard ou do Orçamento, **quando** o titular a abre, **então** chega à transação ou ao item de fatura de origem, onde a data da compra e a fatura estão identificadas.

### Edge Cases

| Situação | Resultado observável |
| --- | --- |
| Compra parcelada em 3× de R$ 100 com parcelas em faturas que vencem em nov, dez e jan | Cada mês recebe R$ 100 na categoria da compra; o total nos três meses é R$ 300. |
| Estorno de R$ 30 de uma compra de R$ 100, lançado na fatura seguinte | O estorno abate no mês de vencimento da fatura em que entra, limitado ao valor original, com a mesma redistribuição de excedente da F06. |
| Juros, IOF, tarifa ou ajuste manual de fatura | Entram no mês de vencimento da fatura a que pertencem, com o efeito já reconhecido hoje. |
| Pagamento parcial de R$ 100 numa fatura de R$ 150 | A despesa do mês continua R$ 150. O saldo devedor e os encargos seguem as regras atuais de faturas. |
| Pagamento adiantado antes do fechamento | Não altera a despesa; continua exclusão "Pagamento de fatura". |
| Compra ainda sem fatura (ciclo aberto ou não alocada) com ciclo conhecido | Entra no mês do vencimento previsto pelo ciclo do cartão, identificada como "vencimento previsto". |
| Compra sem fatura e cartão sem ciclo conhecido | Entra na data da compra, identificada como "data estimada". |
| Fatura que só existe como fatura do banco, sem compras locais (ADR-0012, apenas oficial) e sem nenhuma compra do cartão registrada no ciclo | Entra pelo total no mês de vencimento, em "Cartão sem detalhamento". |
| Fatura apenas oficial com alguma compra do cartão já registrada no mesmo ciclo | Prevalecem as compras registradas; o total oficial não soma, para evitar contagem dupla. |
| Mudança de fechamento ou vencimento do cartão | Os meses afetados são recalculados na próxima leitura; uma composição aberta detecta a mudança e oferece recarregar (mesmo mecanismo de revisão da F06). |
| Compra pendente (`PENDING`) no cartão | Continua fora do gasto até ser efetivada; ao efetivar, entra no mês de vencimento da sua fatura. |
| Cartão em moeda diferente de BRL | Continua fora do consolidado em BRL, como hoje. |
| Filtro de período por semana, ano ou intervalo livre | A data de análise de compras de cartão é o vencimento da fatura em qualquer período. |
| Filtro só pela conta corrente | Compras do cartão ficam fora (o cartão não está no recorte). O tratamento do pagamento como saída nesse caso é da F08. |
| Transferência entre contas próprias | Continua fora de receitas e despesas. |
| Importação repetida ou nova leitura | Os valores por mês permanecem iguais para os mesmos fatos. |

## Requirements

### Functional Requirements

- **FR-001 — Data de análise.** Toda contribuição de despesa ou redução originada em cartão de crédito é reconhecida no mês civil (America/Sao_Paulo) do vencimento da fatura a que pertence. Contribuições de contas que não são cartão continuam na data da transação. A regra substitui, para cartões, a FR-003 da F06 ("fechamento e vencimento não deslocam o consumo").
- **FR-002 — Uma vez por fatura.** Cada compra, parcela, encargo, estorno ou ajuste de cartão contribui uma única vez, no mês de vencimento da sua fatura. O pagamento da fatura (total, parcial ou adiantado) continua excluído do gasto com o motivo "Pagamento de fatura" e nunca soma uma segunda vez.
- **FR-003 — Categorias.** A contribuição de cada compra mantém a categoria efetiva da compra. O valor de uma fatura no mês é a soma das categorias das compras que a compõem; nenhuma categoria é atribuída à fatura como um todo, exceto no caso de FR-006.
- **FR-004 — Compras sem fatura.** Compra efetiva ainda não alocada a uma fatura é reconhecida no vencimento previsto pelo ciclo do cartão. Sem ciclo conhecido, é reconhecida na data da compra. Nos dois casos a origem da data fica identificável ("vencimento previsto" ou "data estimada") na composição.
- **FR-005 — Reduções.** Estornos, reembolsos e créditos de cartão abatem no mês de vencimento da fatura em que entram, com o limite ao valor original e a redistribuição de excedente da F06 (FR-006 da F06) preservados.
- **FR-006 — Fatura apenas oficial.** Uma fatura conhecida apenas pela fatura do banco, sem itens locais e sem nenhuma compra registrada do mesmo cartão no seu ciclo, contribui pelo total no mês de vencimento, na categoria "Cartão sem detalhamento". Havendo qualquer compra registrada no ciclo, o total oficial não contribui.
- **FR-007 — Superfícies.** Resumo, categorias, série temporal e composição do Dashboard e o Orçamento mensal usam a mesma data de análise. Para o mesmo titular, período e filtros, o total de uma categoria no Dashboard, a soma da sua composição e o gasto da mesma categoria no Orçamento são iguais ao centavo.
- **FR-008 — Composição.** Cada linha de cartão na composição mostra a data da compra como data principal e a fatura de referência ("Fatura vence DD/MM") como informação secundária, com acesso à transação ou ao item de origem. A paginação e a ordenação continuam estáveis entre páginas.
- **FR-009 — Recalculo.** Alterar fechamento, vencimento, alocação de uma compra ou categoria recalcula os meses afetados na próxima leitura. Uma leitura em andamento detecta a mudança pelo mecanismo de revisão já existente e permite recarregar sem misturar valores antigos e novos.
- **FR-010 — Histórico.** Meses anteriores à entrega passam a ser apresentados pela regra nova. Nenhum limite de orçamento, fatura, item ou pagamento é alterado pela mudança de regra.
- **FR-011 — Fatura aberta.** O Dashboard mostra, fora dos totais do período, uma linha por cartão com fatura aberta e saldo maior que zero: nome de exibição do cartão, valor e data de vencimento ("Fatura aberta do Nubank: R$ 830,00 · vence 10/12"), ordenadas pelo vencimento mais próximo. A linha respeita a máscara de valores e é anunciada corretamente por leitores de tela. Cartões em outra moeda mostram o valor na moeda original.
- **FR-012 — Detalhe da fatura.** O detalhe da fatura continua exibindo a data de compra de cada item.
- **FR-013 — Privacidade.** Todos os valores, faturas e linhas são do titular autenticado. Acesso cruzado não revela a existência do recurso. Testes, capturas e evidências usam dados sintéticos.
- **FR-014 — Documentação.** Uma decisão de arquitetura registra a troca da data de análise de cartões e substitui a regra de data da ADR-0013; a especificação da F06 recebe nota de substituição em FR-003; `docs/features.md` e `docs/screens.md` descrevem a regra nova.

### Key Entities

- **Data de análise** · Data usada para atribuir uma contribuição a um mês. Para cartão, é o vencimento da fatura (real ou previsto) ou, sem ciclo, a data da compra; para os demais lançamentos, é a data da transação. Sempre acompanhada da origem (vencimento real, vencimento previsto ou data estimada).
- **Fatura** · Ciclo de um cartão com fechamento, vencimento, itens e pagamentos. Na análise, é o agrupador que define o mês das suas compras.
- **Contribuição** · Parcela assinada de despesa ou redução atribuída a uma categoria e a uma data de análise (projeção da ADR-0013), com origem rastreável.
- **Fatura aberta** · Fatura do ciclo corrente de um cartão, ainda não vencida, com valor acumulado e vencimento previsto.

## Success Criteria

### Measurable Outcomes

- **SC-001** · Para um mês com pagamento de fatura e compras de cartão, o total de despesas do Dashboard é igual à soma das compras da fatura que vence no mês mais os débitos em conta, sem incluir o pagamento, em 100% dos cenários de aceitação.
- **SC-002** · Dashboard (total, categorias, série e composição) e Orçamento fecham no mesmo valor ao centavo para o mesmo mês em 100% dos cenários de aceitação e nos testes de invariante.
- **SC-003** · Nenhuma compra, parcela ou encargo de cartão é contada em mais de um mês, e nenhuma deixa de ser contada, num intervalo de 12 meses com dados sintéticos.
- **SC-004** · O titular encontra a data de uma compra de cartão em no máximo 2 ações a partir da composição de uma categoria.
- **SC-005** · O valor da fatura aberta de cada cartão está visível na primeira tela do Dashboard, sem abrir menus ou drawers.
- **SC-006** · O tempo de leitura do resumo e do Orçamento não piora mais de 20% em relação à baseline da F06 com o mesmo volume de dados, e o teto de consultas da ADR-0013 continua respeitado.

## Assumptions

- O vencimento considerado é o informado pela fatura (local ou do banco). Não há ajuste para fim de semana ou feriado.
- O mês civil é calculado em America/Sao_Paulo, como nas features anteriores.
- Não há opção para voltar à data da compra; a decisão foi tomada pelo titular em favor da simplicidade.
- Os totais não são persistidos (ADR-0013), então meses passados mudam de valor na primeira leitura após a entrega. Isso é esperado e deve ser registrado em evidência antes e depois.
- O agrupamento de compras por fatura na lista de Transações, os totais de Transações e o tratamento do pagamento de fatura quando só a conta pagadora está no filtro pertencem à F08.
- A tela Início redesenhada é da F10; a F19 adiciona a linha de fatura aberta ao Dashboard atual, que a F10 reaproveita.
- Sync, importação, geração de faturas e a atribuição de pagamentos da ADR-0012 não mudam.
