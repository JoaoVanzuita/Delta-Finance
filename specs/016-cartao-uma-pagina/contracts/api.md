# Consulta da fatura por mês de vencimento

Recorte proposto para o [OpenAPI canônico](../../001-finance/contracts/openapi.yaml). Contrato aditivo no módulo invoices, com sessão por cookie. As operações atuais de listagem, detalhe por ID e escrita continuam atendendo seus consumidores.

`GET /api/v1/cards/{accountId}/invoices/by-month/{month}`

| Entrada | Semântica |
| --- | --- |
| accountId | UUID do cartão. O servidor obtém o titular da sessão. |
| month | Mês civil de vencimento, formato estrito YYYY-MM, de 0001-01 a 9999-12. Exemplo: 2026-12. |
| invoiceId (query opcional) | Desambigua ciclos do mesmo cartão e mês ou retoma a fatura de um favorito. Aceitar apenas um candidato daquele recorte. |

| Resposta | Corpo e uso |
| --- | --- |
| 200 · application/json | `InvoiceMonthDetail` estende `InvoiceDetail` com `sameMonthInvoices` e `purchasesTotal`. Os campos id, cardAccountId, dueDate, status, total, paymentsTotal, outstanding, appliedCredit, officialOnly, providerBill, items, payments e paymentPairs mantêm o significado do detalhe atual. |
| 400 · INVALID_REQUEST | Parâmetro malformado. |
| 401 | Sessão ausente ou expirada, conforme contrato comum. |
| 404 · NOT_FOUND | Recurso inexistente ou alheio, ou invoiceId incompatível com o recorte. Mesmo Problem sem sugestão. |
| 404 · INVOICE_MONTH_NOT_FOUND | Cartão próprio válido, mês sem fatura e nenhum invoiceId solicitado. Extensão opcional `nearestInvoice` só quando existe histórico nesse cartão. |
| 422 · VALIDATION_FAILED | A conta pertence ao titular e seu tipo não é cartão de crédito. |

**Identificação.** Cada referência de fatura contém `id` (UUID), `dueDate` e `cycleStart` (datas ISO). `sameMonthInvoices` é a lista ordenada das referências do recorte, inclusive a selecionada. Em caso de colisão, ordenar por vencimento, início do ciclo e ID crescentes. Selecionar a primeira por padrão e exibir a escolha de ciclo quando houver mais de uma. O mesmo ID identifica o detalhe e todas as mutações. Para mês vazio, escolher o menor afastamento em meses civis entre os meses disponíveis. Em empate preferir o anterior e aplicar a mesma ordenação dentro do mês. Exemplo de extensão do Problem para uma consulta de janeiro sem fatura:

```json
{"nearestInvoice":{"id":"00000000-0000-4000-8000-000000000010","dueDate":"2026-12-10","cycleStart":"2026-10-26"}}
```

**Valores.** O servidor calcula `purchasesTotal` como decimal textual na moeda do cartão, somando somente os itens efetivos PURCHASE e INSTALLMENT do ciclo, uma vez por item. Exibir como “Total de compras” (bruto). Créditos, estornos, ajustes, tributos, juros e pagamentos permanecem discriminados, com o efeito existente sobre o total da fatura. Em fatura exclusivamente oficial ou com lacuna de compras identificada, retornar null e informar detalhamento incompleto. O total da fatura continua autoritativo. A interface nunca infere saldo devedor subtraindo números exibidos.

**Leitura.** Resolver pelo dueDate da mesma visão usada pelo detalhe: vencimento local para a fatura local, vencimento oficial para a exclusivamente oficial. Considerar vínculos da fatura do banco antes de tratar evidência como órfã, inclusive ao atravessar a fronteira do mês. Nenhuma consulta cria fatura, aplica crédito, atualiza estado, reprocessa compras ou dispara sincronização. A busca de vizinha ocorre apenas após validar posse e constatar mês vazio. O histórico completo não é transferido ao navegador. Datas de ciclo e totais do titular não entram em logs.
