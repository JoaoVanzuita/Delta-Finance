# Como validar Simplificações e remoções de baixo risco

Usar o ambiente de desenvolvimento com key ring de teste, PostgreSQL e os pré-requisitos do repositório. Usar dois titulares fictícios, um com cartão importado e fatura do banco e outro com cartão cadastrado manualmente. Aplicar sobre uma base com histórico já produzido, porque a maior parte desta entrega é preservar números. Conferir o [modelo](data-model.md) e o [contrato](contracts/api.md).

## Linha de base obrigatória

Antes da primeira alteração, registrar em [evidence/baseline.md](evidence/baseline.md) para cada uma das oito áreas: os passos até concluir a tarefa, as superfícies com composição própria e os termos técnicos visíveis na primeira camada. Registrar também os números que precisam permanecer iguais: saldo de cada conta, total de cada fatura, patrimônio líquido, proventos do mês e totais de Início, Orçamento e Transações para três recortes fixos.

## Cenários

| Verificação | Ação | Resultado esperado |
| --- | --- | --- |
| Fatura do banco prevalece | Abrir um cartão importado cujo total do banco difere da soma das compras. Comparar com o aplicativo do banco. | Fatura exibe o total do banco. O detalhe mostra a divergência com os dois valores e a diferença. Não existe ação de conciliar. Nenhum item é criado ou alterado. |
| Ações restritas | No cartão importado, procurar incluir item e registrar pagamento. Repetir num cartão manual. | No importado as ações não existem e a chamada direta devolve 409 `INVOICE_MANAGED_BY_PROVIDER`. No manual tudo funciona como antes, inclusive pagamento parcial. |
| Divergência sem total do banco | Abrir um cartão importado cuja fatura ainda não recebeu informação do banco. | Estado de indisponibilidade explícito. Nenhum total manual e nenhum zero. |
| Lançamentos a partir do total | Em Orçamento, usar "Ver lançamentos" de uma categoria. Em Início, tocar no total e numa categoria. | As três entradas abrem Transações com o mesmo filtro de categoria e mês. O total exibido é igual ao que originou o clique. Os dois drawers de composição não existem mais. |
| Recorte vazio | Abrir os lançamentos de uma categoria sem movimento no mês. | Lista vazia com mês e categoria identificados e total zero identificado como zero real. |
| Detalhe sem jargão | Abrir um lançamento com regra aplicada e outro sem regra. | Primeira camada com categoria, conta, data, valor e notas. "Detalhes técnicos" recolhido revela o conteúdo atual. Estado vazio explícito no segundo caso. |
| Lote sem prévia | Aplicar categoria a 3 lançamentos e desfazer. Repetir com 60. | Até 50 aplica direto com aviso e desfazer. Acima de 50 a prévia aparece. O desfazer restaura inclusive itens que estavam sem categoria. |
| Regra na hora | Alterar a categoria de um lançamento com descrição reconhecível, aceitar a oferta e importar novamente. | A regra é criada só após confirmação e vale para a importação seguinte. Recusar mantém apenas a correção local. A oferta não aparece em transferência, pagamento de fatura, categoria limpa ou regra equivalente. |
| Reserva em uma linha | Abrir conta com reserva, conta sem reserva e conta com reserva desconhecida. Reabrir uma conta hoje em ativo separado. | Linha única na primeira, ausente na segunda, indisponível na terceira. O patrimônio líquido das três é idêntico ao da linha de base, inclusive na conta em ativo separado. |
| Investimentos sem Aportes | Abrir Investimentos e comparar o aplicado no mês com o valor de antes. Abrir um link com a aba antiga. | Abas Rendimento, Posições, Proventos e Patrimônio. O aplicado no mês em Rendimento é igual ao da aba removida. O link antigo abre Rendimento. Posições, proventos e patrimônio idênticos. |
| Patrimônio automático | Abrir Patrimônio num mês com histórico e num mês sem histórico. Tentar capturar posição. | Série mensal sem captura manual e sem drawer de registro. Mês sem registro mostra ausência com a data do último conhecido. Itens manuais continuam editáveis. Registros históricos presentes na exportação. |
| Invariante financeira | Repetir os três recortes fixos da linha de base depois de cada área. | Saldos, faturas, patrimônio, proventos e totais de Início, Orçamento e Transações iguais ao centavo. |
| Isolamento | Com o segundo titular, tentar ler e agir por ID em fatura, conta, lançamento, lote e regra. | 404 indistinguível em todos os casos. Nenhuma resposta revela existência. |
| Compatibilidade | Chamar as quatro operações obsoletas diretamente. Conferir `/openapi.yaml`. | Respondem como antes. Aparecem com `deprecated: true` e a substituição descrita. |
| Acessibilidade e máscara | Percorrer todas as telas tocadas a 320, 375, 768 e 1280 px, em temas claro e escuro, por teclado e com valores ocultos. | Sem violações de axe, foco previsível, rótulos associados e nenhuma quantia revelada em texto visível ou acessível. |

## Comandos de verificação futura

Na raiz de `server/`, com Docker disponível:

```sh
./mvnw -Dtest=InvoiceReconciliationServiceTest,ReservedBalanceTreatmentServiceTest test
./mvnw -Dit.test=InvoiceIT,AccountLifecycleIT,ExportIT,KeyRotationIT,WealthIT verify
./mvnw verify
```

Na raiz de `client/`, com as dependências instaladas:

```sh
npm run test -- src/features/transactions/__tests__ src/features/invoices/__tests__ src/features/accounts/__tests__ src/features/investments/__tests__ src/features/wealth/__tests__
npm run test:e2e -- e2e/transactions.spec.ts e2e/cards.spec.ts e2e/investments.spec.ts
npm run verify
npm run format:check
```

## Registro

Preencher [evidence/verification.md](evidence/verification.md) com a comparação antes/depois de cada área: passos, superfícies removidas, termos técnicos e os números da invariante financeira. Uma área só é declarada concluída com a comparação registrada e os gates verdes.
