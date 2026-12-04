# Feature Specification — E01 · Proventos de conta de investimento

**Feature Branch** · `feature/investment-income-from-account`
**Created** · 2026-12-04
**Status** · Draft
**Input** · Mostre a origem do provento e o acesso ao lançamento bancário correspondente. Use a origem no ponto da decisão de registrar ou corrigir. Remova avisos gerais sobre limites do módulo. Reconhecer automaticamente créditos de rendimento em conta marcada como investimento como proventos, com origem explícita, sem criar segunda fonte de verdade e sem dupla contagem.

## Contexto da baseline

- **INV-012 / INV-025** · Os proventos hoje combinam `INTEREST` informados pela instituição e proventos manuais. Créditos de rendimento lançados na conta de investimento ficam em Transações, na categoria `rendimentos`. O Dashboard já os conta como receita, mas a área de Investimentos os ignora.
- **Caso observado** · Em uma instalação real, créditos de rendimento de FIIs na conta de investimento não têm `INTEREST` correspondente na instituição. A conta já está marcada como conta de investimento e a categoria `rendimentos` já existe.
- **Precedente** · A série de aportes já combina banco e instituição em memória, sem persistir o resultado. Esta feature usa o mesmo padrão: o provento de conta é uma leitura derivada da transação, que continua sendo a única fonte de verdade.
- **Guardrails aplicados** · G1 e G3: sync, fila, scheduler, retry, importação e idempotência ficam inalterados (FLOW-SYNC-CONNECTION intacto). G4: sem migration. G5: tudo escopado pelo titular. G6: sem dado real em fixture, log ou evidência. G7: OpenAPI e `schema.d.ts` sincronizados. INV-FIN-023 continua valendo: a leitura nova não participa do sync.

## Clarifications

### Session 2026-12-04

- Decisões fechadas antes desta sessão, que não são reabertas: só a categoria `rendimentos` entra; o banco entra no total de Proventos e em “Proventos considerados” da posição; a instituição e o manual prevalecem sobre o banco; a conta precisa estar marcada como conta de investimento. O caixa ocioso dos aportes fica fora de escopo (FR-015).
- Q: JCP só com valor bruto (instituição sem líquido ou manual digitado bruto) deve casar com o crédito líquido do banco? → A: Sim. Comparar com o líquido, com o bruto e, só para JCP, também com 85% do bruto, tolerância de R$ 0,01 (FR-008).
- Q: Manual e crédito de conta da mesma posição, a até 5 dias, mas com valor diferente: o que mostrar? → A: Os dois somam. O manual mostra o selo “Possível duplicidade”, com tooltip “Há crédito de R$ X em DD/MM na conta de investimento.” (FR-035, US4-3).
- Q: Que texto diferencia o que já é receita do Dashboard? → A: Só o tooltip da origem “Conta de investimento”: “Também entra nas receitas do Dashboard.” “Instituição” e “Manual” ficam sem tooltip, e o Dashboard não é citado em nenhum outro lugar (FR-022).
- Q: O estado vazio deve orientar a marcar a conta de investimento? → A: Não. O vazio descreve só o período (decisão de 04/12/2026 na geração das tasks; FR-029, US5-3).
- Análise de 04/12/2026 (`/speckit-analyze`), com fatos do código: a aba Proventos não tem filtro de período e mostra os últimos 12 meses; o formulário manual só aparece no drawer, cuja descrição visível é “Proventos do período.”; o retorno de Transações diz “Voltar à composição”, texto de Orçamentos. Decisões: o vazio cita o período uma vez e não oferece ação inexistente; a legenda do cabeçalho fica só com o período (a origem está em cada linha); o aviso do formulário não repete o ticker já escolhido; “Sem ações” sai do mobile; o retorno de Transações ganha “Voltar para Investimentos” (FR-021, FR-024 a FR-026, FR-029, FR-036).
- Segunda análise de 04/12/2026: o agrupamento “Por ativo” passa a vir do servidor (constituição XI); as escolhas de leitura, precedência e pareamento ficam registradas no ADR-0015 (constituição XV) (FR-023).
- Lacunas verificadas sem pergunta: o rótulo sem posição é “Posição não identificada” (FR-023); o `INTEREST` que chega depois substitui o item de conta na leitura seguinte (Edge Cases); o caixa ocioso fica fora de escopo (FR-015). As decisões de copy estão consolidadas em FR-036.

