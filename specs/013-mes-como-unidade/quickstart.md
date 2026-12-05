# Roteiro de validação da F09

Executar após implementar as tarefas. Preparar o cliente com as versões do manifesto (Node 24 e npm 11), dependências do lockfile e Chromium do Playwright. Usar a sessão e as fixtures sintéticas dos testes de navegação, recorrência e transações. O Playwright inicia o preview local conforme `client/playwright.config.ts`.

## Comandos

A partir de `client/`, executar:

```sh
npm ci
npx playwright install chromium
npm test
npm run test:e2e -- e2e/month-navigation.spec.ts e2e/navigation.spec.ts e2e/dashboard.spec.ts e2e/budgets.spec.ts e2e/recurring-agenda.spec.ts e2e/transactions-search.spec.ts e2e/transactions-totals.spec.ts
npm run verify
npm run format:check
```

O gate de OpenAPI faz parte de `verify`. Rodá-lo sobre a base integrada da F08 e atribuir eventuais diferenças à feature de origem. Como verificação de regressão da entrega, rodar `./mvnw verify` a partir de `server/` com os pré-requisitos de integração do projeto.

## Casos de aceite

| Cenário | Ação | Resultado a conferir |
| --- | --- | --- |
| Mês padrão | Fixar o relógio em 01/01/2027 às 01h UTC e abrir as telas sem parâmetros, inclusive em navegador com outro fuso. Abrir com `month=2026-13`. | Dezembro de 2026 em São Paulo. O valor inválido não chega à consulta. |
| Seleção direta e limites | Em Orçamento, escolher fevereiro de 2024 pelo botão central. Na agenda e no Início, repetir pelo endereço. Testar setas em janeiro e dezembro. | Fevereiro usa dias 1–29. Agenda e resumo pedem as mesmas datas. Setas atravessam o ano com uma ação. |
| Início avançado | Abrir um link com `period=WEEK`, outro com `period=YEAR` e um com duas contas e apenas `to`. Alternar em “Mais filtros” e voltar ao mês. | A API recebe os argumentos legados e os filtros de conta corretos. O modo mensal volta a mostrar o seletor, inclusive no mês vazio. |
| Busca, total e lote | Distribuir despesas da mesma categoria entre outubro, novembro e dezembro. Buscar “café” em novembro, selecionar todos, ver prévia e mudar o mês. Tocar uma barra da série. | Lista, resumo e prévia recebem as mesmas datas e filtros. A série conserva 12 meses. A troca de mês limpa seleção e página. Conferir o total de uma categoria também no Dashboard, Orçamento e composição usando dados só dessa categoria, todas as contas e sem busca. |
| Intervalo e histórico | Abrir Transações em novembro, aplicar 20/11 a 05/12, remover o chip, selecionar “Todo o histórico” e voltar. Repetir com link antigo com apenas `from` ou `to`. | O intervalo substitui o seletor, remoção recupera o mês e a busca, o histórico omite as datas e o resumo identifica os últimos 12 meses. Um limite isolado segue isolado. |
| Cinco destinos | A partir do Início em novembro, seguir pelo menu a Transações, Orçamento, Previsões, Cartões e Início. Recarregar, abrir em nova aba autenticada, voltar e avançar. | Destinos têm `month=2026-11`; cada entrada restaura a consulta. A lista de cartões mantém seus dados habituais. O menu não repassa filtros de conta ou busca. |
| Links de detalhe | Abrir uma transação por ID fora do mês da lista, retornar à composição do Orçamento e abrir uma fatura por ID. Repetir com ID de outro titular em fixture isolada. | Detalhe e retorno funcionam com os identificadores da URL. Recurso de outro titular continua indistinguível de inexistente. |
| Falhas e acesso | Testar mês vazio, resposta atrasada do mês anterior, erro de leitura, sessão expirada e indicador de atualização pendente. Abrir seletor, cancelar com Esc e confirmar outra escolha somente por teclado. | Conteúdo e mensagens pertencem ao período selecionado. Erro admite recuperação. Foco retorna ao botão central, e o leitor de tela anuncia a escolha sem revelar valores mascarados. |

Registrar contagem de passos antes e depois para “consultar o mês anterior”, número de destinos e termos técnicos na primeira dobra. Guardar em `evidence/` os resultados de Playwright, axe, teclado e leitura manual com leitor de tela, mais capturas a 320, 375, 768 e 1280 px nos dois temas com máscara ativa. [Contrato de navegação](contracts/navigation.md)
