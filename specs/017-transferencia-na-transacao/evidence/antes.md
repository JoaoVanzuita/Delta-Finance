# Evidência — antes da implementação (F13)

Medição de 06/12/2026, antes de alterar o código da feature. Dados sintéticos, sem informações
pessoais.

## Jornada atual de confirmação

| Passo | Tela / ação | Conceitos técnicos expostos |
| --- | --- | --- |
| 1 | Menu → Reconciliação | “Pendências”, pontuação, critérios |
| 2 | Abrir uma sugestão da lista | “Score”, “tolerância”, “janela” |
| 3 | Comparar as duas pernas | IDs internos e estado de conciliação |
| 4 | Confirmar ou rejeitar | Nenhuma ação de desfazer após confirmação automática |
| 5 | Voltar a Transações | Estado “conciliado” sem rótulo de origem |

- Destinos no menu (seis destinos): Início, Transações, Orçamento, Contas, Investimentos, Mais. A
  Reconciliação é alcançada em dois passos pelo menu secundário.
- Passos até a primeira dobra da confirmação: 3 (menu, lista, detalhe). O detalhe exige leitura de
  pontuação e critérios para decidir.
- Nenhum reconhecimento automático existe: toda sugestão nasce `PENDING` e depende de confirmação
  manual.

## Referência InvoiceIT / KF-001 a KF-003

| Referência | Cenário da suíte | Valores sintéticos |
| --- | --- | --- |
| KF-001 | Compra e pagamento não duplicam despesas (`compraEPagamentoNaoDuplicamDespesas`) | Compra 100,00 + pagamento 100,00; despesa consolidada 100,00 |
| KF-002 | Pagamento sem `billForecast` usa a fatura anterior (`pagamentoSemBillForecastUsaAFaturaAnterior`) | Fatura 250,00; pagamento 250,00; saída do pagador 250,00 |
| KF-003 | Fatura paga não aceita itens nem correção (`faturaPagaNaoAceitaItensNemCorrecaoDeCompra`) | Fatura paga 80,00; nova compra rejeitada/estornada |

## Matriz do quickstart (baseline)

| Caso | Antes da F13 |
| --- | --- |
| Duas contas de A (−200 em 30/11, +200 em 02/12) | Sugestão `PENDING`; resultado do mês inalterado até confirmação manual |
| Fronteira 2/3 dias e empates | Sugestão única gulosa; empate resolvido pelo menor ID, sem aviso de ambiguidade |
| Pagamento de fatura 7/8 dias | Sugestão `CARD_PAYMENT`; crédito e fatura não são alvo alternativo |
| Mudança da origem | Par confirmado é removido e recalculado; origem e veto não são preservados |
| Revisão manual | Lista dedicada em Reconciliação; não há “A confirmar” em Transações |
| Recorrência | Somente `SUGGESTED`/`MANUAL`; nenhuma associação automática |
| `delta.matching.auto-confirm` | Propriedade inexistente |
| Totais | Transferências confirmadas excluídas; sem rótulo de origem no detalhe |

## Saldos, pagamentos, previstos e totais sintéticos

- Titular A: conta corrente 1.000,00; poupança 500,00; cartão com fatura fechada 250,00.
- Titular B: conta corrente 500,00, isolada de A.
- Previsto F07: fixa de 150,00 mensal e variável estimada de 90,00.
- Totais do mês: entradas 200,00 e saídas 200,00 antes da classificação; 0,00/0,00 depois de
  confirmar a transferência, preservando os saldos das contas.

## Gates de referência

- `InternalMatchIT`: 20 testes, todos verdes.
- `InvoiceIT`: 28 testes, todos verdes.
- `TransactionSummaryIT`: 6 testes, todos verdes.
- `RecurringImportIT`: 8 testes, todos verdes.
- Cliente: `npm run verify` verde; e2e de reconciliação cobre a lista antiga.