## User Scenarios & Testing

### User Story 1 — Ver os rendimentos creditados na conta como proventos (P1)

Como titular, quero ver nos proventos os rendimentos que caíram na conta da corretora, mesmo quando a instituição não os informa como provento, para saber quanto minha carteira rendeu.

**Por que P1** · Sem isso, o total de proventos fica abaixo do valor recebido, e a única saída hoje é digitar de novo o que já está no extrato.
**Teste independente** · Com uma conta de investimento contendo cinco créditos sintéticos na categoria `rendimentos`, um para cada ticker sintético, e posições com esses códigos, abrir Proventos no período que contém a data dos créditos e conferir itens, total, tipo e origem.

1. **Dado** os cinco créditos sintéticos, **quando** o titular consulta proventos de novembro de 2026, **então** os cinco créditos aparecem com origem “Conta de investimento”, total igual à soma deles, tipo “Aluguel de FII” e a posição correspondente a cada ticker.
2. **Dado** um crédito “Rendimento AAAA11”, **quando** existe posição AAAA11 na mesma conexão da conta, **então** o provento é atribuído a essa posição. Isso vale mesmo que outra conexão também tenha AAAA11.
3. **Dado** um crédito com ticker sem posição na carteira, **quando** os proventos são listados, **então** o item aparece como “Posição não identificada”, com o ticker visível, e entra no total do período.
4. **Dado** um crédito com “JCP” na descrição, **quando** os proventos são listados, **então** o tipo é JCP, qualquer que seja o final do ticker. Um ticker terminado em 3, 4, 5 ou 6 vira Dividendo. Sem ticker e sem “JCP”, o tipo é Outros.
5. **Dado** um crédito na conta de investimento, **quando** o titular consulta o resumo e o detalhe da posição, **então** os proventos dos últimos 12 meses, o total de proventos da posição e o resultado estimado já incluem o crédito.

---

### User Story 2 — Não contar o mesmo provento duas vezes (P1)

Como titular, quero que um provento informado pela instituição ou registrado por mim não seja somado de novo quando o mesmo dinheiro aparece como crédito na conta.

**Por que P1** · Dupla contagem infla o resultado estimado e contraria o princípio de não duplicação econômica.
**Teste independente** · Criar um `INTEREST` da instituição e um crédito bancário com a mesma posição, mesmo valor e datas 3 dias distantes. Conferir que só o item da instituição aparece e que o total conta o valor uma vez. Repetir com provento manual.

1. **Dado** um `INTEREST` de R$ 40,00 líquido para CCCC11 em 14/11 e um crédito bancário de R$ 40,00 “CCCC11” em 16/11, **quando** os proventos são listados, **então** só o item da instituição aparece e o total soma R$ 40,00.
2. **Dado** um provento manual de R$ 25,00 para BBBB11 em 20/11 e um crédito bancário de R$ 25,00 “BBBB11” em 16/11, **quando** os proventos são listados, **então** só o manual aparece.
3. **Dado** um `INTEREST` da instituição e **dois** créditos bancários compatíveis, **quando** os proventos são listados, **então** só o crédito de data mais próxima é suprimido. O outro continua como provento de conta.
4. **Dado** um crédito bancário com valor diferente do provento da instituição, ou com mais de 5 dias de distância, **quando** os proventos são listados, **então** os dois aparecem.
5. **Dado** um provento manual JCP de R$ 100,00 bruto para ITSA4 em 10/11 e um crédito bancário “JCP ITSA4” de R$ 85,00 em 12/11, **quando** os proventos são listados, **então** só o manual aparece. O mesmo vale para um `INTEREST` de JCP sem valor líquido.
6. **Dado** um `INTEREST` e um provento manual equivalentes entre si, **quando** os proventos são listados, **então** os dois continuam aparecendo, como hoje.
7. **Dado** um `INTEREST` de 30/11 e um crédito bancário compatível de 02/12, **quando** o titular consulta só dezembro, **então** o crédito de 02/12 não aparece, mesmo com o `INTEREST` fora do período.

