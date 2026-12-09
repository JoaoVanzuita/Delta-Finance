# Especificação F30 — Fatura do banco como verdade no cartão importado

**Feature** `030-fatura-do-banco` · **Data** 09/12/2026 · **Estado** Especificada · **Dependência** F27, ADR-0012, ADR-0016 · **Plano** `docs/plans/Delta Finance — Refatoração de produto e UI (plano técnico).md`, seção 030 (R12, R13, R14)

No cartão importado o banco manda a Bill (fatura oficial) e o Delta infere um ciclo local por cima. Quando os dois divergem aparecem dois totais, uma diferença e "3 ciclos vencem neste mês". Esta entrega faz a fatura do vencimento **ser** a Bill: as compras locais se vinculam a ela pelo vencimento e o ciclo inferido só existe quando o banco não manda Bill. A interface nova do cartão vem na F33.

## Cenários de uso e aceitação

### US1 — Uma fatura por vencimento no cartão importado (P1, MVP)

**Teste independente:** importar um cartão com Bills e compras (`billForecastDate` e sem ele), conferir a lista de faturas e o total exibido.

1. Em cartão cuja conexão entrega Bills, a compra é vinculada à fatura do vencimento da Bill (pelo mês da Bill informado pelo provedor; sem ele, pela janela de fechamento da Bill). Nenhum ciclo é inferido pelo dia de fechamento do perfil.
2. Pagamento de fatura vai para a Bill imediatamente anterior ao ciclo do pagamento (regra existente, agora sobre as Bills).
3. Compra fora de qualquer janela de Bill (antes da primeira Bill ou depois da última) segue o ciclo local; é a fatura aberta ainda sem Bill. Quando a Bill do mesmo vencimento chega, ela absorve essa fatura (mesmo vencimento).
4. Cartão manual e conexão sem Bills mantêm o ciclo local sem mudança.
5. Invariante: para toda fatura com Bill comparável, `total` exibido = total da Bill; o total do cartão na visão geral é a soma dessas faturas, sem diferença.
6. Cenários de `specs/016`: três ciclos locais no mesmo mês viram uma fatura por vencimento; parcelas, estorno e pagamento parcial mantêm seus efeitos sobre `paymentsTotal`/`outstanding`.

### US2 — Fusão das faturas inferidas já existentes (P1)

Migração de dados aprovada (Q11). Runner de manutenção `delta.maintenance.invoice-merge.enabled=true`, com `delta.maintenance.invoice-merge.dry-run` (padrão `true`).

1. Faturas locais do mesmo cartão com o **mesmo vencimento** de uma Bill (duas ou mais) são fundidas em uma só: itens, pagamentos, decisões de pareamento, correspondências internas e `invoice_id` das transações são re-vinculados à sobrevivente; as demais são removidas; o fechamento da sobrevivente é alinhado ao da Bill.
2. Faturas locais sem Bill permanecem. Faturas com vencimento no mesmo mês da Bill mas data diferente **não** são fundidas (só contadas no relatório para conferência manual).
3. Idempotente: a segunda execução não altera nada e o relatório zera.
4. Dry-run não escreve; devolve as mesmas contagens que a execução real.
5. Relatório por cartão com contagens (cartões, Bills, grupos, faturas removidas, itens/pagamentos/decisões/correspondências/transações re-vinculados, conflitos, divergências no mês); nunca valores, descrições ou segredos em log.

### US3 — Visão geral do cartão simples (P1)

`GET /cards/overview`, em cada cartão: `invoiceSummary {amount, dueDate, status}` (fatura do mês: a primeira não paga a vencer; sem ela, a mais recente), `availableLimit` (limite disponível) e `overdueAmount` (só presente quando > 0). `usedAmount`/`outstanding`/`invoicedOutstanding`/`providerDifference` e os totais agregados equivalentes ficam `deprecated` (saem na F35).

### US4 — Divergência fora da tela (P2)

1. A divergência local × Bill vai para log sanitizado (contagens e identificadores internos; sem valores) quando a conciliação do cartão a detecta.
2. `providerBill` sai da lista de faturas e da visão geral; o detalhe da fatura mantém até a F33 trocar a tela.

## Requisitos

- **FR-001** `InvoiceCycleLookup` resolve a fatura de uma transação de cartão com Bills por `BillInvoiceResolver`; sem Bill aplicável, delega ao ciclo local.
- **FR-002** Nenhuma migração de esquema (a fatura vinculada à Bill continua `source = LOCAL`; `invoice_source_ck` não muda).
- **FR-003** A fusão não roda no boot nem em sincronização: somente pelo runner, com dry-run padrão.
- **FR-004** `utilized`/`outstanding` permanecem funcionais e `deprecated` no contrato.
- **FR-005** Contrato primeiro; `schema.d.ts` regenerado; mocks de `client/e2e/mocks/` coerentes.

## Critérios de sucesso

- **SC-001** Teste de invariante `BillInvoiceInvariantIT`: total exibido = total da Bill em todos os cenários.
- **SC-002** `InvoiceBillMergeServiceIT`: fusão, idempotência, dry-run sem escrita, faturas sem Bill preservadas.
- **SC-003** `npm run openapi:check` sem diff; gates do servidor e do cliente verdes.

## Decisões registradas (sem consulta ao titular)

| # | Decisão | Motivo |
| --- | --- | --- |
| D1 | "Coincide em vencimento" = mesma data exata. Mesmo mês com data diferente não funde; vai ao relatório. | Fusão incorreta de itens é o risco principal (plano). Conservador e reversível por nova execução. |
| D2 | A fatura-Bill continua uma linha de `invoice` com `source = LOCAL`, vinculada à `provider_bill` pelo casamento existente. | Evita migração de esquema e preserva itens, pagamentos e ADR-0012. |
| D3 | Fatura sobrevivente: a de fechamento igual ao da Bill; senão a com mais itens; desempate por `cycle_start`, `id`. | Determinístico e idempotente. |
| D4 | O campo novo do contrato é `invoiceSummary` e não `currentInvoice`. | `currentInvoice` já existe com outro formato (a fatura inteira) e é lido pelo cliente; mudar o formato é quebra e fica para a F35. |
| D5 | `availableLimit` = limite disponível oficial; sem ele, limite menos a dívida; `null` sem limite. | Número único para a barra da F33. |
| D6 | `overdueAmount` = soma do saldo das faturas `OVERDUE`; omitido quando zero. | R13: alerta só quando existe. |
| D7 | Bill sem `closingDate` usa vencimento menos 10 dias como fechamento efetivo. | O Pluggy envia fechamento na prática; a margem só evita falha. |
| D8 | Correspondência interna duplicada na sobrevivente fica na fatura removida e sai com ela; pagamentos e itens sempre se movem (a chave de deduplicação de pagamentos é por usuário, sem conflito entre faturas). | Nunca descartar pagamento ou item em fusão automática. |
| D9 | O log de divergência roda a cada importação de Bills e só emite quando há fatura divergente. Na primeira sincronização (sem faturas ainda) não há o que comparar. | Evita ruído sem criar tabela nova. |
