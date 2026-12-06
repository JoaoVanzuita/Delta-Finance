# Evidência antes da F12

Data: 2026-12-06 · Revisão de partida: `1c433b8` (`feature/simplificacao-conveniencia`).

## Jornada atual (sintética)

A página `/cards/:accountId` abria em abas `Resumo`, `Faturas`, `Transações` e
`Configurações`. Para ler a fatura de um mês eram necessários pelo menos três
passos: abrir o cartão, abrir a aba `Faturas` e abrir o detalhe por ID. A listagem
paginada de faturas era usada para localizar o ciclo. Não havia consulta por mês
de vencimento nem tratamento tipado de mês vazio com fatura vizinha. Capturas
sintéticas de tela não foram produzidas nesta revisão (sem execução do harness
visual); os números abaixo vêm dos testes automatizados.

## Casos nominais de `InvoiceIT` (baseline F00)

Comando:

```bash
cd server
./mvnw -B --no-transfer-progress \
  '-Dit.test=InvoiceIT#estornoAutomaticoViraEspelhoSemEfeitoDeRelatorio+transacaoPendenteSuspendeEEspelhoEReativaAoTornarEfetiva+remocaoNaOrigemSuspendeEspelhoAteReativacao' \
  test-compile failsafe:integration-test failsafe:verify
```

Resultado observado: `Tests run: 3, Failures: 0, Errors: 0, Skipped: 0`.

| Caso | Esperado | Observado |
| --- | --- | --- |
| KF-001 `estornoAutomaticoViraEspelhoSemEfeitoDeRelatorio` | estorno vira espelho sem efeito duplicado em relatório | PASS |
| KF-002 `transacaoPendenteSuspendeEEspelhoEReativaAoTornarEfetiva` | `PENDING` suspende o espelho e a efetivação reativa | PASS |
| KF-003 `remocaoNaOrigemSuspendeEspelhoAteReativacao` | remoção na origem suspende o espelho até reativação | PASS |

## Valores de referência

- Parcial e quitação: cobertos por `FinalInvoiceIT` (pagamento manual/importado,
  crédito excedente e saldo devedor).
- Estorno/chargeback: cobertos pelos três casos nominais acima.
- Comparação oficial: coberta por `ProviderBillIT` e `FinalInvoiceIT`.
- F12 acrescenta a projeção mensal: `purchasesTotal` bruto soma somente itens
  `PURCHASE`/`INSTALLMENT` uma vez por item; `total` da fatura permanece
  autoritativo; fatura exclusivamente oficial devolve `null` e detalhamento
  incompleto.
