# ADR-0013 — Apuração de despesas do Dashboard e do orçamento

**Status** Aceito para a F06 · **Data** 29/11/2026

> **Nota (05/12/2026).** A data que define o mês de uma compra de cartão passou a ser o vencimento da fatura. Ver a [ADR-0016](0016-cartao-pela-data-da-fatura.md). O restante desta decisão continua valendo.
>
> **Nota (05/12/2026).** Quando o recorte de contas inclui a conta pagadora e não inclui o cartão, o pagamento da fatura passa a contar como despesa. Ver a [ADR-0017](0017-totais-de-lista-na-projecao.md).

## Contexto

O Dashboard já redistribui abatimentos entre categorias. O total de uma categoria pode refletir um crédito cuja origem pertence a outra. Hoje o detalhe filtra pela categoria do lançamento e pode omitir essa parcela. Por exemplo, uma compra de outubro recebe um estorno de R$ 30 em novembro. Se a única despesa de novembro for R$ 50 em outra categoria, o gasto dessa categoria será R$ 20. Para explicar esse valor, o detalhe precisa mostrar +R$ 50 e −R$ 30 com suas respectivas origens. [Investigação da F06](../../specs/008-orcamento-mensal-categoria/research.md)

## Decisão

O módulo reporting produzirá em memória as contribuições assinadas e as exclusões de cada leitura por titular, período e filtros. Cada contribuição identifica origem, categoria de destino e parcela aplicada. Após o rateio, a mesma projeção alimentará resumo, categorias, série e composição de despesas. Budgets consultará reporting e persistirá os limites configurados pelo titular.

Os relatórios existentes conservarão filtros, paginação e sinal contábil de `amount`. O novo modo de composição explicará o efeito de cada parcela sobre o gasto. A consulta do orçamento usará o mês civil e todas as contas do titular. [Contrato de leitura](../../specs/008-orcamento-mensal-categoria/contracts/api.md)

## Alternativas consideradas

- **Redistribuir apenas os totais.** O total de R$ 20 fecha, mas o detalhe ainda mostra apenas R$ 50. Repetir o rateio no drawer criaria uma segunda implementação da regra.
- **Persistir os somatórios mensais.** Uma correção na compra poderia afetar também o mês do crédito. Essa opção exigiria invalidar os dois meses e ainda guardar informação suficiente para explicar o abatimento.

## Consequências e verificação

Cada consulta recalcula o período. O custo cresce com os fatos e os vínculos lidos. A implementação carregará em lote os fatos relevantes e os créditos anteriores das compras envolvidas. QueryBudgetIT comparará os resumos do Dashboard e do orçamento com 1 e 50 categorias ou compras de origem, verificando o teto de menos de 80 consultas SQL por resumo e registrando duração, CPU e linhas lidas.

As regressões devem conferir, ao centavo, o exemplo +50/−30 nas duas telas, a soma de todas as páginas e a compatibilidade do modo legado. A revisão da projeção permite detectar uma correção entre a leitura do indicador e a abertura do detalhe. [Plano da F06](../../specs/008-orcamento-mensal-categoria/plan.md)
