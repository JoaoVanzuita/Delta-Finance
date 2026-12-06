# Validar cartão e fatura em uma página

Roteiro para a fase de implementação. Usar a versão Java de .tool-versions, Node 24, npm 11, PostgreSQL de testes via Testcontainers e Docker ativo. Utilizar dados sintéticos e registrar revisão, data e resultado antes/depois.

## Gates

No diretório server, capturar os três casos de F00 e rodar a suíte completa após a mudança:

```bash
./mvnw -B --no-transfer-progress '-Dit.test=InvoiceIT#estornoAutomaticoViraEspelhoSemEfeitoDeRelatorio+transacaoPendenteSuspendeEEspelhoEReativaAoTornarEfetiva+remocaoNaOrigemSuspendeEspelhoAteReativacao' test-compile failsafe:integration-test failsafe:verify
./mvnw verify
```

No diretório client, após atualizar o contrato e regenerar os tipos:

```bash
npm ci
npx playwright install chromium
npm run verify
npm run format:check
npm run test:e2e -- invoices.spec.ts navigation.spec.ts month-navigation.spec.ts financial-regression.spec.ts a11y-app.spec.ts
```

O openapi:check compara schema.d.ts com o estado de referência do Git. Conferir o diff intencional da geração do contrato e executar o gate sobre essa versão.

## Verificação das jornadas

1. Usar uma compra em novembro com vencimento em dezembro. Abrir o cartão na lista de dezembro e verificar cabeçalho, data original, total bruto das compras, valor da fatura e pagamentos. Comparar com o detalhe por ID e com a projeção de gastos do mesmo recorte. Trocar para um mês vazio, abrir a vizinha sugerida e voltar. Testar empate, virada de ano, nenhum histórico e duas faturas no mesmo mês.
2. Com saldo devedor de R$ 100, registrar R$ 40 e repetir a mesma solicitação com a mesma chave. Esperar pago R$ 40, saldo R$ 60, consumo intacto. Conferir também excedente em crédito futuro, estorno único, pagamento importado/manual pareado, comparação da fatura do banco e correções auditadas. Repetir a leitura de fatura paga e exclusivamente oficial.
3. Simular compras sem fatura, página parcial, moeda diferente e falha de leitura. Conferir rótulos e recuperação. Alternar rapidamente mês e cartão. Verificar a identidade do alvo antes de abrir ou confirmar pagamento.
4. Abrir favoritos de fatura, item e pagamento, inclusive retorno ao orçamento, link antigo de lista e configurações. Exercitar nome, ciclo oficial completo e ciclo incompleto. Testar atualização só do limite e permanência da origem do ciclo.
5. Comparar dois titulares com cartões distintos, inclusive a consulta de vizinha e um ID incompatível. Validar a mesma resposta de recurso inexistente e o tratamento da sessão expirada. Conferir no banco que as leituras repetidas preservam contagens e datas das faturas.
6. Validar a navegação e o foco por teclado a 320, 375, 768 e 1280 px, claro/escuro e máscara. Registrar axe, capturas, número de passos até ler a fatura, contagem de destinos e termos técnicos na primeira dobra em evidence/. Inspecionar requisições e orçamento de consultas para histórico longo.

Registrar KF-001, KF-002 e KF-003 individualmente com esperado, observado e comparação à [baseline F00](../002-baseline-inventory/baseline/baseline-qa.md) e ao [recorte F05](../007-simplificar-contas-cartoes-faturas/quickstart.md). Aplicar docs/review-checklist.md.
