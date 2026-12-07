# Roteiro de validação — F15

Executar na etapa de implementação com Java 25, Node 24, npm, Docker para Testcontainers e o ambiente Playwright do projeto. Usar dois titulares de teste com dados sintéticos independentes. No mês A, criar uma conta em BRL, um cartão com duas compras efetivas de R$ 80 e R$ 20 na mesma categoria e fatura, e orçamento de R$ 150 nessa categoria. Deixar as demais despesas do recorte zeradas. Registrar o saldo observado e o total da fatura. Acrescentar as variações abaixo em cenários isolados.

| História | Ação | Resultado esperado |
| --- | --- | --- |
| US1 · compra | Pelo menu, ignorar R$ 80. Conferir Início, resumo de Transações, categoria, orçamento e composição no mês de vencimento. Incluir pelo detalhe. | Saídas R$ 100 → R$ 20 → R$ 100. Disponível do orçamento R$ 50 → R$ 130 → R$ 50. Em todas as leituras, fatura R$ 100 e mesmo saldo observado. Reabrir um detalhe com a revisão antiga recarrega a composição. |
| US1 · origens | Repetir em compra de fatura paga e em receita bancária de R$ 50. Reimportar duas vezes e repetir o PATCH com o mesmo estado. Exportar CSV e JSONL como titular. | Sem mudanças de saldo, fatura paga ou espelho. A receita ignorada contribui zero. Exportação mostra a última escolha. Há uma correção por transição efetiva. |
| US1 · competências | Criar compra parcelada em dois vencimentos. Marcar a origem. Repetir com todas as compras do ciclo marcadas, crédito vinculado e pagamento visto só pela conta pagadora. | Cada parcela sai do mês devido, a fatura oficial não reaparece como despesa substituta. O crédito só abate a compra elegível. O pagamento conserva a semântica do seu próprio recorte. |
| US2 · pesquisa | Marcar duas transações em páginas distintas. Ativar Ignoradas, combinar busca e período, navegar para trás e reabrir o endereço. Testar estado vazio, 1 e 2 marcadas. | Contagem de origens no recorte e classificação “Ignorada” por texto. Resumo e série só de ignoradas têm contribuição zero. Remover o filtro exibe ambas as situações. |
| US2 · sobreposição | Marcar transferência própria, lançamento pendente e valor em moeda estrangeira. Incluir novamente. | Cada origem marcada aparece uma vez com o motivo da escolha, sem soma entre moedas. Ao incluir, volta o motivo financeiro aplicável. |
| US3 · lote | Selecionar estados mistos por ID e depois todos os resultados de um filtro com uma exceção. Fazer prévia, aplicar, editar um item e desfazer dentro da janela. Repetir com prévia antiga, expiração e falha parcial. | Somente o conjunto congelado pode mudar. Já no alvo gera zero correções. O undo restaura os elegíveis e informa pulados. Os modos de categoria continuam operando com seus próprios campos. |
| Isolamento | Tentar ler e alterar uma transação ou lote de B como A. Usar um ID alheio em seleção explícita, exportar A e excluir A. | Recurso alheio e inexistente têm o mesmo 404. A exportação de A só contém seus registros e a exclusão de A preserva B. |

No cliente, conferir gravação em andamento, falha recuperável, sessão expirada, navegação por teclado, foco após a ação e leitura da linha esmaecida. Validar com axe em 320, 375, 768 e 1280 px, temas claro e escuro e máscara ativa. Registrar passos antes e depois a partir da linha visível, screenshots e resultado de cada cenário durante a execução.

## Comandos a partir da raiz

```bash
(cd server && ./mvnw -Dit.test=MigrationIT,TransactionCorrectionIT,TransactionSummaryIT,BudgetRecalculationIT,InvoiceIT,CategorizationBatchIT,ExportIT verify)
(cd server && ./mvnw verify)
(cd client && npm run verify && npm run format:check)
(cd client && npm run test:e2e -- e2e/transactions-totals.spec.ts e2e/transactions-search.spec.ts e2e/categorization.spec.ts e2e/financial-regression.spec.ts e2e/a11y-app.spec.ts)
```

Conferir o contrato e os tipos gerados no gate de OpenAPI, o orçamento de consultas e as falhas conhecidas KF-001 a KF-003 contra a baseline documentada da instalação. Aplicar o [checklist de revisão](../../docs/review-checklist.md). Antes de release com a migração, seguir o [runbook de backup cifrado](../../docs/runbooks/backup.md).
