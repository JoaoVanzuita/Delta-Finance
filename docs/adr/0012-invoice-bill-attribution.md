# 0012 — Atribuição de pagamentos entre Bills e faturas locais

**Status** Aceito · **Data** 27/11/2026 · **Contexto** correção da dívida de Cartões descrita em
[auditoria da interface](../roadmap/auditoria-interface-delta-finance.md).

## Problema

O serviço de Bills tratava todo pagamento da Bill imediatamente seguinte como liquidação da Bill
anterior. No histórico do Sicoob, o pagamento integral de outubro está dentro da própria Bill de
outubro (05/10, entre fechamento e vencimento) e o de novembro dentro da Bill de novembro. A regra
antiga atribuía os R$ 57,42 de novembro a outubro e deixava outubro com R$ 108,68 em aberto.

## Decisão

1. **Cada Bill é avaliada em duas interpretações simultâneas**:
   - `SAME_CYCLE`: os pagamentos da própria Bill, na mesma moeda, entre o fechamento e o
     vencimento, cobrem a obrigação da Bill.
   - `NEXT_CYCLE`: a Bill imediatamente seguinte, **consecutiva**, contém pagamentos na mesma
     moeda, datados no ciclo da Bill avaliada (do fechamento desta até o fechamento da seguinte), e
     esses pagamentos cobrem o total da Bill mais os encargos efetivamente cobrados no ciclo
     seguinte.
2. **Estados explícitos**: `SAME_CYCLE`, `NEXT_CYCLE`, `AMBIGUOUS` e `NONE`. Quando as duas
   interpretações são plausíveis, o resultado é `AMBIGUOUS`, nada é quitado automaticamente e a
   revisão fica exposta na interface. A instituição ou a igualdade isolada de valores nunca decide.
3. **Cada liquidação é usada uma vez**. Pagamentos da Bill seguinte que já pertencem à janela da
   própria Bill seguinte não são reutilizados para quitar a anterior. Pagamentos fora da janela,
   históricos antigos e moeda diferente permanecem como evidência, mas não somam.
4. **Lacuna entre Bills não estabelece sucessão**. `NEXT_CYCLE` exige que o fechamento seguinte
   esteja no máximo 45 dias após o fechamento avaliado; sem fechamento, aplica-se a mesma regra ao
   vencimento. Uma Bill ausente no meio interrompe a sucessão.
5. **Bill oficial sem fatura local** é lida como fatura de origem oficial, com `officialOnly`,
   total, data de importação, cobertura e detalhamento local incompleto. Nenhuma compra, item ou
   ajuste é criado. Ações de pagamento só aparecem quando existe obrigação local comprovada.
6. **Leitura única**. Lista, detalhe, comparação, dívida consolidada e crédito futuro consomem a
   mesma atribuição calculada por cartão. O crédito continua sendo a maior evidência entre
   pagamentos locais e oficiais, sem somar o mesmo evento.
7. **Recálculo idempotente**. O recálculo por cartão deriva novamente os estados e valores; não
   altera faturas pagas, não reabre ciclos e não muta Bills. A execução registra antes/depois por
   cartão com valores agregados e identificadores internos, sem payload bancário, Item ID ou
   segredo.

## Consequências

- Outubro passa a ter Pago R$ 166,10 e Restante R$ 0,00; novembro aparece no histórico com total
  R$ 57,42 e detalhamento local incompleto.
- Casos em que a evidência oficial é insuficiente permanecem em revisão, em vez de produzir quitação
  ou crédito inventado.
- O contrato de faturas expõe o estado de atribuição e o marcador de fatura apenas oficial; consumir
  a leitura antiga continua possível.
- Fixtures sintéticas cobrem dois ciclos distintos, Bill sem fatura local, totais iguais, parcela,
  pagamento parcial, último ciclo, mês ausente, moeda diferente, encargos e linhas antigas.
