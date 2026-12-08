# Pesquisa — Simplificações e remoções de baixo risco

**F21 · 023-simplificacoes · 08/12/2026** · [Especificação](spec.md) · [Plano](plan.md)

Resolver as decisões em aberto antes do desenho. Cada item registra a escolha, o motivo e o que foi descartado. Nenhuma decisão abaixo muda regra financeira.

## R1 — Qual total a fatura de cartão importado exibe

**Decisão.** Em cartão com fatura informada pelo banco, o valor exibido da fatura é o valor do banco. A soma das compras conhecidas deixa de ser o valor da fatura e passa a ser a base do aviso de divergência.

**Racional.** O total do banco é o número que o titular confere no aplicativo do banco. Hoje `Invoice.totalEnc` é recalculado a partir dos itens locais e o ajuste para o oficial exige o diálogo auditado `ProviderReconciliationDialog`, que grava uma correção. Manter o recálculo como valor exibido e o banco como ajuste é o que cria a tarefa manual que esta entrega remove. O valor do banco já é importado por `ProviderBillService` e comparado em `InvoiceProviderComparison`; a mudança é de precedência, não de fonte de dado.

**Alternativas descartadas.** Somar um segundo campo de total oficial ao lado do local, que manteria dois números concorrentes na tela. Recalcular o total do banco a partir dos itens importados, que perderia o valor que o banco efetivamente cobrou quando houver encargo não detalhado.

## R2 — Como o cartão importado é reconhecido para restringir item e pagamento manual

**Decisão.** A restrição usa a origem da fatura e a existência de informação do banco para o ciclo. Cartão cuja fatura vem do provedor não oferece inclusão, edição ou exclusão de item manual nem registro de pagamento manual. Cartão sem informação do banco mantém tudo.

**Racional.** `InvoiceSource` já distingue `IMPORTED` de `MANUAL`, e `ProviderBill` já representa a fatura do banco. A origem da fatura é o critério que corresponde ao que o titular vê, e não a origem da conta, que pode mudar de modo ao longo da vida do cartão. Correção de categoria, nota e vínculo de estorno continuam disponíveis porque são correções locais que não alteram o total cobrado.

**Alternativas descartadas.** Bloquear por origem da conta, que impediria o uso manual de um cartão reconectado. Manter as ações e apenas avisar, que preserva exatamente a tarefa manual que a história remove.

## R3 — Onde vive a divergência de fatura e o que ela contém

**Decisão.** A divergência é derivada na leitura, exibida como aviso no detalhe da fatura, com total do banco, soma das compras conhecidas e diferença. Não é persistida em texto claro nem cria entidade nova. Ausência de informação do banco mantém o estado de indisponibilidade já existente.

**Racional.** É um valor calculado a partir de dois números que já existem, ambos cifrados. Persistir a diferença duplicaria a fonte da verdade e exigiria tratamento na rotação de chaves. O cálculo em memória, depois de decifrar, segue o mesmo padrão dos totais da F08.

**Alternativas descartadas.** Coluna de divergência cifrada, que adicionaria migração e rotação sem ganho. Cálculo no cliente, que violaria o princípio XI ao recalcular um valor financeiro.

## R4 — Como "Ver lançamentos" vira um único caminho

**Decisão.** Um construtor de link em `client/src/lib/transaction-links.ts` traduz um recorte `{ categoria, mês, tag, conta }` nos parâmetros de Transações, preservando `month` como unidade de navegação da F09. Orçamento e Início passam a usar esse link; os drawers `BudgetEntriesDrawer`, `DashboardDrillDownDrawer` e `DashboardCategoryDrawer` deixam de existir.

**Racional.** A F08 já devolve Entradas, Saídas e Saldo para o mesmo recorte da lista, e a F09 já torna o mês um parâmetro compartilhado. O drawer é, portanto, uma segunda implementação do mesmo recorte. Um construtor único garante que os três pontos de entrada produzam a mesma URL e o mesmo total, e permite testá-los com um único teste de tabela.

**Alternativas descartadas.** Manter o drawer como caminho alternativo, que conserva a divergência de total entre telas. Embutir a lista dentro do drawer, que duplicaria a paginação e a barra de totais da F08.

## R5 — Qual tratamento de saldo reservado passa a valer

**Decisão.** O seletor de tratamento e a série mensal da reserva deixam de existir. A conta com reserva mostra uma única linha informativa, agregando as reservas conhecidas. Reserva desconhecida é apresentada como indisponível, nunca como zero. A escolha deixa de ser oferecida, mas o efeito que ela já produz hoje na composição do patrimônio é preservado nesta entrega. A consolidação em uma regra única fica para a limpeza da fase seguinte, com aviso e migração próprios.