---

### User Story 3 — Saber a origem e corrigir no lugar certo (P2)

Como titular, quero ver de onde veio cada provento e, quando ele vier da conta, abrir o lançamento bancário para corrigi-lo, em vez de editar uma cópia.

**Por que P2** · A origem decide onde a correção acontece. Sem ela, o titular tenta editar um item que não é editável ou registra um manual duplicado.
**Teste independente** · Na lista de proventos, um item de conta mostra a origem “Conta de investimento” e a ação “Abrir lançamento”, sem “Editar” e sem “Excluir”. A ação abre o lançamento em Transações, e “Voltar para Investimentos” retorna à aba Proventos.

1. **Dado** um provento de conta, **quando** o titular olha a linha, **então** vê a origem “Conta de investimento” e a ação “Abrir lançamento”. Editar e excluir não aparecem.
2. **Dado** o titular em “Abrir lançamento”, **quando** muda a categoria do crédito para outra que não seja `rendimentos` e volta, **então** o item sai dos proventos e dos totais.
3. **Dado** o titular corrigindo o valor do crédito em Transações, **quando** volta aos proventos, **então** o item e os totais usam o valor corrigido.
4. **Dado** um item de conta, **quando** o titular abre o detalhe da origem (tooltip ou disclosure), **então** lê “Também entra nas receitas do Dashboard.” Itens “Instituição” e “Manual” não têm tooltip de origem.
5. **Dado** itens de instituição e manuais, **quando** listados, **então** mantêm as origens “Instituição” e “Manual” e as ações atuais: só itens manuais editam e excluem.

---

### User Story 4 — Decidir se registra um provento manual (P2)

Como titular, ao registrar um provento manual, quero saber se o mesmo pagamento já veio pela conta de investimento, para não registrar duas vezes.

**Por que P2** · O formulário manual é o ponto em que nasce a duplicidade; o aviso genérico atual não muda a decisão.
**Teste independente** · Abrir “Registrar provento”, escolher uma posição que tem crédito de conta reconhecido a até 5 dias da data informada, e conferir o aviso com valor, data e acesso ao lançamento. Escolher outra posição sem esse crédito e conferir que o aviso some.

1. **Dado** um crédito de conta de R$ 43,10 para EEEE11 em 16/11, **quando** o titular escolhe EEEE11 e a data 18/11, **então** o formulário mostra: “Já há crédito de R$ 43,10 em 16/11 na conta de investimento para esta posição. Se for o mesmo provento, não é preciso registrá-lo.” O link “Abrir lançamento” leva ao lançamento.
2. **Dado** o mesmo cenário, **quando** o titular registra assim mesmo um manual de R$ 43,10, **então** o manual prevalece e o crédito de conta deixa de aparecer, conforme a regra de deduplicação.
3. **Dado** um manual de R$ 45,00 para EEEE11 em 18/11 e um crédito de conta de R$ 43,10 em 16/11, **quando** os proventos são listados, **então** os dois aparecem e somam R$ 88,10. O manual mostra “Possível duplicidade”, com o tooltip “Há crédito de R$ 43,10 em 16/11 na conta de investimento.”
4. **Dado** uma posição sem crédito de conta compatível com a data, **quando** o titular preenche o formulário, **então** o formulário não exibe aviso nem texto auxiliar sobre a origem.

---

### User Story 5 — Ler o resumo sem avisos que não ajudam (P3)

Como titular, quero que resumo, seção e estado vazio digam só o que muda o que eu faço.

**Por que P3** · Os avisos gerais (“não entram nas receitas do Dashboard”, “Use quando a instituição não informar…”) ficaram incorretos ou não mudam decisão.
**Teste independente** · Renderizar resumo, seção de proventos, estado vazio e formulário. Fazer assert de presença dos textos novos e de ausência dos removidos.

