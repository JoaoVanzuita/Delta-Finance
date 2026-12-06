# Modelo de leitura da F12

| Conceito | Identidade e relações | Invariante |
| --- | --- | --- |
| Cartão e perfil | Conta CREDIT do titular, moeda, nome, limite, uso e proveniência do ciclo. | Uso estimado é identificado. Ciclo oficial completo conserva sua origem quando o titular edita o limite. |
| Recorte mensal | Titular da sessão + cartão + mês civil de dueDate. A seleção opcional de ID pertence a esse conjunto. | Um recorte contém zero, uma ou mais faturas. Uma fatura próxima é uma referência para outra consulta. |
| Fatura | Registro local do ciclo ou representação officialOnly. A referência expõe id, dueDate e cycleStart. | Fatura oficial associada complementa o ciclo uma vez. Uma evidência oficial sem composição tem detalhe incompleto e conserva as restrições de escrita. |
| Item | InvoiceItem vinculado à fatura, com occurredOn, kind, amount, efeito, origem e transação opcional conforme o tipo. | Compra, parcela, ajuste, estorno e crédito mantêm seus efeitos. O espelho de uma transação não constitui nova despesa. |
| Pagamento | InvoicePayment e possíveis pares de evidências manual/importada associados à fatura. | Preservar parcial, quitação, crédito excedente, idempotência e decisões prévias. Pagamento não aumenta o total de compras. |
| Qualidade da leitura | Carregando, disponível, vazio autorizado, inexistente, erro temporário e sessão expirada. | A interface mantém o mês solicitado no vazio e inibe ações de um detalhe anterior durante a troca. |

A F12 adiciona uma projeção de consulta. As transições financeiras seguem as regras atuais de InvoicePaymentService, InvoiceBalanceService e InvoiceReconciliationService. Nenhuma nova tabela, coluna, migração ou dado de exportação é necessário. [Tipos e regras de resposta](contracts/api.md)
