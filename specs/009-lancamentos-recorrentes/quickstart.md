# Validação da F07 após implementação

Executar a partir da raiz em um ambiente de teste descartável. Usar Java 25, Docker disponível para Testcontainers, Node 24, npm 11 e Chromium do Playwright. As suítes e a rota indicadas aqui existem; os resultados da execução estão no fim deste arquivo.

## Preparação e comandos

```bash
(cd client && npm ci && npx playwright install chromium)
(cd server && ./mvnw verify)
(cd client && npm run verify && npm run format:check)
(cd client && npm run test -- src/features/recurring)
(cd client && npm run test:e2e -- e2e/recurring-agenda.spec.ts e2e/recurring.spec.ts e2e/recurring-lifecycle.spec.ts e2e/a11y-app.spec.ts e2e/responsive-app.spec.ts e2e/navigation.spec.ts)
```

Guardar no relatório Playwright o resultado individual das três suítes F07 (agenda, associação e ciclo da regra), sem skips nos cenários exigidos. Conferir nos relatórios Failsafe que os IT com PostgreSQL realmente executaram. O preview do Playwright usa a porta 4173, locale pt-BR e fuso America/Sao_Paulo. Registrar a rota em `client/e2e/auditRoutes.ts`. Aceitar fixtures de rede para copy, falha e relógio da tela. Provar saldo, histórico e exclusividade contra a API e o PostgreSQL reais em IT. Para smoke integrado, usar o ambiente de desenvolvimento isolado descrito no README, efetuar login com um titular de teste e seguir o percurso “Planejamento → Previsões”. Usar apenas contas bancárias e extratos sintéticos.

O resumo da agenda e a prévia usam o mês-calendário completo do titular, a moeda e o sentido; filtros de conta bancária ou categoria restringem apenas as linhas. Nomear o escopo como “Todas as previsões de maio”. Preparar dois titulares A e B com conta corrente e cartão próprios. Injetar `Clock.fixed` no backend. Guardar GETs do mesmo titular, intervalo e moeda para a transação, resumo de caixa, Dashboard, orçamento e fatura antes de cada decisão. Comparar os campos financeiros e as contagens após a ação, inclusive quando falha. O [contrato HTTP](contracts/api.md) descreve as chamadas e o [modelo](data-model.md) fornece as expectativas de vigência.

## Cenários reproduzíveis