1. **Dado** proventos de mais de uma origem, **quando** o titular vê o resumo, **então** o card “Proventos recebidos (12 meses)” mostra o valor e o rótulo de origem “Mais de uma origem”, sem frase sobre o Dashboard. Com origem única, mostra o nome dela: “Instituição”, “Manual” ou “Conta de investimento”.
2. **Dado** nenhum provento disponível, **quando** o titular vê o card, **então** o valor é “—”, sem “Não informado” e sem rótulo de origem.
3. **Dado** um período sem proventos, **quando** a seção abre, **então** mostra só “Nenhum provento entre {início} e {fim}.”, ao lado do botão “Registrar provento”, sem valor “R$ 0,00” e sem legenda de período no cabeçalho. O texto não menciona conta, categoria, Dashboard nem limites do módulo.

### Edge Cases

- **Mais de um ticker na descrição** · Se a descrição tiver tickers distintos, o crédito fica como “Posição não identificada” e não exibe código. O valor de um crédito não é dividido.
- **Ticker em várias conexões** · Com uma posição na mesma conexão da conta, ela é escolhida. Sem posição na mesma conexão e com exatamente uma em outra, essa é escolhida. Com duas ou mais fora da conexão, o crédito fica como “Posição não identificada”, com o ticker preservado.
- **Posição encerrada** · Posições encerradas também recebem créditos, porque o provento pode cair depois da venda. Com uma ativa e uma encerrada no mesmo nível de preferência, a ativa é escolhida.
- **Sem ticker reconhecível** · O crédito fica como “Posição não identificada”, sem código, com tipo Outros (ou JCP, se explícito), e não participa da deduplicação.
- **Conta deixa de ser de investimento** · Os créditos dela saem dos proventos e dos totais na próxima consulta. Nada é gravado, então nada precisa ser desfeito.
- **Pendente que efetiva** · `PENDING` não aparece; ao virar `POSTED`/`RECONCILED`, aparece na próxima consulta.
- **Estorno, chargeback ou transferência interna** · Créditos `REFUND`/`CHARGEBACK` ou conciliados como transferência interna (`MATCHED`) nunca entram.
- **Moeda estrangeira** · Conta ou transação que não esteja em BRL não entra, conforme a política de multi-moeda.
- **Transação removida na origem** · Transação marcada como removida não entra, assim como nos demais totais.
- **Instituição indisponível** · Os proventos de conta continuam visíveis a partir das transações já armazenadas. Falha do provedor não zera nem esconde esses itens.
- **Empate na deduplicação** · Dois créditos bancários à mesma distância de um item da instituição: suprime o de data mais antiga; persistindo o empate, o de menor identificador. Resultado estável entre consultas.
- **Instituição envia o `INTEREST` depois** · Se um crédito já aparecia como “Conta de investimento” e uma sincronização posterior traz o `INTEREST` compatível, a próxima consulta mostra só o item “Instituição”. O total não muda quando os valores casam. Nada é gravado nem migrado na troca, e a sincronização não sabe que o crédito existe.
- **Crédito na borda do período** · A deduplicação considera itens da instituição e manuais até 5 dias fora do período consultado. O total do período só soma itens com data dentro dele.

## Requirements

### Functional Requirements

**Elegibilidade**

- **FR-001** · O sistema DEVE reconhecer como provento de conta toda transação do titular que satisfaça, ao mesmo tempo: conta marcada como conta de investimento; moeda BRL; sentido crédito; status `POSTED` ou `RECONCILED`; categoria efetiva `rendimentos`, e só ela; tipo diferente de `REFUND` e `CHARGEBACK`; sem conciliação `MATCHED` como transferência interna; não removida.
- **FR-002** · Valor, data e categoria DEVEM ser os efetivos da transação: correções do titular prevalecem sobre a origem, como nos demais totais.
- **FR-003** · O reconhecimento DEVE ser uma leitura derivada a cada consulta. Não DEVE criar tabela, coluna, migration, backfill, registro em `investment_income` nem `INTEREST` sintético.

**Atribuição à posição**

