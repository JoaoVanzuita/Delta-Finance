# Evidência — depois da implementação (F13)

Execução de 06/12/2026, após a implementação, com dados sintéticos. Nenhum dado pessoal foi
registrado.

## Gates executados

| Gate | Resultado |
| --- | --- |
| `server/./mvnw verify` | BUILD SUCCESS — 589 testes, 0 falhas, 1 skip (perf opcional) |
| `client/npm run verify` | typecheck, lint, 655 testes, build e `openapi:check` verdes |
| `client/npm run format:check` | todos os arquivos no padrão |
| `MigrationIT` (V001→V035 em base vazia e sobre V034) | 21 testes verdes; origem, alvo fatura, FKs e índices conferidos |
| `InternalMatchIT` | 24 testes: AUTO exato, empate bilateral, fronteira de 3 dias, um centavo, decisão manual com/sem contraparte, undo idempotente e isolamento |
| `RecurringAutoMatchIT` | 3 testes: FIXED único AUTO, dois candidatos sem associação, valor diferente sem associação, desfazer persistente |
| `QueryBudgetIT` | dashboard e listas dentro do orçamento (V035 e a contagem do card não adicionam consulta) |
| `e2e/reconciliation.spec.ts` | 3 testes verdes, incluindo axe |
| `e2e/manual-reconciliation.spec.ts` | 2 testes verdes (favorito antigo → A confirmar) |
| `e2e/recurring-agenda.spec.ts` | 5 testes verdes, incluindo o selo “Associada automaticamente” |

## Comparação com a baseline

| Caso | Antes | Depois |
| --- | --- | --- |
| Duas contas de A (−200 em 30/11, +200 em 02/12) | sugestão pendente | AUTO em uma importação; rótulo “Entre suas contas”; desfazer persiste e reimportar não reassocia |
| Fronteira e ambiguidade | escolha gulosa silenciosa | 2 dias confirma; 3 dias não; empate fica com uma linha revisável e N por débito |
| Pagamento | crédito do cartão obrigatório | crédito identificado **ou** total de fatura fechada; uma liquidação, sem duplicar compra |
| Mudança da origem | par apagado, sem origem | AUTO vira `INVALIDATED` com motivo sanitizado; USER mantém a política anterior |
| Revisão manual | tela de Reconciliação | chip “A confirmar (N)” e decisão no detalhe de Transações |
| Recorrência | sugestão/manual | FIXED exata e única vira AUTO/SYSTEM; desfazer (`UNDONE`) veta novas importações |
| Propriedade | — | flag `DELTA_MATCHING_AUTO_CONFIRM`; desligada, exatos aguardam decisão manual |
| Totais | transferência confirmada fora de entradas/saídas | igual, agora sem depender da visita à tela; Dashboard/Orçamento/lista convergem |
| Rota antiga | `/reconciliation` | redireciona com `replace` para `/transactions?toConfirm=true` |

## KF-001 a KF-003 (InvoiceIT)

| Referência | Antes | Depois |
| --- | --- | --- |
| KF-001 compra + pagamento | 100,00 de despesa única | inalterado; AUTO de pagamento não cria liquidação extra |
| KF-002 pagamento sem billForecast | 250,00 atribuídos ao pagador | inalterado; listener de vínculo mantém a conta pagadora |
| KF-003 fatura paga | nova compra rejeitada | inalterado; reconhecimento não altera fatura paga |

## Segurança, privacidade e acessibilidade

- Consultas e comandos sempre escopados pelo titular; recurso alheio responde 404 uniforme.
- Auditoria grava ID interno, origem, estado, versão e motivo sanitizado (sem descrição/valor).
- Exportação pessoal inclui `origin`, `invoiceId` e alvos; expurgo de conexão preserva a decisão.
- `Idempotency-Key` protege `POST /internal-matches` e `/undo`; repetição devolve o mesmo resultado.
- Teclado, foco no drawer, máscara de valores e axe cobertos nos testes de interface.

## Fronteiras

`ModuleBoundaryTest` (11 regras) verde. `transactions` não depende de `reconciliation`; a leitura de
casos usa portas implementadas por reconciliação e recorrência. `invoices` fornece evidências pela
porta `InvoiceEvidencePort`, mantendo a direção `invoices → reconciliation`.
