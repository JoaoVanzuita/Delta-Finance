# Feature 032 — Planejar v2

Regras de orçamento, contas fixas e metas (R15–R18 do relatório de refatoração) e a página única de Planejar.

## Requisitos

- **R15** Limite com vigência (`effective_from`); editar mês passado pergunta "só este mês / daqui em diante". ADR-0028.
- **R16** Limite geral é a soma das categorias quando houver ao menos uma; `PUT .../limits/general` responde 409.
- **R17** Horizonte fixo até o fim do próximo mês; `status` PAID/DUE/OVERDUE; "não pagar este mês"; pausar/encerrar saem da UI.
- **R18** Metas com `status` ACTIVE/DONE/ARCHIVED e `behindSchedule`; PAUSED vira ARCHIVED; CHANGED vira aviso.
- Campos e endpoints antigos ficam `deprecated` e saem na 035.
- Frontend: `/budgets` com Orçamento, Contas fixas e Metas; herói "Ainda pode gastar"; `MeterBar`; edição no valor.

## Decisões

- `month_start` continua gravado igual a `effective_from`, preservando os índices únicos.
- `status` da ocorrência é nulo quando `skipped`; `skipped` é booleano separado.
- `/goals` redireciona para `/budgets#metas`; `/recurring` mantém o detalhe de regras.
- Migração V041 única (limite + metas); idempotente.

## Testes

P0 unitários e front; P1 `QueryBudgetIT`, `BudgetIT`, `BudgetHistoryIT`, `GoalsIT`, `MigrationIT` e correlatos; P2 specs e2e de orçamento, contas fixas e metas.

## Medição de simplicidade (390 px, claro; `032-planejar.json` vs `targets.json`)

| Métrica | Meta Planejar | Linha de base (orçamento / fixas / metas) | Medido (`/budgets`) |
| --- | --- | --- | --- |
| Números na 1ª dobra | ≤ 16 | 10 / 4 / 10 | 12 |
| Palavras na 1ª dobra | ≤ 70 | 77 / 61 / 87 | 62 |
| Palavras totais | ≤ 120 | 120 / 72 / 91 | 91 |
| Controles | ≤ 24 | 23 / 24 / 15 | 24 |
| Altura até o 1º dado | ≤ 170 px | 390 / 681 / 365 | 184 (acima da meta em 14 px) |
| Rótulos em caixa alta | 0 | 0 | 0 |

`/goals` agora redireciona para `/budgets#metas`; `/recurring` segue como detalhe das regras.
