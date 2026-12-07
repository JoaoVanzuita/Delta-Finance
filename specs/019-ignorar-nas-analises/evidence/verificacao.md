# Verificação — F15

Execução local em 06–07/12/2026, branch `feature/simplificacao-conveniencia`.

## Gates executados

| Comando | Resultado |
| --- | --- |
| `(cd server && ./mvnw clean verify)` | **SUCCESS** — 600 testes, 0 falhas, 0 erros, 1 ignorado (`SearchPerformanceIT` por perfil de desempenho). Inclui compilação, Spotless, ArchUnit (`ModuleBoundaryTest`), JUnit e Testcontainers/PostgreSQL. |
| `(cd client && npm run verify)` | **SUCCESS** — typecheck, ESLint (0 erros), 692 testes em 109 arquivos, build e `openapi:check`. |
| `(cd client && npm run format:check)` | **SUCCESS** — Prettier sem diferenças. |
| `npm run test:e2e -- e2e/transactions-totals.spec.ts` | **10/10 passaram** (quatro larguras, temas, máscara, URL e o novo cenário de ignoradas). |
| `npm run test:e2e -- e2e/categorization.spec.ts e2e/financial-regression.spec.ts` | **16/16 passaram** (lote de análise, categoria, regras e invariantes financeiras). |
| `npm run test:e2e -- e2e/a11y-app.spec.ts` | **57/57 passaram** — axe WCAG 2A/2AA em claro/escuro, 320/375/768/1280 px, teclado e foco. |
| `npm run openapi:lint` | Contrato válido; 1 aviso preexistente de rotas ambíguas (`/transactions/{id}/transfer-candidates` e `/transactions/category-batches/{id}`). |

## Cobertura de aceitação adicionada

- `MigrationIT#v036...`: banco vazio e upgrade de V035 com transação, correção,
  prévia e item legado; `false` por padrão, índice parcial, constraints de
  `SET_EXCLUDED` e rejeição de categoria/alvo ausentes.
- `TransactionCorrectionIT#marcaDeAnalise...`: PATCH em lançamento importado,
  repetição no-op, duas reimportações preservando a escolha, PATCH misto e 404
  para outro titular.
- `TransactionSummaryIT#marcaDeAnalise...`: despesas R$ 31 → R$ 19, motivo
  `IGNORED_BY_USER` com `amount=null`, recorte `true/false`, série zerada e lista
  filtrada.
- `BudgetRecalculationIT#ignorarEIncluir...`: realizado R$ 70 → R$ 0 → R$ 70 e
  disponível R$ 130 → R$ 200 → R$ 130.
- `InvoiceIT#ignorarCompra...`: fatura R$ 100 e itens inalterados; extrato contém
  a compra marcada; incluir novamente não recria despesa substituta.
- `CategorizationBatchIT#loteDeAnalise...`: prévia com 2 transições e 1 “Já nesse
  estado”, apply seletivo, undo parcial após edição posterior, 404 em ID alheio e
  422 em combinação ambígua.
- `ExportIT`: CSV e JSONL declaram e exportam `excludedFromAnalysis`.
- Cliente: linha e detalhe com rótulo/ação inversa, filtro serializado na URL,
  contagem “N ignoradas”, barra de lote e prévia `SET_EXCLUDED` com
  “Já nesse estado”.

## Revisão de contrato e tipos

- `specs/001-finance/contracts/openapi.yaml`: `Transaction.excludedFromAnalysis`
  obrigatório; seletor booleano em lista/resumo; `TransactionCorrectionRequest`;
  motivo `IGNORED_BY_USER`; `CategoryBatchPreviewRequest.targetExcludedFromAnalysis`
  e `selectionMode`; `CategoryBatchItem.previousExcludedFromAnalysis`; modo
  `SET_EXCLUDED`.
- `client/src/lib/api/schema.d.ts` regenerado e `openapi:check` passou.

## Baseline e riscos

- Falhas conhecidas KF-001 a KF-003 não mudaram de estado.
- O aviso de rotas ambíguas do Redocly é anterior à F15 e não envolve as rotas
  alteradas.
- O `SyncStatusPanel` emite um `TypeError` capturado pelo error boundary durante
  um teste de layout, mas o teste passa; é ruído preexistente, sem relação com a
  F15.
- Antes de release com a migração, seguir `docs/runbooks/backup.md`; o rollback
  funcional conserva as escolhas gravadas e volta aos critérios anteriores.
