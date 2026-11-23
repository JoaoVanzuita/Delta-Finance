# Invariantes — fonte e enunciados verificáveis

**Commit**: `a6eef76310483596b8be504a909191811ec31b50`
**Data**: `2026-11-22`
**Classe**: estática (leitura da spec e do roadmap) — `observed`
**Referências**: FR-014, FR-015; US3 AC1

## Fontes

| Fonte | Papel |
| --- | --- |
| `specs/001-finance/spec.md` FR-049–FR-133 | Especificação base aprovada — enunciados normativos |
| `docs/roadmap/plano-implementacao-delta-finance.md` INV-01–INV-06 | Investigações/pendências do roadmap (não são invariantes financeiras) |
| `docs/roadmap/guia-speckit-delta-finance.md` (princípios 1–15) | Princípios que contextualizam as invariantes |
| `docs/reviews/regras-financeiras.md` | Achados de revisão sobre reembolsos |

## Invariantes financeiras

| ID | Fonte | Enunciado verificável |
| --- | --- | --- |
| `INV-FIN-001` | FR-053 | Valores monetários usam decimal exato; o valor efetivo é assinado (saída negativa, entrada positiva); o tipo é consistente com o sinal; transferências internas não entram em receita/despesa. |
| `INV-FIN-002` | FR-054, FR-080, FR-092 | Compra no cartão conta como despesa uma vez; o pagamento da fatura não reconta as compras. |
| `INV-FIN-003` | FR-055, FR-064 | Transferência entre contas próprias e pagamento de fatura não são receita nem despesa; transferência manual cria duas pernas vinculadas. |
| `INV-FIN-004` | FR-071, FR-089, FR-094 | Todo total de relatório corresponde exatamente à soma do drill-down do mesmo filtro; não há ajuste oculto. |
| `INV-FIN-005` | FR-057, FR-077 | Reembolso/estorno vinculado reduz despesa uma vez, no período em que ocorre, sem alterar a transação original; parcial é permitido; o excedente não gera despesa negativa. |
| `INV-FIN-006` | FR-058 | Transação `PENDING` não compõe totais; ao efetivar, o mesmo registro vira `POSTED` uma única vez, sem duplicar. |
| `INV-FIN-007` | FR-059, FR-060 | Correção do usuário prevalece sobre atualização da origem e preserva os valores originais para auditoria. |
| `INV-FIN-008` | FR-061 | Sincronização não duplica compras nem elimina correções manuais. |
| `INV-FIN-009` | FR-074 | Fatura tem estados explícitos: aberta, fechada, parcialmente paga, paga e vencida. |
| `INV-FIN-010` | FR-075 | Compra parcelada é representada por parcelas, cada uma no seu ciclo; o total não é antecipado. |
| `INV-FIN-011` | FR-077, FR-079 | O total da fatura soma cada item uma única vez (espelho não duplica) e considera pagamentos; item de fatura sem transação contribui uma vez. |
| `INV-FIN-012` | FR-077 | Crédito acumulado é aplicado à primeira fatura não paga por vencimento; fatura paga nunca reabre; crédito não é receita nem saldo. |
| `INV-FIN-013` | FR-081 | Mudança de fechamento/vencimento não reescreve fatura fechada ou paga. |
| `INV-FIN-014` | FR-082 | Transação após o fechamento vai para o ciclo seguinte ou ajuste explícito, sem alterar fatura paga. |
| `INV-FIN-015` | FR-084 | Faturas, itens e pagamentos são isolados por usuário e cartão. |
| `INV-FIN-016` | FR-091, FR-122C | Moeda diferente de BRL não compõe totais consolidados e o motivo é exibido; agregados usam `[início, fim)` e `America/Sao_Paulo`. |
| `INV-FIN-017` | FR-086 | `currentBalance` soma apenas `BANK`/`CASH`/`WALLET` com status `ACTIVE`; cartões ficam separados. |
| `INV-FIN-018` | FR-095 | “Última sincronização relevante” é a mais recente bem-sucedida entre conexões do filtro; sem conexão aplicável, é nula. |
| `INV-FIN-019` | FR-050, FR-051 | Falha de um usuário/conexão não bloqueia os demais; dados já importados permanecem disponíveis. |
| `INV-FIN-020` | FR-049, FR-061 | Sync respeita rate limit e backoff; reprocessar a mesma janela não duplica registros. |
| `INV-FIN-021` | FR-126 | Snapshot patrimonial é imutável e idempotente por usuário/data; não calcula rentabilidade/retorno/projeção. |
| `INV-FIN-022` | FR-122A | Ausência em leitura completa marca posição como indisponível, nunca apaga histórico. |
| `INV-FIN-023` | FR-122G | Falha de importação de investimentos não interrompe contas/cartões/transações. |
| `INV-FIN-024` | FR-133 | O mesmo saldo não é contado integralmente em várias metas sem alocação explícita. |
| `INV-FIN-025` | FR-097, FR-099 | Campos financeiros sensíveis são cifrados de forma autenticada; cópia do banco sem chave não revela conteúdo. |
| `INV-FIN-026` | FR-101, FR-108 | Segredos, tokens e dados financeiros desnecessários não aparecem em logs, erros, exportações ou artefatos. |

## Pending investigations do roadmap

| ID | Enunciado | Tratamento na F00 |
| --- | --- | --- |
| `INV-01` | Capturar a interface atual em breakpoints | Atendido pela baseline visual (US4) |
| `INV-02` | Conferir payloads reais do Pluggy | Externo; `PluggyStub` cobre o contrato local |
| `INV-03` | Confirmar semântica de `lastUpdatedAt` | Registrado como risco; não é invariante financeira |
| `INV-04` | Confirmar ausência de orçamento/recorrência | Atendido por `INV-045`–`INV-048` |
| `INV-05` | Estratégia de busca com criptografia | Registrado como risco para F04 |
| `INV-06` | Validar webhooks | Webhooks não existem no schema atual |

## Regra

Nenhuma invariante foi alterada na F00. Divergências viram risco ou pergunta
aberta, nunca mudança de regra (FR-015, US3 AC4).