- **FR-004** · O sistema DEVE extrair da descrição um código de negociação B3: quatro letras seguidas de um ou dois dígitos, como token isolado e sem diferenciar maiúsculas de minúsculas.
- **FR-005** · Com um único código extraído, o sistema DEVE atribuir o provento a uma posição do titular com o mesmo código, inclusive encerrada. A ordem é: posição da mesma conexão da conta; senão, a única posição com o código em outra conexão; senão, “Posição não identificada”, preservando o código. No mesmo nível, a posição ativa prevalece sobre a encerrada.
- **FR-006** · Com nenhum código ou mais de um código distinto, o item DEVE ficar sem posição e sem código.

**Tipo**

- **FR-007** · O tipo DEVE seguir esta ordem: descrição com “JCP” explícito → `JCP`; código terminado em `11` → `RENT`; terminado em `3`, `4`, `5` ou `6` → `DIVIDEND`; caso contrário → `OTHER`.

**Deduplicação**

- **FR-008** · Um provento da instituição (`INTEREST`) ou manual DEVE suprimir um provento de conta quando três condições valem juntas. A posição é a mesma. As datas distam no máximo 5 dias corridos. O valor do crédito difere em até R$ 0,01 de algum destes valores de referência: (a) o líquido da instituição (`netAmount`), quando existir; (b) o bruto (`amount` da instituição ou valor do manual); (c) somente quando o par é JCP, 85% do bruto, arredondado ao centavo (JCP com IR de 15% retido na fonte). O par é JCP quando o manual tem tipo `JCP`, quando a descrição do `INTEREST` da instituição traz JCP ou quando o próprio crédito de conta é JCP (FR-007), porque a instituição não informa subtipo.
- **FR-009** · A supressão DEVE ser um-para-um: cada item da instituição ou manual suprime no máximo um crédito de conta, e cada crédito é suprimido no máximo uma vez. O pareamento escolhe a menor distância de datas; o desempate segue a data mais antiga e depois o menor identificador da transação.
- **FR-010** · Proventos de conta sem posição atribuída NÃO DEVEM ser suprimidos.
- **FR-011** · A coexistência atual entre itens da instituição e manuais NÃO DEVE mudar.
- **FR-012** · A deduplicação DEVE considerar itens da instituição e manuais até 5 dias além de cada borda do período consultado.

**Totais**

- **FR-013** · Os proventos de conta não suprimidos DEVEM entrar em: lista e total de proventos do período, série mensal, agrupamento por ativo, proventos dos últimos 12 meses no resumo, total de proventos da posição e resultado estimado da posição. No resultado estimado, a regra atual de custo conhecido continua valendo.
- **FR-014** · O cálculo das receitas do Dashboard NÃO DEVE mudar. Os créditos continuam como receita lá, e proventos da instituição e manuais continuam fora.
- **FR-015** · O cálculo de caixa ocioso do relatório de aportes NÃO DEVE incluir proventos de conta nesta feature.

**Contrato**

- **FR-016** · A origem `BANK` DEVE ser adicionada aos valores de origem do provento (`InvestmentIncome.source`), do item (`InvestmentIncomeItem.source`) e do resumo (`InvestmentOverview.incomeSource`). A origem de topo DEVE ser `BANK` quando só há itens de conta e `MIXED` quando há mais de uma origem; as demais regras atuais ficam como estão.
- **FR-017** · O item de provento DEVE expor `transactionId`, preenchido só para origem `BANK`. Itens `BANK` DEVEM ter `editable = false`.
- **FR-018** · Comandos de editar e excluir proventos manuais DEVEM continuar aceitando só itens manuais. Uma tentativa com identificador de transação DEVE responder como recurso inexistente.
- **FR-019** · O contrato OpenAPI e os tipos gerados do cliente DEVEM ser atualizados juntos; o gate de verificação de contrato DEVE passar.

**Interface — origem e correção**