| Caso | Preparar e agir | Resultado esperado |
| --- | --- | --- |
| Calendário · SC-001 | Mensais nos dias 29, 30, 31 desde janeiro de 2027; avançar até março e repetir em 2028. Anual em 29/02/2028 nos três anos seguintes e em 2032. Semanal atravessando ano e feriado. | 28/02/2027, 29/02/2028 e retorno a 29/30/31 em março; 30/04 e 31/05 para a âncora 31. Anual usa 28/02 e volta a 29/02 em 2032. Semanal avança sete datas civis. |
| Janela e virada · SC-001/004 | Fixar 04/05 local com ocorrência em 05/05. Testar 0, 1, 90 e 91 na agenda e na API: aceitar os limites 1 e 90, bloquear os demais na agenda e devolver 422 na API mantendo a preferência anterior; o editor da regra não expõe o horizonte. Executar com N=1, 60 e 90, encolher e reampliar, repetir e disparar dois trabalhadores. Simular 02:59:59Z e 03:00:00Z dos dias 05 e 06/05/2027. | Apenas datas no intervalo inclusivo, uma por regra/data e IDs estáveis; duas regras podem cair no mesmo dia. UPCOMING → DUE → OVERDUE, sem rótulo de atraso ou mudança de realizado. Cobrir reinício depois de falha/commit e retomada da janela sem criar anos. |
| Vigência · SC-004 | Manter uma passada aberta, uma futura confirmada e uma pulada. Editar quantia e frequência. Em outra regra mensal do dia 5, pausar em 05/04, retomar em 06/05, encerrar e consultar histórico. | Alterações alcançam abertas a partir de hoje; decisões e termos históricos preservados. Próxima data 05/06 no exemplo de pausa com cadência mensal mantida. Datas transcorridas na pausa não viram vencidas. Encerrada rejeita retomada. |
| Tolerância · FR-005/006 | Previsto 100 em 10/05. Testar lançamento de 105 nos dias 07 e 13 com sinal independente no contrato de teste. Repetir com 95, 105,01, dias 06/14, sinal ausente, descrição idêntica, moeda/conta bancária/sentido incompatíveis e categoria ausente/divergente. Testar o adaptador atual com estabelecimento derivado de texto. | Limites inferior e superior inclusivos. R$ 105,01, dias externos e divergência monetária sem sinal ficam fora das sugestões. Valor exato admite sugestão com os demais filtros. Categoria auxilia. Na manual, divergência de valor/data permitida, demais filtros obrigatórios. Sem valor previsto, apenas escolha manual. |
| Aluguel e salário · SC-002/003 | Em maio há aluguel 1.000 em 05/05 e assinatura 200; débito real de 980 em 06/05. Abrir revisão manual, cancelar, confirmar, repetir, desfazer. Repetir para salário previsto 3.000 e crédito efetivo 3.100; depois para 31/05 versus 01/06. | No aluguel, duas datas e estados, 1.200 → 200 previstos, 980 já registrados e diferença de 20. Cancelar mantém 1.200, reenvio mantém 200, desfazer restaura 1.200. Na receita sai o valor previsto de 3.000; no caso entre meses o previsto cai em maio, o efetivo pertence a junho. Comparar realizado ao centavo. |
| Valor em aberto · SC-006 | Assinatura 200, estimativa de água 80, luz sem valor. Associar luz ao débito de 95 e desfazer. Repetir com todos os montantes desconhecidos. | 280 parcial → 280 completo → 280 parcial. Contagem 3 → 2 → 3. Quantia da luz e diferença omitidas; o débito real aparece uma vez. Todo desconhecido não exibe soma zero. |
| Cartão, parcela e importação · SC-003/004 | Importar assinatura no cartão, uma parcela só projetada, uma parcela com lançamento individual, pagamento nas duas pontas, transferência própria, estorno e item pendente. Reimportar, incluir candidato novo após a data, ignorar um par; no mês seguinte trazer candidato único exato. | Candidato é a compra/lançamento elegível, nunca o espelho, a parcela só projetada, pagamento, transferência, estorno ou pendente. Uma compra e um item de fatura antes e depois, sem nova despesa. Ignorar mantém outros pares, escolha manual ainda alcança o ignorado; pular fecha a data. Cada confirmação depende do titular. |
| Corrida e recuperação · FR-008/010 | Com barreira entre duas sessões, confirmar mesmo par; repetir com duas ocorrências disputando um lançamento, depois com dois lançamentos para uma ocorrência. Alterar/excluir a origem entre prévia e commit, corrigir depois do commit e reimportar; simular rollback e resposta perdida. | Um vínculo ativo por ponta, uma retirada do previsto e um histórico de sucesso. Conflito exige releitura, origem inelegível reabre previsão com registro da invalidação. Depois de voltar a ser elegível, só nova decisão pode associar. Sem escrita parcial ou decisão revivida por retry tardio. |
| Correções posteriores · FR-010 | Para SUGGESTED e MANUAL, confirmar, mudar só a categoria mantendo natureza; depois alterar o valor ainda dentro de 5%. Em casos separados alterar só a data dentro de três dias, ou gravar POSTED → PENDING → POSTED em dois commits, sem leitura ou job entre eles. Repetir com rollback e com reimportação idêntica. | Categoria compatível mantém ACTIVE e o total. Valor, data e perda transitória invalidam uma única vez, restauram a previsão elegível no período original e exigem nova confirmação. No rollback ou reimportação idêntica, vínculo e histórico permanecem. O realizado reflete apenas o extrato. |
| Identidade e versão · FR-004/008 | Selecionar o segundo de dois débitos homônimos. Comparar o POST de confirmação e o GET da ocorrência após recarga. Desfazer com a versão recebida e testar um pedido distinto com versão obsoleta. | Mesmo matchId, version e transactionId no vínculo ativo, detalhe da segunda transação. Desfazer usa match.version; versão obsoleta dá 409 sem segundo efeito. |
| Isolamento e manutenção · SC-005 | B tenta ler, filtrar, alterar, confirmar e desfazer IDs de A e usar seu token/cursor. Rodar job para ambos, exportar B e excluir A no fluxo de privacidade. Testar exclusão manual de transação, falha do provedor e desconexão com descarte de dados. | 404 indistinguível para recursos alheios, logs sem dados financeiros. Manutenção e exportação escopadas. Dados de B preservados no expurgo de A. Falha remota não apaga registros locais, exclusão real não é bloqueada pelo histórico F07. |
| Expurgo e replay · FR-010 | Obter comprovantes de A e B. Antes de 24 h, descartar os dados de uma conexão de A; repetir em outro cenário com descarte global. Reenviar a chave original e consultar detalhe, histórico e exportação. Concorrer expurgo com o preenchimento tardio do cache. Repetir sem apagar dados e com rollback do expurgo. | Após descarte efetivo, 409 RECURRING_RECEIPT_REVOKED sem dados financeiros nem nova decisão. Somem identificador e dados do lançamento descartado em detalhe, histórico e exportação. Previsão e decisão permitidas continuam consultáveis. O cache não recupera o corpo antigo. B mantém seu comprovante; sem descarte ou com rollback, o replay continua válido. |
| Migração e cifra · portão técnico | Aplicar Flyway em banco vazio e vindo de V033 com dados anteriores. Inspecionar metadados e dados de fixtures, rotacionar a chave, trocar AAD entre dois registros e simular falha de leitura. | Unicidades/índices presentes, regras antigas de saldo intactas, novos campos sensíveis cifrados e legíveis após rotação. AAD indevido falha com segurança. Falha criptográfica não vira valor aberto. |
| Compreensão, copy e acessibilidade · SC-002/005 | Executar a [matriz de presença e ausência](contracts/interface.md) em componente e navegador. Registrar teclado, foco, axe, telas estreitas/largas e estados vazio, erro, carregamento e sessão expirada. Com cinco pessoas, abrir a prévia do aluguel, cronometrar e pedir que identifiquem previsão, débito e quanto restará em aberto antes de confirmar. | Pelo menos quatro das cinco pessoas identificam os três fatos sem ajuda em até um minuto. Evidência de interface nos breakpoints e nenhum texto retirado visível. Os testes automatizados não substituem a medição com pessoas. |

