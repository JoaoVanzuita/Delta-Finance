# Evidência — conferência do contrato de lançamento (T002)

Data: 06/12/2026. Comparação do recorte de `contracts/lancamento.md` com
`specs/001-finance/contracts/openapi.yaml` (operação `postTransactions`) e com
`client/src/lib/api/schema.d.ts`.

| Item do recorte | Contrato canônico | Situação |
| --- | --- | --- |
| Sessão e CSRF | `security: sessionCookie + csrfToken` em `POST /transactions` | Coberto pelo cliente existente (`credentials: include` e header `X-XSRF-TOKEN`). |
| `Idempotency-Key` | Parâmetro opcional `Idempotency-Key`; replay de 24 h no backend | Coberto por `IdempotencyIT` (replay, corpo divergente, TTL e isolamento por usuário). |
| Corpo | `ManualTransactionRequest`: `accountId`, `type`, `postedOn`, `amount` (string), `description`, `categoryId?`, `transferAccountId?`, `relatedTransactionId?`, `adjustmentReason?`, `notes?` | Tipos idênticos em `schema.d.ts`. Nenhuma alteração de contrato necessária. |
| Resposta 201 | `Transaction`, incluindo a perna de origem e `counterpartTransactionId` na transferência | Coberto por `ManualEntriesIT`. |
| Transferência | Duas pernas vinculadas, moeda herdada e destino ativo do titular | Coberto por `ManualEntriesIT` (duas pernas, saldo, isolamento); a validação de moeda existe em `ManualTransactionService`. |
| 409 por corpo divergente | `IDEMPOTENCY_KEY_REUSED` | Coberto por `IdempotencyIT`. |
| 401/403/404/422 | ProblemDetail com `code`/`requestId`; recurso alheio responde 404 | Coberto pelo cliente (`ApiError`) e por `ManualEntriesIT`. |
| Reembolso/chargeback/ajuste/observações | Campos e limites já descritos no schema | Coberto por `ManualEntriesIT`; o formulário completo já envia os campos. |

Conclusão: o painel rápido pode reutilizar `POST /transactions` sem rota nova. A
única lacuna de produto é o envio estável de `Idempotency-Key` a partir do wrapper
TypeScript, tratada em T003/T004.
