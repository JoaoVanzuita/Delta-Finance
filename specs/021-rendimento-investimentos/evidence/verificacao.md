# Verificação da implementação — F17

**Data:** 07/12/2026 · **Ambiente:** desenvolvimento local, Java 25, Node 24, PostgreSQL 18.6 via
Testcontainers, dados sintéticos.

## Gates executados

| Gate | Comando | Resultado |
| --- | --- | --- |
| Backend completo | `cd server && ./mvnw verify` | **SUCESSO** — 637 testes; ArchUnit, SpotBugs, Checkstyle, Spotless, migrações e ITs |
| Cliente completo | `cd client && npm run verify` | **SUCESSO** — 110 arquivos, 704 testes; typecheck, lint, build e `openapi:check` |
| E2E de investimentos e patrimônio | `npm run test:e2e -- e2e/investments.spec.ts e2e/wealth.spec.ts e2e/month-navigation.spec.ts e2e/navigation.spec.ts` | **SUCESSO** — 33 testes, incluindo axe e overflow em 320/375/768/1280 px |
| Série longa | `InvestmentReturnIT#serieDeTrintaESeisMesesMantemConsultasLimitadasETempoPrevisivel` | **14 consultas**, **18 ms** com 36 meses e 37 fechamentos |
| Limite de 36 meses | `InvestmentReturnIT#validacoesRejeitamMesFuturoIntervaloLongoEClasseDesconhecida` | **422** `VALIDATION_FAILED` para intervalo de 37 meses |

## Cobertura por requisito

| Requisito | Evidência |
| --- | --- |
| FR-001 abrir em Rendimento e preservar navegação | `InvestmentsPage` com aba padrão `Rendimento`; `section-layouts` preserva `/wealth`, `month` e `tab`; testes de página e e2e |
| FR-002 aplicado, valorização e ganho | `InvestmentReturnCalculatorTest`, `InvestmentReturnIT` (exemplo de 50.000/400; aporte de 10.000; resgate total) |
| FR-003 Dietz, zero versus indisponível | vetores unitários e `InvestmentReturnIT` (`rate = 0.000000` no resgate, `null` + `INVALID_RATE_BASE` na base zero) |
| FR-004 fechamentos, cobertura e frescor | `InvestmentReturnSnapshotAdapter`, `WealthSnapshotIT`, `InvestmentReturnIT` (lacuna, primeiro mês, moeda estrangeira, `STALE_POSITION` no caminho de item antigo) |
| FR-005 classes e paridade com Proventos | `InvestmentReturnIncomeIT` (52,00 nas duas leituras; filtro FII com `CLASS_UNATTRIBUTED`) |
| FR-006 barras, tabela, acumulado e drawer | `InvestmentReturnSection` e `InvestmentReturnSection.test.tsx`; `InvestmentHoldingDrawer` mantém os dois resultados |
| FR-007 referência pessoal e diferença | `InvestmentPreferenceIT`, `InvestmentReturnIT` (−0,20 p.p.), `InvestmentReturnSection.test.tsx` |
| FR-008 conta sugerida | `InvestmentPerimeterSuggestionIT` (duas candidatas, cobertura verificada, já configurada, inativa, cartão, manual, escopos, isolamento, 404) |
| FR-009 privacidade e rotação | `ExportIT`, `AccountLifecycleIT`, `KeyRotationIT`, `InvestmentPreferenceIT` (auditoria sem rótulo/taxa) |
| FR-010 teclado, tabela e máscara | teste unitário de máscara; e2e de rendimento em 320/375/768/1280 px com axe e sem overflow |
| SC-001 a SC-005 | exemplos numéricos, paridade ao centavo e isolamento cobertos pelos testes acima |

## Regressões

O `./mvnw verify` executou as suítes de Dashboard, Transações, Orçamento, Patrimônio,
Aportes, Proventos, Cartões, Faturas, Privacidade, Exportação, Migração e Rotação de
chaves. Nenhuma regressão nova. As suítes de UI de Transações, Dashboard e Patrimônio
estão incluídas em `npm run verify` e e2e de `month-navigation`, `navigation` e `wealth`.

## Observações de performance

- A série de 36 meses executa 14 consultas independentemente do número de meses; não há
  consulta por mês.
- O tempo medido (18 ms) é local, com PostgreSQL em container; serve como limite de
  regressão, não como promessa de produção.
- Para um período explícito de 37 meses, a API responde 422 antes de calcular.

## Falhas conhecidas

- Nenhuma falha funcional identificada nos gates acima.
- A medição de tempo não inclui latência de rede nem cache frio do PostgreSQL.
- O limiar de `STALE_POSITION` usa 30 dias (referência da posição), alinhado ao resumo
  patrimonial; a captura grava o sinal `stale` do item. O ADR-0022 registra a escolha.
