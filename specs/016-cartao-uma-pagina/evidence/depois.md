# Evidência depois da F12

Data: 2026-12-06 · Árvore de trabalho sobre `1c433b8`.

## Mudança observável

- `GET /api/v1/cards/{accountId}/invoices/by-month/{month}` consulta pelo mês de
  vencimento, em modo somente leitura, com `invoiceId` opcional, ordenação
  estável e `purchasesTotal` bruto autoritativo. Mês vazio devolve
  `INVOICE_MONTH_NOT_FOUND` + `nearestInvoice`; cartão alheio/inexistente e
  `invoiceId` incompatível devolvem `NOT_FOUND` sem sugestão.
- `/cards/:accountId?month=AAAA-MM` passa a ser a página única de cartão e fatura
  (cabeçalho, seletor mensal, resumo, itens, pagamentos, compras sem fatura e
  engrenagem). Trocar mês limpa `invoiceId`, `itemId`, `paymentId` e `returnTo`.
- `/cards/:accountId/invoices` e `/invoices/:id` viraram adaptadores com
  `replace`, preservando mês, ID, destaques e `returnTo` interno de `/budgets`.
- Editar somente o limite de um cartão com ciclo oficial completo preserva os
  dias e a origem `PROVIDER`; alterar os dias muda para `USER`.

## Gates executados

| Gate | Comando | Resultado |
| --- | --- | --- |
| KF nominais | `./mvnw ... '-Dit.test=InvoiceIT#...' test-compile failsafe:integration-test failsafe:verify` | 3/3 PASS |
| Consulta mensal | `./mvnw -Dit.test=InvoiceMonthIT failsafe:integration-test failsafe:verify` | 10/10 PASS |
| Ordenação e vizinha | `./mvnw -Dtest=InvoiceCycleLookupTest test` | 4/4 PASS |
| Ciclo oficial × limite | `./mvnw -Dit.test=CardCycleImportIT failsafe:integration-test failsafe:verify` | 3/3 PASS |
| Orçamento de consultas | `./mvnw -Dit.test='QueryBudgetIT#consultaMensalNaoCresceComOHistoricoDoCartao' ...` | 1/1 PASS; curto == longo |
| Testes do cliente | `cd client && npm run verify` | 106 arquivos, 654/654 PASS; typecheck, lint, build e `openapi:check` verdes |
| Formatação | `npm run format:check` | limpo |
| Contrato OpenAPI | `npm run openapi:check` | válido; `schema.d.ts` sincronizado (1 aviso preexistente de rota ambígua) |
| Playwright do quickstart | `npx playwright test invoices.spec.ts navigation.spec.ts month-navigation.spec.ts financial-regression.spec.ts a11y-app.spec.ts card-month-a11y.spec.ts` | 105/105 PASS |
| Responsividade | `npx playwright test responsive-app.spec.ts` | 13/13 PASS (320/360/390/768/1280/1440 e zoom 200%) |
| Superfície do contrato | `./mvnw -Dit.test=ContractSurfaceIT failsafe:integration-test failsafe:verify` | 2/2 PASS |
| Fronteiras de módulo | `./mvnw -Dtest=ModuleBoundaryTest test` | 11/11 PASS |
| Spotless, Checkstyle e SpotBugs | `./mvnw -DskipTests verify` | BUILD SUCCESS, 0 violações |
| Suíte backend completa | `cd server && ./mvnw verify` | 582 testes, 0 falhas, 1 ignorado, BUILD SUCCESS |

`npm run openapi:check` compara o `schema.d.ts` gerado com o estado do Git; como
a mudança de contrato ainda está na árvore de trabalho, o gate só fica verde
depois de versionar o `schema.d.ts`. O diff é intencional.

### Playwright e axe

| Suíte | Resultado |
| --- | --- |
| `invoices.spec.ts` | 17/17 PASS (pagamento parcial/integral, repetição, recarga, pares, Bill, favorito e foco da engrenagem) |
| `month-navigation.spec.ts` | 13/13 PASS (lista → cartão no mês, larguras e temas) |
| `navigation.spec.ts` | 6/6 PASS (destinos e rota antiga) |
| `a11y-app.spec.ts` | 49/49 PASS (axe, teclado, foco, diálogos, sessão expirada) |
| `financial-regression.spec.ts` | 11/11 PASS (total, saldo, dívida, competência e pagamento) |
| `card-month-a11y.spec.ts` | 9/9 PASS (320/375/768/1280 px, claro/escuro, máscara, axe, vazio e sessão expirada) |
| `responsive-app.spec.ts` | 13/13 PASS (todas as rotas sem overflow e alvos de 44 px, incluindo zoom 200%) |

As capturas sintéticas estão em `evidence/capturas/` (16 imagens: fatura e mês
vazio nas quatro larguras e dois temas).

## Métricas e critérios

- **SC-001:** a partir da lista, uma ação (`Abrir cartão`) leva à página que já
  exibe total, vencimento e saldo devedor do mês; não há aba intermediária.
- **SC-002:** `InvoiceMonthIT` confirma total da fatura e `purchasesTotal`
  (60,00 em novembro; 40,00 em dezembro) sem misturar ciclos, fatura
  exclusivamente oficial com `purchasesTotal` nulo e cartão sem histórico sem
  sugestão; a baixa parcial continua delegada a `InvoicePaymentService` e
  `FinalInvoiceIT`.
- **SC-003:** a URL mensal aceita `invoiceId`, `itemId`, `paymentId` e
  `returnTo`; os adaptadores de URL antiga são cobertos por
  `legacy-redirects.test.tsx` (5 casos).
- **SC-004:** `card-month-a11y.spec.ts` cobre as duas jornadas (fatura e mês
  vazio) em 320, 375, 768 e 1280 px, claro e escuro, com máscara, axe e alvos
  de 44 px; `a11y-app.spec.ts` cobre teclado, foco, diálogos e sessão expirada.

## Consultas

`QueryBudgetIT#consultaMensalNaoCresceComOHistoricoDoCartao` mede a consulta
mensal antes e depois de 24 meses adicionais de histórico e exige o mesmo número
de consultas. O endpoint carrega o histórico em consultas constantes por cartão,
não proporcionais aos meses ou lançamentos visíveis.

## Review checklist

O `docs/review-checklist.md` foi aplicado ao endpoint e à tela: sessão e
`requireId`, escopo por `user_id`, isolamento A/B, `BigDecimal`/`Money`, GET sem
escrita, ProblemDetail, contrato sincronizado, query keys compartilhadas,
`lib/format`, estados de carga/erro/vazio, orçamento de consultas e ausência de
segredos em logs. As capturas e a auditoria axe estão registradas acima.

## Observações

- O `schema.d.ts` foi versionado no índice para o `openapi:check` comparar o
  estado de referência; o restante da mudança permanece na árvore de trabalho
  desta entrega.
- Em `InvoiceItemsList`, o item de fatura conserva a linha própria mesmo quando
  há vínculo com uma transação: ela carrega efeito no total, parcelas, destaque,
  histórico de correções e ações de edição que `TransactionRow` não representa.
  A linha de extrato continua sendo `TransactionRow` nas telas de transações.
