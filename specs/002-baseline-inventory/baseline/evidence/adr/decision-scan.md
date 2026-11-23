# Evidência ADR — varredura de decisões

**Commit**: `a6eef76310483596b8be504a909191811ec31b50`
**Data**: `2026-11-22`
**Classe**: revisão dos artefatos — `observed`
**Referências**: FR-027; US6 AC1, US6 AC2

## Critérios

Um ADR só seria criado se a decisão:

1. fosse necessária para tornar a baseline reproduzível ou interpretável;
2. resolvesse uma contradição que bloqueasse F01–F09;
3. definisse retenção/formato/arquivamento de evidência que precise durar; ou
4. registrasse limitação externa que afete o escopo das próximas Features.

## Varredura

| Achado | Fonte | Decisão necessária agora? | Motivo |
| --- | --- | --- | --- |
| `docs/adr/` ausente; ADR-0001/0004/0005 citados | inventário `INV-043`; fluxos | Não | A ausência é lacuna documental; as decisões já estão refletidas no código. Criar ADR seria inventar a decisão original |
| `RECALCULATE_INVOICE` vestigial | `FLOW-RECALCULATE-INVOICE` | Não | Remover/implementar é decisão de F01+, fora do escopo da F00 |
| 3 falhas preexistentes em `InvoiceIT` | `KF-001`–`KF-003` | Não | Correção pertence a F01/F05; a baseline apenas registra |
| Time-sensitivity dos testes de fatura | `backend.md` | Não | Exige mudança de teste/código, proibida na F00 |
| README de migrations desatualizado (`V019`) | `INV-033` | Não | Fato documental; não bloqueia F01–F09 |
| TLS “em implementação” vs código `tls` padrão | `INV-041` | Não | Código prevalece; registrar divergência basta |
| Webhooks citados em `tasks.md` e ausentes no schema | `INV-042` | Não | F08 é opcional; sem decisão agora |
| Arquivamento da matriz visual em `/tmp` | `VIS*`/manifesto | Não | Política já definida no plano; hash e reprodução registrados |
| Node local 24.21 vs CI 24.22 | `ci.md` | Não | Diferença de patch; resultados reprodutíveis |
| Orçamento/recorrência ausentes | `INV-045`–`INV-048` | Não | Decisão de escopo pertence a F06/F07 |
| Multi-moeda fora dos totais | `INV-FIN-016` | Não | Já decidido na spec e no código |
| Fila de instância única para órfãos | `RISK-007` | Não | Decisão de escala pertence a uma Feature que a exija |

## Conclusão

Nenhuma decisão atende aos critérios de ADR agora. As questões são inventário,
risco, lacuna documental ou escopo futuro. Registrar “nenhum ADR necessário” em
[`../../baseline-guardrails.md`](../../baseline-guardrails.md) (T064).

## Observações

- Nenhum `docs/adr/` foi criado.
- Nenhuma decisão de arquitetura foi antecipada.
- A varredura cobre inventário, fluxos, invariantes, visual e QA.
