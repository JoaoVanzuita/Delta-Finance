# Validação da implementação futura — F17

Usar o ambiente de desenvolvimento documentado no README, Java 25, Node 24, dependências do cliente e Docker disponível para Testcontainers. Para as verificações de interface, usar as fixtures locais do projeto com datas controladas, duas sessões e conexões independentes. A criação do histórico de teste ocorre na fixture; a captura manual do produto só registra a data atual.

## 1. Verificar o cálculo com valores conhecidos

Fixar o mês em novembro de 2026, com B = 31/10 e E = 30/11. Consultar `GET /api/v1/investments/returns?from=2026-11&to=2026-11` na sessão da fixture e conferir a mesma linha na tabela de Investimentos.

| Observações em BRL | Resultado esperado |
| --- | --- |
| Início e fim 50.000, proventos 400, sem movimentos | netApplied 0, appreciation 0, income 400, gain 400, rate 0,80%. |
| Início 50.000, compra de 10.000 em 15/11, fim 60.550 | Peso 15/30, capital ponderado 55.000, apreciação e ganho 550, taxa 1,00%. |
| Início 50.000, venda integral por 50.000 em 30/11, fechamento comprovadamente zero | netApplied −50.000, ganho 0, taxa 0,00% (`rate = 0.000000`). |
| Início 50.000, fim 49.000, sem fluxos ou proventos | Perda de 1.000, taxa −2,00%. |
| Início zero conhecido, aporte de 1.000, fim 1.020 | Ganho 20, `rate = null`, motivo `INVALID_RATE_BASE`; não exibir 0,00%. |
| Primeiro fechamento disponível em 30/11, sem base anterior | Novembro UNAVAILABLE, campos derivados nulos. Em dezembro a leitura até hoje já pode usar 30/11. |
| Captura inicial intramês em 10/11, leitura em 20/11 | Prévia PARTIAL desde 10/11, com fluxos/proventos de 11 a 20/11. Um pagamento em 10/11 fica fora da prévia. |
| Posição BRL do primeiro exemplo mais posição USD e juros em USD | Parcela BRL continua em R$ 400, cobertura PARTIAL, motivo de moeda. |
| Posição temporariamente indisponível ou mês intermediário sem captura | Aviso de cobertura e lacuna visível, sem perda fictícia nem encadeamento sobre taxa indisponível. |

### Casos adicionais de consistência

- Referência de 1,00% com taxa de 0,80%: `differencePp = −0,20` p.p.; o sinal é `rate − reference`.
- `from` posterior ao primeiro mês calculável: `accumulated.from` coincide com o `from` efetivo e as linhas mensais começam nele.
- Intervalo de 37 meses: 422 `VALIDATION_FAILED`; a janela máxima é 36 meses.
- Classe personalizada do titular: aparece no filtro e nos totais conforme a regra de classes aceitas.
- Item com `stale = true`: qualidade PARTIAL e motivo `STALE_POSITION`, sem tratar o valor como observação atual.
- Crédito bancário `POSTED`/`RECONCILED`, com e sem vínculo: paridade com Proventos; sem classe, `CLASS_UNATTRIBUTED`.
- Transferência entre contas próprias e saldo em BANK: não entram em `netApplied` nem alteram valorização ou ganho.

Comparar a soma de income com `GET /api/v1/investments/income` usando as mesmas datas efetivas. Incluir pagamento repetido entre instituição e crédito bancário, um lançamento manual, um crédito BRL sem posição e um crédito bancário `POSTED`/`RECONCILED` com e sem vínculo. Confirmar a paridade do consolidado, a atribuição no filtro FII, `CLASS_UNATTRIBUTED` quando não houver classe e a exclusão de movimentos de caixa. Repetir a sincronização da fixture e a leitura para verificar estabilidade.

## 2. Verificar referência e conta

1. Salvar “Cofrinho” com 0,80% a.m. e recarregar. No primeiro exemplo, a diferença é 0,00 p.p. (taxa − referência). Com referência de 1,00%, a diferença passa a −0,20 p.p. Com dois meses de 1% e 2%, esperar 3,02% acumulados.
2. Preparar duas conexões com recursos de investimento verificados e contas BANK. Incluir uma conta de terceiro, um cartão e uma conta manual nos dados de controle. Incluir também uma conexão só com `products` declarado, sem recursos verificados, e outra com `scope` `UNKNOWN`/`ERROR`; nenhuma deve sugerir. Conferir os nomes candidatos e confirmar uma conta. Atualizar a página, verificar a sugestão restante e o provento bancário que se tornou elegível. Desmarcar em Contas e repetir a leitura.
3. Conferir o comportamento em duas sessões, incluindo confirmação de ID alheio e inexistente (404 equivalente). Exportar, rotacionar a chave e excluir apenas o titular de teste. Verificar a preferência no arquivo autorizado, a releitura após rotação e a remoção no ciclo de exclusão.

## 3. Executar os gates no repositório

Na implementação, com o OpenAPI e tipos gerados sincronizados, executar a partir da raiz:

```bash
(cd server && ./mvnw verify)
(cd client && npm run verify && npm run format:check)
(cd client && npm run test:e2e -- e2e/investments.spec.ts e2e/wealth.spec.ts e2e/month-navigation.spec.ts e2e/navigation.spec.ts)
```

Conferir as rotas /investments, /investments?tab=positions, /investments?tab=income, /investments?tab=contributions e /wealth. Alternar meses e classes pelo teclado, recarregar link com month, verificar a tabela equivalente às barras e a indicação “até hoje”. Exercitar estados de erro, vazio, sessão expirada e sincronização pendente, incluindo 422 `VALIDATION_FAILED` e 500 `INTERNAL_ERROR`. Conferir cobertura, última tentativa, última sincronização bem-sucedida e frescor na aba Rendimento. Validar o limite de 36 meses. Medir em 320, 375, 768 e 1280 px, em claro/escuro e com máscara ativa, inclusive rótulos acessíveis e tooltips. Registrar passos, destinos, termos visíveis, resultados dos gates e eventuais falhas conhecidas em evidence/ da feature. Para a release com migração, seguir o [runbook de backup cifrado](../../docs/runbooks/backup.md).
