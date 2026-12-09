# Runbook: fusão de faturas inferidas na fatura do banco

**Escopo**: F30 / [ADR-0027](../adr/0027-uma-fatura-por-vencimento-no-cartao-importado.md). Funde as faturas locais inferidas que coincidem em vencimento com uma Bill do banco. Execução única por ambiente, com simulação antes. Complementa [`backup.md`](backup.md) e [`restore.md`](restore.md).

> O runner é operação de manutenção: não roda no boot nem na sincronização. O log traz só contagens e identificadores internos; nunca valores, descrições ou dados bancários.

## O que faz

Por cartão com Bills, faturas locais com **exatamente o mesmo vencimento** de uma Bill (duas ou mais) viram uma só. A sobrevivente é a de fechamento igual ao da Bill; senão, a com mais itens (desempate por início do ciclo e id). Itens, pagamentos, decisões de pareamento, correspondências internas e o `invoice_id` das transações vão para ela; as outras são removidas; o fechamento da sobrevivente é alinhado ao da Bill e os saldos do cartão são recalculados.

Não faz: não toca faturas sem Bill, não funde vencimentos diferentes do mesmo mês (só os conta em `mesmoMêsOutraData`), não cria nem remove Bills, não altera compras.

## Passo a passo: backup, simulação, conferência, execução

1. **Backup.** Faça e verifique o backup do banco e do key ring ([`backup.md`](backup.md)). Sem backup não execute.
2. **Simulação (padrão, sem escrita).** Com a aplicação parada para novas sincronizações:

   ```bash
   ./mvnw spring-boot:run \
     -Dspring-boot.run.arguments="--delta.maintenance.invoice-merge.enabled=true \
       --spring.main.web-application-type=none"
   ```

   `dry-run` é `true` por padrão; confirme no log `modo SIMULAÇÃO (sem escrita)`.
3. **Conferir o relatório.** Linhas `Usuário …` e `Fusão de faturas concluída`:

   | Campo | Significado |
   | --- | --- |
   | `cartões`, `bills` | cartões com Bills e quantidade de vencimentos distintos |
   | `grupos` | vencimentos com duas ou mais faturas locais (serão fundidos) |
   | `faturasRemovidas` | faturas que sairão depois de re-vinculadas |
   | `itens`, `pagamentos`, `decisões`, `correspondências`, `transações` | registros re-vinculados à sobrevivente |
   | `fechamentosAlinhados` | faturas cujo fechamento passará a ser o da Bill |
   | `mesmoMêsOutraData` | faturas no mês da Bill, com outra data: **não** serão fundidas; revise à mão |

   Os números precisam ser coerentes com o esperado (por exemplo, `faturasRemovidas` igual ao número de ciclos duplicados que você enxerga no cartão). Dúvida: pare e investigue; a simulação pode repetir quantas vezes quiser.
4. **Executar.** Mesmo comando com `--delta.maintenance.invoice-merge.dry-run=false`. As contagens devem ser iguais às da simulação.
5. **Idempotência.** Rode de novo com `dry-run=false`: `faturasRemovidas`, `grupos`, `itens` e `fechamentosAlinhados` devem ser `0`.
6. **Validar na tela.** Cada cartão importado mostra uma fatura por vencimento e o total é o da Bill.

## Reverter

A fusão remove linhas de `invoice`. Para desfazer, restaure o backup do passo 1 ([`restore.md`](restore.md)); não há reversão pelo runner.

## Quando repetir

Só se uma sincronização trouxer Bills para um cartão que já tinha faturas inferidas. Repita a sequência completa (backup, simulação, conferência, execução).
