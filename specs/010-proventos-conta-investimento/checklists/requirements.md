# Specification Quality Checklist: E01 · Proventos de conta de investimento

**Purpose**: Validate specification completeness and quality before proceeding to planning
**Created**: 2026-12-04
**Feature**: [spec.md](../spec.md)

## Content Quality

- [x] No implementation details (languages, frameworks, APIs)
- [x] Focused on user value and business needs
- [x] Written for non-technical stakeholders
- [x] All mandatory sections completed

## Requirement Completeness

- [x] No [NEEDS CLARIFICATION] markers remain
- [x] Requirements are testable and unambiguous
- [x] Success criteria are measurable
- [x] Success criteria are technology-agnostic (no implementation details)
- [x] All acceptance scenarios are defined
- [x] Edge cases are identified
- [x] Scope is clearly bounded
- [x] Dependencies and assumptions identified

## Feature Readiness

- [x] All functional requirements have clear acceptance criteria
- [x] User scenarios cover primary flows
- [x] Feature meets measurable outcomes defined in Success Criteria
- [x] No implementation details leak into specification

## Notes

- A URL de retorno e a montagem do link ficam em [interface.md §2.3](../contracts/interface.md), não na spec.
- Exceção intencional: os nomes de campos e enums do contrato (`source`, `BANK`, `MIXED`, `transactionId`, `editable`) e os estados de transação (`POSTED`, `REFUND`, `MATCHED`…) aparecem porque o pedido os fixa como critério de aceitação e a constituição (VII, G7) exige contrato explícito. Não há escolha de framework, tabela ou classe na spec.
- Decisões tomadas sem marcador de clarificação (registradas em Assumptions/Edge Cases): tolerância de R$ 0,01; múltiplos tickers → sem posição; ambiguidade entre conexões → sem posição; desempate da deduplicação; deduplicação olhando ±5 dias além do período.
- O aviso geral do Dashboard foi removido da seção/resumo e movido para o detalhe da origem “Conta de investimento”, seguindo “remova avisos gerais sobre limites do módulo”.
