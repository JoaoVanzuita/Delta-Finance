# Evidência ADR — validação

**Commit**: `a6eef76310483596b8be504a909191811ec31b50`
**Data**: `2026-11-22`
**Classe**: verificação estática + revisão — `observed`
**Referências**: SC-017; US6 AC2, US6 AC3

## Critérios de ADR

A varredura em [`decision-scan.md`](./decision-scan.md) aplicou os quatro
critérios do plano. Nenhum achado atendeu a todos:

| Achado | Critério 1 (reprodutibilidade) | Critério 2 (bloqueio) | Critério 3 (retenção) | Critério 4 (limitação externa) | ADR? |
| --- | --- | --- | --- | --- | --- |
| `docs/adr/` ausente | Não | Não | Não | Não | Não |
| `RECALCULATE_INVOICE` | Não | Não | Não | Não | Não |
| Falhas `InvoiceIT` | Não | Não (baseline registra) | Não | Não | Não |
| README migrations | Não | Não | Não | Não | Não |
| TLS vs código | Não | Não | Não | Não | Não |
| Webhooks | Não | Não | Não | Não | Não |
| Matriz visual em `/tmp` | Não | Não | Política já definida | Não | Não |
| Orçamento/recorrência | Não | Não | Não | Não | Não |

## Nenhum ADR registra fato já decidido

- Nenhum arquivo `docs/adr/ADR-*.md` foi criado.
- `docs/adr/` permanece ausente (verificado com `test -d`).
- `baseline-guardrails.md` registra “Nenhum ADR necessário” com justificativa.
- As decisões já tomadas no código (sync, faturas, criptografia, contrato) não
  foram reabertas.

## Links

| Link | Estado |
| --- | --- |
| `baseline-guardrails.md#5-adrs` | Presente |
| `evidence/adr/decision-scan.md` | Presente |
| `docs/adr/` | Ausente (lacuna registrada) |

## Resultado

SC-017 atendido: a justificativa de ausência está registrada, com critérios e
links. Nenhum ADR especulativo foi criado.