Durante os ensaios de escrita, comparar data, quantia, conta bancária, categoria, estado e histórico de correções do lançamento original. Registrar também contagens de transações, itens, parcelas, pagamentos e respectivos totais. O sucesso da feature exige que os únicos efeitos financeiros novos observáveis sejam no previsto em aberto.

## Exemplos fixados antes da implementação

| Exemplo | Entrada | Esperado | Teste |
| --- | --- | --- | --- |
| Fim de mês | Mensais 29, 30 e 31 de 2027-01 | 2027-02-28 (as três); 2027-03-29/30/31; 2027-04-30; 2027-05-31 | `RecurringCalendarTest` |
| Bissexto | Mensais 29/30/31 em 2028-02; anual 2028-02-29 | 2028-02-29; 2029/2030/2031-02-28; 2032-02-29 | `RecurringCalendarTest` |
| Janela | hoje 2027-05-04, N=1, 60, 90; N=0, 91 | `[hoje, hoje+N−1]`; 0 e 91 recusados | `RecurringCalendarTest`, `RecurringAgendaContractIT` |
| Cinco estados | prevista 2027-05-05 vista em 04, 05, 06/05; associada; pulada | UPCOMING, DUE, OVERDUE, MATCHED, SKIPPED | `OccurrenceRow.test.tsx`, `RecurringCalendarTest` |
| Quantias | 200 fixa, água estimada 80, luz em aberto | `280.00` parcial, 3 abertas, 1 desconhecida | `RecurringAgendaContractIT`, `RecurringRealizedIT` |
| Tolerância | 100 em 10/05; 95/105 em 07 e 13/05 com contraparte; 94,99, 105,01, 06 e 14/05 | limites inclusivos; externos fora | `RecurringMatchingTest` |
| Desempate | dois lançamentos igualmente compatíveis | ordem por valor, proximidade, categoria e ID; nenhum pré-selecionado | `RecurringDecisionContractIT`, `MatchReview.test.tsx` |

## Resultados da execução · 03/12/2026

Execução local sobre a árvore ainda não commitada de `feature/roadmap-f07-recurring`.

| Comando | Resultado |
| --- | --- |
| `(cd server && ./mvnw -o verify)` | `BUILD SUCCESS`: 205 unitários; 519 IT, 0 falhas, 1 ignorado; JaCoCo, Spotless, Checkstyle e SpotBugs sem violações. |
| `(cd client && npm run verify)` | Tipos, lint (0 erros, 3 avisos em arquivos do Dashboard), 542 testes e build aprovados. A etapa final `openapi:check` compara `schema.d.ts` com o último commit e falha enquanto a alteração não for commitada; regenerar não muda o arquivo. |
| `(cd client && npm run format:check)` | Aprovado. |
| `npx playwright test` | 204 aprovados; as suítes `recurring*` repetidas 8 vezes, 88/88. |

Resultado individual das suítes F07: `recurring-agenda.spec.ts` 3/3, `recurring.spec.ts` 6/6 (percurso e larguras 320, 360, 390, 768 e 1280 px com axe, alvos de toque e capturas anexadas ao relatório), `recurring-lifecycle.spec.ts` 2/2.

Concorrência: `RecurringMatchConcurrencyIT` (5 cenários), `RecurringGenerationIT` (dois trabalhadores) e `RecurringLifecycleIT` (encerramento contra geração) passaram dentro do `verify`.

### Pendências

- **SC-002 não medido.** O ensaio com cinco pessoas (T051) não foi realizado.
- **Planos de consulta em extrato denso não inspecionados** (parte de T067). A leitura de candidatos filtra titular, conta bancária, datas e estado no SQL antes de decifrar; não há medição.
- **Smoke integrado não executado.** Os percursos Playwright usam respostas sintéticas de rede; o contrato com a API real é verificado pelos IT HTTP e pelos tipos gerados.
- A ausência de datas do intervalo pausado e a janela de previsão são verificadas na interface contra respostas sintéticas; a regra de geração é provada por `RecurringLifecycleIT` e `RecurringGenerationIT`.
- Os gatilhos de revisão por conta de investimento e reconciliação são exercitados por escrita direta no banco (`RecurringRevisionIT`), não pelos serviços produtores.
- Painel de próximas previsões no Dashboard (T064, opcional) não adotado.