- **FR-020** · Cada item DEVE exibir a origem: “Instituição”, “Manual” ou “Conta de investimento”, nas versões desktop e mobile.
- **FR-021** · Itens “Conta de investimento” DEVEM oferecer só a ação “Abrir lançamento”, que abre o lançamento em Transações. Em Transações, o retorno DEVE exibir “Voltar para Investimentos” e levar à aba Proventos. O nome acessível DEVE identificar ativo e data, por exemplo “Abrir lançamento de AAAA11 de 16/11/2026”.
- **FR-022** · A origem “Conta de investimento” DEVE ter o tooltip “Também entra nas receitas do Dashboard.” As origens “Instituição” e “Manual” NÃO DEVEM ter tooltip. Nenhum card, seção ou formulário DEVE mencionar o Dashboard.
- **FR-023** · Itens sem posição atribuída DEVEM exibir “Posição não identificada” e, quando houver, o código. No agrupamento por ativo, esses itens se agrupam por código, e os sem código ficam em um grupo próprio. Valor, contagem, participação e ordem de cada grupo DEVEM vir calculados do servidor; a interface só os exibe.
- **FR-024** · Com itens, a legenda do cabeçalho DEVE mostrar só o período (“{início} a {fim}”). A origem fica na coluna e na linha de cada item, não na legenda, e “origem não informada” DEVE ser removida. Sem itens, o valor e a legenda do cabeçalho DEVEM ficar ocultos; o período aparece uma vez, no vazio (FR-029).

**Interface — registro manual**

- **FR-025** · No formulário de provento manual, ao escolher posição e data, o sistema DEVE mostrar um aviso quando houver provento de conta reconhecido para a mesma posição a até 5 dias da data. O aviso traz valor, data e o link “Abrir lançamento”, em até duas frases, sem repetir o ticker já escolhido no campo “Posição”. Sem esse caso, o formulário NÃO DEVE mostrar aviso nem texto auxiliar de origem.
- **FR-035** · A lista DEVE marcar o item manual com o selo “Possível duplicidade” quando ele e um provento de conta exibido valem as duas condições: mesma posição e datas a até 5 dias, sem casar por valor (FR-008). O selo tem o tooltip “Há crédito de R$ {valor} em {DD/MM} na conta de investimento.” Os dois itens continuam no total. O crédito de conta não recebe selo e mantém só “Abrir lançamento”. O nome acessível do selo DEVE incluir o tooltip. A decisão de marcar é do backend; o cliente não compara valores.
- **FR-026** · A descrição visível do drawer do formulário (“Proventos do período.”) DEVE ser removida: repete o título e não descreve um registro. A descrição do modo não embutido (“Use quando a instituição não informar dividendos, JCP, aluguel de FII ou cupons.”) também DEVE ser removida, para não voltar se o modo for usado.

**Interface — resumo, seção e vazio**

- **FR-027** · O card “Proventos recebidos (12 meses)” DEVE mostrar como rótulo só a origem (“Instituição”, “Manual”, “Conta de investimento” ou “Mais de uma origem”). Sem proventos disponíveis, o valor DEVE ser “—” e o rótulo fica oculto. As frases “Não são receita do Dashboard.”, “Inclui …” e o valor “Não informado” DEVEM ser removidos.
- **FR-028** · O parágrafo geral “Proventos não entram nas receitas do Dashboard; compõem o resultado estimado quando há custo conhecido.” DEVE ser removido da seção.
- **FR-029** · O estado vazio DEVE descrever só o período, em uma frase: “Nenhum provento entre {início} e {fim}.” O período é o da aba (hoje, os últimos 12 meses; a aba não tem filtro de período). O próximo passo é o botão “Registrar provento”, já visível no cabeçalho, e o texto não o repete nem aponta para controle inexistente. Não há variante por configuração de conta.

**Regras de copy (todas as telas tocadas)**

