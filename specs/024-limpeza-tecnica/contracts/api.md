# Contrato proposto — Limpeza técnica

Recorte para incorporar ao [OpenAPI canônico](../../001-finance/contracts/openapi.yaml) na implementação. Prefixo `/api/v1`, titular obtido da sessão e proteção CSRF nas mutações. **Nenhuma rota nova é criada.** Uma operação ganha uma recusa nova e quatro operações saem do contrato.

## Operações removidas

As quatro operações abaixo foram marcadas `deprecated: true` na F21, perderam o último consumidor no cliente e são removidas nesta entrega, junto do seu código e dos tipos gerados.

| Método e caminho | Substituição | Observação |
| --- | --- | --- |
| GET `/budgets/months/{month}/entries` | GET `/transactions?categoryId=&month=` mais GET `/transactions/summary` | Composição do orçamento passa pela lista de Transações desde a F21. |
| GET `/investments/contributions` | GET `/investments/returns` (campo `netApplied`) | Aba Aportes removida na F21. |
| PUT `/accounts/{id}/reserved-balance-treatment` | Nenhuma: a escolha deixou de existir | Seletor de tratamento removido na F21. |
| POST `/invoices/{id}/reconcile-provider` | Nenhuma: a fatura do banco prevalece | Conciliação manual removida na F21. |

Antes de remover, uma busca em `client/src` confirma zero chamadas fora de `schema.d.ts`; depois, `client/src/lib/api/schema.d.ts` é regenerado e `npm run openapi:check` passa sem diff.

## Recusa de conexão duplicada

`POST /connections` e `PATCH /connections/{id}` ganham a recusa `422` abaixo. Os demais erros de conexão mantêm código e precedência.

| Situação | HTTP | Código | Precedência |
| --- | --- | --- | --- |
| Mesmo `itemId` já conectado | 409 | `ITEM_ALREADY_CONNECTED` (existente) | Primeiro |
| Limite de conexões atingido | 409 | `CONNECTION_LIMIT_REACHED` (existente) | Segundo |
| Instituição já ativa em outro item do titular | 422 | `CONNECTION_DUPLICATE_INSTITUTION` (novo) | Terceiro |
| Credenciais ausentes | 409 | `INTEGRATION_INCOMPLETE` (existente) | Antes dos anteriores |

Corpo da recusa nova:

```json
{
  "type": "about:blank",
  "title": "Banco já conectado",
  "status": 422,
  "detail": "O Nubank já está conectado nesta conta Delta. Cada conexão consome cotas do Open Finance. Para renovar o consentimento ou trocar o item, use a reconexão do item existente.",
  "code": "CONNECTION_DUPLICATE_INSTITUTION"
}
```

Regras da recusa:

- Vale para o titular da sessão apenas; conexão de outro titular nunca interfere.
- Conexões `ITEM_UNAVAILABLE` não contam para a verificação.
- Item sem instituição informada pelo provedor não é bloqueado.
- `PATCH /connections/{id}` mantém a reconexão do mesmo itemId; só é recusado quando a troca aponta para instituição já ativa em **outro** item.
- Nenhum dado do provedor entra na mensagem além do nome da instituição já exibido na tela.

## Operações preservadas

Sem alteração de caminho, payload, código de erro ou semântica: `GET/POST /integrations`, `POST /integrations/validate`, `GET/POST/DELETE/PATCH /connections`, `PUT/DELETE /connections/{id}/display-name`, `POST /connections/{id}/sync`, `GET /connections/{id}/quality` e todos os de `sync`. A fusão de módulos é interna e não aparece no contrato.

## Diagnóstico de cotas

Não há rota nova. O consumo estimado por execução fica em `sync_run.quota_estimate` e é exposto apenas onde a execução já é listada, se a listagem já devolver contadores; caso contrário, permanece interno para diagnóstico operacional, sem ampliar o payload atual.
