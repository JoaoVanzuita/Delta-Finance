# Contrato proposto — Simplificações e remoções de baixo risco

Recorte para incorporar ao [OpenAPI canônico](../../001-finance/contracts/openapi.yaml) na implementação. Prefixo `/api/v1`, titular obtido da sessão e proteção CSRF nas mutações. Nenhuma rota nova é criada. Quatro operações recebem `deprecated: true` e continuam respondendo com o comportamento atual até a limpeza da fase seguinte.

## Rotas que perdem o último consumidor

| Método e caminho | Substituição | Efeito nesta entrega |
| --- | --- | --- |
| POST `/invoices/{id}/reconcile-provider` | Total do banco como valor exibido e divergência como aviso | Mantida, marcada obsoleta. Nenhuma tela a chama. |
| PUT `/accounts/{id}/reserved-balance-treatment` | Nenhuma: a escolha deixa de existir | Mantida, marcada obsoleta. Nenhuma tela a chama. |
| GET `/budgets/months/{month}/entries` | `GET /transactions` com `categoryId` e `month`, mais `GET /transactions/summary` | Mantida, marcada obsoleta. Nenhuma tela a chama. |
| GET `/investments/contributions` | `GET /investments/returns`, campo `netApplied` | Mantida, marcada obsoleta. Nenhuma tela a chama. |

Cada operação recebe `deprecated: true` e uma descrição de uma linha apontando a substituição. A remoção física, junto das colunas que perdem uso, pertence à F18.

## Fatura de cartão com informação do banco

`Invoice` ganha um campo e tem a semântica de `total` fixada.

| Campo | Situação | Regra |
| --- | --- | --- |
| `total` | Semântica alterada | Quando a fatura vem do provedor, é exatamente o total informado pelo banco. Em fatura manual, continua sendo a soma dos itens locais. |
| `totalSource` | Novo, obrigatório | `PROVIDER_BILL` ou `LOCAL_ITEMS`. É o critério que decide quais ações de fatura a interface oferece. |
| `source` | Mantido | `IMPORTED` ou `MANUAL`, como hoje. Não é critério suficiente: um cartão importado pode ter fatura manual. |
| `providerBill.totalDifference` | Mantido | Já é a diferença entre o total do banco e a soma das compras conhecidas. Passa a ser a única fonte do aviso de divergência. |
| `providerBill` | Mantido, nulável | Ausente quando a informação do banco ainda não chegou. Nesse caso `totalSource` é `LOCAL_ITEMS` e a interface usa o estado de indisponibilidade já existente. |
| `officialOnly`, `missingPurchases`, `hasAdjustments`, `adjustmentCount` | Mantidos | Sem mudança de significado. |

Forma da resposta:

```json
{
  "id": "60000000-0000-4000-8000-000000000001",
  "cardAccountId": "50000000-0000-4000-8000-000000000001",
  "cycleStart": "2026-11-02",
  "cycleEnd": "2026-12-01",
  "closingDate": "2026-12-01",
  "dueDate": "2026-12-10",
  "status": "CLOSED",
  "total": "830.00",
  "totalSource": "PROVIDER_BILL",
  "paymentsTotal": "0.00",
  "outstanding": "830.00",
  "source": "IMPORTED",
  "providerBill": {
    "comparable": true,
    "total": "830.00",
    "totalDifference": "-18.40",
    "reconciled": false
  }
}
```

`total` é o do banco, `totalSource` diz de onde veio e `totalDifference` explica a diferença em relação às compras conhecidas. A divergência não é persistida em claro nem devolvida em campo próprio: é lida de `providerBill`.

## Itens e pagamentos manuais

Sem rota nova. As operações existentes passam a recusar fatura cujo `totalSource` é `PROVIDER_BILL`.

| Operação | Efeito em `PROVIDER_BILL` |
| --- | --- |
| POST/PATCH/DELETE de item de fatura | `409` com código `INVOICE_MANAGED_BY_PROVIDER` |
| POST de pagamento de fatura | `409` com código `INVOICE_MANAGED_BY_PROVIDER` |