**Racional.** `WealthService.addReservedBalances` só soma a reserva como ativo patrimonial separado quando o tratamento resolvido da conta é `SEPARATE_ASSET`. Fixar o tratamento em incluído no saldo nesta entrega reduziria o patrimônio exibido exatamente para as contas hoje configuradas como ativo separado, violando a invariante de que nenhum total muda. As três opções de `ReservedBalanceTreatment` produzem diferença apenas nessa composição, e o titular não tem como decidir a correta sem conhecer a política do produto. Retirar a escolha agora e preservar o número até a consolidação entrega o ganho de interface sem o risco financeiro, e mantém a mudança de patrimônio como decisão explícita e anunciada. Nome de exibição da reserva e da conta continuam, porque o nome importado do provedor costuma ser pouco claro.

**Alternativas descartadas.** Fixar o tratamento em `INCLUDED_IN_BALANCE` já nesta entrega, que alteraria o patrimônio das contas em ativo separado. Manter o seletor e remover apenas o gráfico, que não resolve a decisão do titular. Escolher `SEPARATE_ASSET` como regra final, que reduziria o saldo disponível exibido e mudaria um número em uso.

## R6 — Como recolher os detalhes técnicos da transação

**Decisão.** Um disclosure reutilizável em `client/src/components/ui/` com o conteúdo atual de proveniência, prioridade, versão da regra, identificador externo e histórico de correções. Recolhido por padrão. Estado vazio explícito quando não houver nenhum item.

**Racional.** O conteúdo é valioso para auditoria e para o suporte, e o princípio X exige explicabilidade. Ocultar é reduzir a primeira camada; remover perderia a rastreabilidade. Um componente reutilizável serve também ao detalhe da posição de investimento, onde a F17 já moveu os resultados do provedor e o estimado.

**Alternativas descartadas.** Remover o conteúdo, que reduziria auditabilidade. Mover para uma página separada, que cria um passo novo.

## R7 — Limiar da prévia de lote e ciclo de desfazer

**Decisão.** Até 50 lançamentos, aplicar direto com aviso e ação "Desfazer" pelo prazo já existente. Acima de 50, manter a prévia com contagem e itens. Falha parcial informa o que foi aplicado e mantém o desfazer.

**Racional.** `BatchPreviewDialog` existe hoje para todo tamanho, e o desfazer por 24 horas já está implementado em `CategoryBatchService`, com prévia, aplicação e reversão reaproveitadas também por `SET_EXCLUDED` e pelas tags. O custo de revisar item por item só se paga quando o conjunto é grande o suficiente para o titular não reconhecer o efeito. Cinquenta é o limite em que a prévia ainda cabe em uma tela rolável curta.

**Alternativas descartadas.** Remover a prévia por completo, que deixaria sem proteção o caso em que o filtro não corresponde ao que o titular imaginava. Manter a prévia para todo tamanho, que preserva o passo que a história remove.

## R8 — Quando oferecer a criação de regra

**Decisão.** A oferta aparece na edição rápida de categoria de um lançamento com descrição utilizável, propondo o trecho da descrição e a categoria escolhida. Não aparece em transferência, pagamento de fatura, categoria limpa ou regra equivalente já existente. Aceitar cria a regra sem aplicação retroativa; a página de regras permanece em Configurações.

**Racional.** `CategorizationRuleService` e `LocalCategorizationService` já aplicam regras na importação, e o detalhe da transação já cria regra a partir do lançamento. A oferta apenas antecipa o momento da decisão para a ação que o titular já está fazendo. Não aplicar retroativamente evita alterar lançamentos já revisados por um efeito colateral de uma edição.

**Alternativas descartadas.** Criar a regra automaticamente ao corrigir a categoria, que agiria sem confirmação. Manter a regra só na página, que é a distância que a história remove.

## R9 — Destino da aba Aportes e do que ela continha

**Decisão.** A aba deixa de existir. "Aplicado no mês" passa a ser exibido em Rendimento, com o mesmo valor líquido de aplicações e resgates. Link com a aba antiga abre Rendimento. Saldo ocioso, débitos de liquidação e tabela mensal deixam de ser exibidos; nenhum valor de posição, provento ou patrimônio muda.

**Racional.** A F17 já calcula `netApplied` na resposta de rendimento, com o mesmo significado que a aba de aportes exibia. Manter a aba é manter um segundo lugar para o mesmo número. Os três detalhes removidos descrevem conciliação de caixa, que é diagnóstico de importação e não informação de rotina.

