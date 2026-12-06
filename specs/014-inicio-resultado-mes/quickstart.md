# Roteiro de validação da F10

Executar durante a implementação, com JDK e Maven Wrapper do projeto, Docker disponível para Testcontainers, Node 24, npm 11 e Chromium do Playwright. Usar titulares e lançamentos sintéticos. O preview local é iniciado pela configuração do Playwright.

A partir de `server/`:

```sh
./mvnw -Dit.test=DashboardIT,TransactionSummaryIT,CardDueDateDashboardIT,FinalIsolationIT verify
./mvnw verify
```

A partir de `client/`, depois de atualizar o contrato e versionar a alteração esperada dos tipos gerados no gate de comparação:

```sh
npm ci
npx playwright install chromium
npm test -- src/features/dashboard
npm run test:e2e -- e2e/dashboard.spec.ts e2e/a11y-dashboard.spec.ts e2e/month-navigation.spec.ts e2e/transactions-totals.spec.ts
npm run verify
npm run format:check
```

## Aceite independente

| História | Preparação e ação | Resultado esperado |
| --- | --- | --- |
| US1 · Sinais | Fixar entradas em R$ 3.000,00 e variar despesas entre R$ 2.593,00, R$ 3.640,00 e R$ 3.000,00. Abrir diretamente cada mês. | Antes de qualquer interação, identificar respectivamente sobra de R$ 407,00, déficit de R$ 640,00 e equilíbrio. Saldo e dívida atuais continuam secundários. |
| US1 · Ausência e qualidade | Abrir mês completo sem movimentos, mês apenas com entrada, mês apenas com pendência e meses com cobertura parcial/desconhecida. Repetir sem contas e com falha do resumo. | Vazio confirmado, superávit, atenção pendente, parcial, indisponível, onboarding e retentativa distinguíveis. |
| US2 · Virada e estorno | Preparar outubro a março, com gasto de R$ 100,00 em janeiro e só estorno excedente em fevereiro. Manter a base fixa e comparar cada ponto com o resumo isolado. Acionar dezembro, Voltar e Avançar. | Seis meses ordenados, valores iguais aos respectivos resumos e seleção restaurada. Repetir com um filtro de categoria e verificar a alocação de destino. Conferir uma janela que contenha fevereiro bissexto. |
| US2 · Compatibilidade | Consultar a série legada sem `bucket`, uma janela mensal explícita válida e uma janela com limites inválidos. Simular falha apenas da série. | Legado conserva a granularidade, modo explícito respeita o contrato, erro de entrada é acionável e a falha não esvazia o resumo. |
| US3 · Conferência | Criar compra com vencimento no mês seguinte, pagamento da fatura e despesa sem categoria. Em outra fatura, usar o cenário oficial sem itens de R$ 300,00 da F19. Abrir cada categoria. | O campo de despesas da F08 fecha ao centavo em cada destino. A fatura oficial tem explicação e valor, mesmo sem linha de compra. Para categoria orçamentável, conferir também o Orçamento. |
| US3 · Escopo e análise | Repetir com uma conta, várias contas, intervalo legado e semana. Abrir “Ver análise”, alternar as três visões e retornar. | Destino preserva o recorte ou oferece composição local identificada. O foco e o período se mantêm. O primeiro nível não contém as abas nem as últimas movimentações. |

Registrar os passos antes e depois, o número de destinos e os termos técnicos visíveis na primeira dobra. Capturar a matriz de 320, 375, 390, 768 e 1280 px nos temas claro e escuro com máscara ativa. Verificar foco, toque, Escape, anúncios de mudança e ausência dos valores em texto, geometria e nomes acessíveis. Executar axe, testar uma troca rápida de mês com resposta atrasada, expiração de sessão e uma conta de outro titular. Guardar resultados em `specs/014-inicio-resultado-mes/evidence/` na futura entrega.