Em fatura com `totalSource` `LOCAL_ITEMS`, tudo continua como hoje, sem alteração de payload ou de validação.

A correção de categoria, a nota e o vínculo de estorno continuam aceitos nos dois casos: são operações de `PATCH` que não alteram o total cobrado.

```json
{
  "type": "about:blank",
  "title": "Fatura administrada pelo provedor",
  "status": 409,
  "code": "INVOICE_MANAGED_BY_PROVIDER",
  "detail": "Esta fatura é informada pelo banco. Itens e pagamentos vêm da importação."
}
```

## Saldo reservado

| Campo | Situação | Regra |
| --- | --- | --- |
| `Account.reservedBalanceTreatment` | Marcado obsoleto no schema | Continua sendo devolvido com o valor resolvido hoje. O cliente deixa de ler e de exibir. Nenhum efeito em saldo, análise ou patrimônio muda nesta entrega. |
| `Account.hasReservedBalance` | Mantido | Critério para a linha informativa. |
| `Account.reservedBalanceTotal` | Existente, passa a ser consumido | Valor da linha informativa. Ausência conhecida é devolvida como valor nulo com estado explícito, nunca como zero. |
| GET `/wealth/reserved-balances/{id}/history` | Mantida | Deixa de ser consumida pela interface. Entra na lista de candidatas à remoção na F18. |

`PUT /accounts/{id}/reserved-balance-treatment` e `PUT /connections/{id}/reserved-balance-treatment` continuam funcionando e sendo auditados, apenas sem consumidor na interface.

## Aplicação em lote e regra de categorização

Sem alteração de contrato.

| Operação | Regra |
| --- | --- |
| POST `/transactions/batch` | Sem mudança. `BatchMode` continua com os sete valores. A prévia é uma decisão do cliente. |
| Reversão de lote | Sem mudança de janela nem de payload. |
| POST `/categorization/rules` | Sem mudança. A oferta na edição rápida usa o mesmo payload. |
| GET `/categorization/rules` | Mantido. A página continua em Configurações. |
| Erros | Os códigos existentes de lote, reversão e regra duplicada continuam valendo. |

## Patrimônio

| Método e caminho | Situação | Regra |
| --- | --- | --- |
| GET `/wealth/history` | Mantida, consumida | Série mensal apresentada automaticamente. |
| GET `/wealth/history/{id}` | Mantida | Deixa de ser consumida pela interface. Candidata à remoção na F18. |
| POST `/wealth/history` | Mantida | Deixa de ter ação de captura manual na interface. |
| GET/POST/PATCH/DELETE `/wealth/manual-items` | Mantidas, consumidas | Cadastro, edição e exclusão continuam. |
| GET `/wealth/overview` | Mantido, consumido | Sem mudança de payload. |

## Erros e isolamento

ProblemDetail do projeto, com código estável e sem valor, descrição, instituição, credencial ou identificador externo bruto.

| Situação | Resultado |
| --- | --- |
| Sessão ausente | 401 |
| Fatura, conta, lançamento, lote ou regra de outro titular, em leitura ou escrita | 404 indistinguível de inexistente |
| Item ou pagamento em fatura `PROVIDER_BILL` | 409 `INVOICE_MANAGED_BY_PROVIDER` |
| Payload inválido nas operações mantidas | 422 com os códigos atuais |
| Operação obsoleta chamada por cliente antigo | Funciona como hoje, sem aviso bloqueante e sem alteração de resposta |

## Gates de contrato

- `npm run openapi:lint` verde.
- `npm run openapi:types` sem diff em `client/src/lib/api/schema.d.ts` após o commit dos tipos gerados.
- `npm run openapi:check` verde.
- Nenhum valor monetário novo em texto claro: `totalSource` é um enum e a divergência vem de `providerBill`, que já existia.