- **FR-030** · Os textos visíveis tocados DEVEM cumprir as regras de copy desta feature: um fato por viewport; sem texto defensivo; sem jargão interno (“autoritativo”, “domínio”, “frescor”, “evidência”, “consentimento”, “snapshot”, “perímetro”, “índice”, “atribuição”, “quitação”, “recorte”, “fallback”, “backfill”, “taxonomia”); hint só quando muda decisão; vazio com causa e próximo passo; alerta com o que aconteceu e o que fazer em até duas frases; origem com rótulo visível e detalhe em tooltip ou disclosure; uma data principal por item; pluralização real (“1 lançamento / 2 lançamentos”); “—” ou ocultação para dado não aplicável.
- **FR-036** · As decisões de texto abaixo são fechadas. A implementação NÃO DEVE acrescentar outros textos visíveis às telas tocadas.

  | Local | Texto atual | Decisão | Texto final |
  | --- | --- | --- | --- |
  | Resumo · card “Proventos recebidos (12 meses)” | hint “Inclui {origem}. Não são receita do Dashboard.” | Reescrever | Só a origem: “Instituição”, “Manual”, “Conta de investimento” ou “Mais de uma origem” |
  | Resumo · mesmo card | valor “Não informado” | Reescrever | “—”, sem rótulo de origem |
  | Resumo · mesmo card | “origem não informada” | Remover | — |
  | Proventos · cabeçalho (legenda) | “{início} a {fim} · instituição / manual / instituição e manual / origem não informada” | Reescrever | Só “{início} a {fim}”; sem itens, oculta |
  | Proventos · cabeçalho (valor) sem itens | “R$ 0,00” | Remover | — (oculto; o vazio informa) |
  | Proventos · parágrafo | “Proventos não entram nas receitas do Dashboard; compõem o resultado estimado quando há custo conhecido.” | Remover | — |
  | Proventos · vazio | “Nenhum provento no período.” | Reescrever | “Nenhum provento entre {início} e {fim}.” (US5-3) |
  | Proventos · coluna/linha Origem | “Instituição”, “Manual” | Manter e ampliar | + “Conta de investimento” com tooltip “Também entra nas receitas do Dashboard.” |
  | Proventos · ações de item de conta | “—” | Reescrever | “Abrir lançamento” (aria: “Abrir lançamento de {ticker} de {data}”) |
  | Proventos · item sem posição | — | Novo | “Posição não identificada” + código quando houver |
  | Proventos · ações no mobile de item da instituição | “Sem ações” | Remover | — (área de ações oculta) |
  | Proventos · item manual em conflito | — | Novo | Selo “Possível duplicidade”, tooltip “Há crédito de R$ {valor} em {DD/MM} na conta de investimento.” |
  | Formulário manual · descrição do drawer | “Proventos do período.” | Remover | — |
  | Formulário manual · descrição do modo não embutido | “Use quando a instituição não informar dividendos, JCP, aluguel de FII ou cupons.” | Remover | — |
  | Formulário manual · aviso contextual | — | Novo | “Já há crédito de R$ {valor} em {DD/MM} na conta de investimento para esta posição. Se for o mesmo provento, não é preciso registrá-lo.” + link “Abrir lançamento” |
  | Transações · retorno vindo de Investimentos | “Voltar à composição” (texto de Orçamentos) | Reescrever | “Voltar para Investimentos”; com origem em Orçamentos, “Voltar à composição” continua |
  | Mantidos sem mudança | “Proventos recebidos”, “Registrar provento”, “Registrar/Editar provento manual”, “Proventos considerados”, “Posição sem nome”, “Editar”/“Excluir” (só manual), legendas das tabelas, contagem “1 lançamento / 2 lançamentos” | Manter | — |

- **FR-031** · Rótulos acessíveis, textos sr-only, status de carregamento e foco DEVEM continuar descritivos. A tabela e a lista mobile DEVEM anunciar a origem de cada item.

**Segurança, privacidade e operação**

- **FR-032** · Toda leitura de transações, contas e posições DEVE ser escopada pelo titular autenticado. Créditos, posições e `transactionId` de outro titular NUNCA aparecem nem influenciam atribuição ou deduplicação.
- **FR-033** · Logs, métricas e erros NÃO DEVEM conter descrição, valor, ticker extraído nem payload. Contadores e identificadores internos são permitidos.
- **FR-034** · Sync, fila, retry, scheduler, importação, idempotência e chamadas ao provedor NÃO DEVEM ser alterados. A feature NÃO DEVE fazer nova chamada ao provedor.