**Alternativas descartadas.** Mover a aba para dentro de Posições, que mantém quatro superfícies. Manter a tabela mensal dentro de Rendimento, que contraria a regra de não acrescentar conteúdo na primeira dobra.

## R10 — Patrimônio sem captura manual

**Decisão.** A série mensal é apresentada a partir dos registros que o produto já grava. A ação de capturar posição e o drawer de detalhe de um registro deixam de existir. Cadastro, edição e exclusão de itens manuais continuam. Mês sem registro é ausência de dado, com a data do último registro conhecido.

**Racional.** O snapshot mensal já é produzido pelo serviço de patrimônio e alimenta o histórico. A captura manual só existia como remendo para o primeiro mês e para preencher lacuna, e reintroduz o conceito de registro que a história quer esconder. Os registros existentes continuam gravados e exportáveis, conforme o princípio VI.

**Alternativas descartadas.** Manter a captura apenas no primeiro mês, que cria um estado especial invisível. Remover também o histórico, que apagaria a evolução mensal que o titular usa.

## R11 — Como aposentar operações sem remover contrato

**Decisão.** As quatro operações que perdem o último consumidor — composição de lançamentos do Orçamento, aportes de investimento, tratamento de saldo reservado e conciliação com a fatura do banco — passam a `deprecated: true` no contrato, com nota de substituição. Continuam respondendo sem mudança de comportamento. Tipos regenerados em `client/src/lib/api/schema.d.ts`.

**Racional.** A remoção física de operações e colunas pertence à limpeza técnica da fase seguinte, que já tem a lista. Manter a operação funcionando enquanto o cliente não a chama preserva instalações que atualizam cliente e servidor fora de sincronia, e mantém `npm run openapi:check` como gate verificável. O princípio VII exige contrato e tipos alinhados, não remoção imediata.

**Alternativas descartadas.** Remover as rotas nesta entrega, que produziria 404 em versões anteriores do cliente. Deixar as operações sem marcação, que perpetua consumidores mortos sem registro de intenção.

## R12 — Migração e dados preservados

**Decisão.** Nenhuma migração Flyway nesta entrega. Nenhuma coluna ou tabela é removida. Registros históricos de reserva, snapshots de patrimônio e vínculos de itens manuais em faturas importadas continuam consultáveis, exportáveis, sujeitos à exclusão de conta e cobertos pela rotação de chaves.

**Racional.** Todas as mudanças desta entrega são de apresentação ou de precedência de leitura. O princípio VI exige que dados removidos na origem sejam marcados e não apagados quando o histórico importa, e a última migração disponível é a V039 da F20, sem relação com esta entrega. A remoção física é uma decisão posterior, com migração própria e exportação verificada.

**Alternativas descartadas.** Dropar as tabelas de reserva e snapshot agora, que destruiria série histórica sem janela de exportação. Aproveitar a entrega para uma limpeza de esquema, que misturaria risco destrutivo com risco de apresentação.

## R13 — Ordem de publicação e reversibilidade

**Decisão.** Um commit por área, na ordem: detalhes técnicos, drawers redundantes, aba Aportes, saldos reservados, regras e lote, faturas importadas e, por fim, patrimônio. Faturas importadas fecham porque concentram a única mudança de precedência financeira.

**Racional.** O plano técnico define exatamente essa ordem de risco crescente e exige que cada linha seja um commit separado para reverter só o que der problema. Nenhuma área depende tecnicamente de outra: as remoções tocam arquivos distintos e não compartilham migração. O patrimônio entra após as faturas por ser remoção puramente visual e a mais fácil de adiar.

**Alternativas descartadas.** Uma única entrega agregada, que impede reverter uma área sem reverter as demais. Começar pelas faturas, que colocaria a mudança de maior impacto antes de qualquer ganho de confiança.

## R14 — Como medir a simplificação

**Decisão.** Registrar antes e depois, em `evidence/`, três números por área: passos até concluir a tarefa, superfícies próprias removidas e conceitos técnicos visíveis na primeira camada. Meta ao fim da entrega: no máximo 2 passos para as tarefas diárias e nenhum termo técnico na primeira dobra de Início, Transações e Contas.

**Racional.** É a medição já adotada pelo plano técnico para o fim da fase 2 e a mesma que a F20 usou em `evidence/baseline.md`. Contar passos e superfícies é verificável sem instrumentação nova e compara versões.

**Alternativas descartadas.** Métricas de tempo de tela, que exigiriam instrumentação que o produto não tem. Contagem de linhas removidas, que não mede esforço do titular.
