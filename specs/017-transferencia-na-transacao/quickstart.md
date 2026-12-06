# Roteiro de validação da implementação — F13

Executar quando as tarefas estiverem implementadas. Usar Java 25, Docker com Testcontainers, Node 24, npm 11 e os navegadores Playwright do projeto. Usar as fixtures sintéticas das suítes de integração e os stubs da interface. Definir titular A com contas bancárias, cartão e ocorrências F07 e titular B independente. Comparar o mesmo período, moeda e contas antes e depois de cada decisão. O [contrato HTTP](contracts/api.md) define as chamadas e o [modelo](data-model.md) define o efeito esperado.

| Caso reproduzível | Ação e resultado a conferir |
| --- | --- |
| Duas contas de A | Importar −200 BRL em 30/11 e +200 BRL em 02/12. Conferir AUTO, rótulo e exclusão nos dois meses. Desfazer e repetir a importação duas vezes. A rejeição persiste e os saldos dos extratos são idênticos aos iniciais. |
| Fronteira e ambiguidade | Usar datas a 0, 2 e 3 dias, créditos de mesmo valor, valor divergente dentro da tolerância atual, moeda ausente, USD/BRL e crédito de B. Somente os exatos únicos dentro da janela de A confirmam. Empates aparecem uma vez por lançamento revisável e a rejeição de uma opção respeita as demais. |
| Pagamento | Importar débito e crédito identificado como pagamento a 7 e a 8 dias. Repetir sem crédito com total exato de fatura fechada a 7 dias do vencimento e com duas faturas plausíveis. Verificar compra contada uma vez, saída do pagador no recorte bancário, nenhuma liquidação duplicada mesmo com crédito importado depois e preservação de fatura paga. Usar estorno como controle negativo. |
| Mudança da origem e concorrência | Após AUTO, alterar um valor em um centavo, remover um lado, tornar pendente e importar um segundo candidato exato em execuções independentes. Verificar histórico, reabertura e projeções. Disputar o mesmo lado entre importação e duas decisões. Interromper e repetir o processamento e conferir exclusividade, efeitos e auditoria. |
| Revisão manual | Abrir o card, selecionar contraparte, depois classificar outro lançamento unilateralmente. Verificar categoria editada após reimportação e zero lançamentos adicionais. Em favorito antigo, verificar dúvida do mês anterior, URL, voltar/avançar, filtro, busca, mudança de página e N. |
| Recorrência | Criar fixa de 150 BRL com lançamento −150 na mesma conta a ±3 dias e controles de 4 dias, valor variável estimado e em aberto, conta errada, dois candidatos e duas ocorrências para o mesmo lançamento. Conferir origem na agenda, realizado idêntico, desfazer persistente e histórico de mudança material. |
| Propriedade e isolamento | Reiniciar a instância de teste com `delta.matching.auto-confirm=false`. Um novo exato aguarda decisão manual. Desfazer e revalidação de vínculos existentes seguem operantes. Tentar as leituras e comandos de A na sessão de B. Comparar o 404 ao de um UUID inexistente. |
| Acessibilidade e falhas | Em 320, 375, 768 e 1280 px, claro/escuro, máscara ligada, operar com teclado, fechar o drawer e observar foco. Cobrir erro ao carregar candidatos, expiração da sessão e N=0. Registrar ações até lista/detalhe e conceitos técnicos visíveis antes/depois. |

## Comandos a partir da raiz

```bash
(cd server && ./mvnw -Dit.test=InternalMatchIT,InvoiceIT,TransactionSummaryIT,RecurringImportIT,RecurringMatchConcurrencyIT,MigrationIT verify)
(cd client && npm ci && npm run verify && npm run format:check)
(cd client && npm run test:e2e -- e2e/reconciliation.spec.ts e2e/manual-reconciliation.spec.ts e2e/recurring-agenda.spec.ts e2e/transactions-totals.spec.ts e2e/a11y-app.spec.ts)
(cd server && ./mvnw verify)
```

Comparar `InvoiceIT` com a baseline de KF-001 a KF-003. Registrar a matriz e os resultados em `evidence/` da feature durante a implementação. Exigir ausência de regressões novas nos gates, tipos sincronizados ao OpenAPI, invariantes financeiras e nenhum dado pessoal nas evidências.