### Key Entities

- **Provento de conta** · Leitura derivada de uma transação elegível. Contém data, valor efetivo, tipo, código extraído, posição atribuída (opcional), origem `BANK` e referência à transação. Não é persistido.
- **Provento da instituição** · `INTEREST` importado da instituição, com valor bruto e líquido. Prevalece sobre o provento de conta.
- **Provento manual** · Registro do titular em uma posição importada. Prevalece sobre o provento de conta e é o único editável.
- **Conta de investimento** · Conta bancária marcada pelo titular; define de quais transações nascem proventos de conta.
- **Posição** · Investimento importado, com código e conexão; recebe a atribuição.

## Fora de escopo

- Persistir proventos de conta, migration, backfill, `INTEREST` sintético ou nova tabela.
- Qualquer mudança em sync, fila, retry, scheduler, importação, idempotência ou nova chamada ao provedor.
- Mudança no cálculo de receitas do Dashboard.
- Converter manualmente uma transação em provento, ou escolher a posição de um crédito à mão.
- Outras categorias além de `rendimentos`, como juros de conta remunerada ou cupons em outra categoria.
- Orçamento, recorrência e novos conectores.
- Caixa ocioso do relatório de aportes com rendimentos de conta (**follow-up registrado**: incluir proventos de conta no caixa ocioso, com a mesma deduplicação).
- Rótulo de origem no detalhe da posição: o total muda, mas a origem por item fica na seção Proventos.
- Divisão de um crédito com vários tickers entre posições.

## Success Criteria

### Measurable Outcomes

- **SC-001** · Na instalação real, consultar proventos do mês dos créditos observados retorna cada um com origem `BANK`, `transactionId` preenchido, não editável e com o código do ativo; o total confere com o extrato. O registro da verificação não guarda tickers, valores, descrições nem datas dos créditos.
- **SC-002** · Em todos os cenários de deduplicação (instituição, manual, um-para-um, borda do período e desempate), cada pagamento é contado exatamente uma vez no total do período, nos 12 meses e no total da posição.
- **SC-003** · Nenhum dos sete casos inelegíveis aparece nos proventos: conta não marcada, categoria diferente, pendente, estorno, chargeback, transferência interna e moeda estrangeira.
- **SC-004** · Com dois titulares e dados independentes, nenhum item, total ou `transactionId` de um aparece para o outro.
- **SC-005** · A partir de um provento de conta, o titular chega ao lançamento bancário em um clique e, por “Voltar para Investimentos”, retorna à aba Proventos.
- **SC-006** · Todo texto marcado “Remover” ou “Reescrever” em FR-036 tem assert de ausência da versão antiga, e todo texto “Novo” ou “Reescrever” tem assert de presença. O tooltip de Dashboard só aparece em itens “Conta de investimento”. Nenhum texto visível tocado contém termo da lista de jargão, “inventad”, “não inventa” ou “não é tratada como zero”.
- **SC-007** · A seção de proventos abre sem piora perceptível em relação a hoje para um titular com 24 meses de histórico e até 1.000 créditos na conta de investimento.
- **SC-008** · Os gates de backend, frontend (incluindo contrato) e E2E passam, com axe e teclado nos componentes alterados e screenshots nos breakpoints afetados.

## Assumptions

- “Valor compatível” é diferença de até R$ 0,01, para absorver arredondamento. Uma tolerância maior aumentaria falsos positivos.
- Ticker terminado em `11` é tratado como FII (`RENT`), mesmo que existam units e ETFs com esse final; o tipo serve para exibição e não altera totais.
- O deep link de Transações (`transactionId`) já existe. O retorno hoje só aceita origem em Orçamentos, com o rótulo “Voltar à composição”; será estendido para Investimentos, com rótulo próprio.
- O aviso do formulário usa os proventos de conta já reconhecidos pelo backend. O cliente não recalcula a deduplicação nem os totais.
- Os testes automatizados usam tickers, valores e datas sintéticos. Os valores reais são conferidos só na instalação real, sem registro (G6, G10).
- Datas são avaliadas em `America/Sao_Paulo`.
