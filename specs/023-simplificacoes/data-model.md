# Modelo de dados — Simplificações e remoções de baixo risco

**F21 · 023-simplificacoes · 08/12/2026** · [Especificação](spec.md) · [Plano](plan.md) · [Pesquisa](research.md)

Esta entrega não cria tabela, coluna, índice nem migração Flyway. O modelo abaixo descreve as entidades do produto que mudam de origem, de precedência ou de visibilidade, o que permanece gravado e as invariantes que precisam continuar valendo. A remoção física de qualquer estrutura fica para a limpeza da fase seguinte, com migração própria.

## Mudança de esquema

Nenhuma. A última migração aplicada é `V039__goals_single_source.sql`.

| Estrutura | Situação nesta entrega |
| --- | --- |
| `invoice`, `invoice_item`, `invoice_payment`, `provider_bill` | Mantidas. A precedência de leitura muda; os dados não. |
| `account.reserved_balance_*`, série histórica de reserva | Mantidas. Deixam de ser editáveis pela interface. |
| Snapshot mensal de patrimônio | Mantido. Deixa de ter captura manual e detalhe por registro. |
| `investment_transaction`, proventos, posições | Mantidos. A aba Aportes deixa de existir; o valor aplicado passa a ser lido em Rendimento. |
| `categorization_rule` | Mantida. Ganha um novo ponto de entrada na interface, sem novo campo. |
| `batch`/histórico de reversão de lote | Mantidos. A janela de desfazer continua a mesma. |

Consequência: não há backfill, não há reexecução de chave, não há nova cobertura de rotação e não há alteração em `MigrationIT` além de confirmar que a suíte continua verde.

## Entidades do produto

### Fatura exibida

Valor que o titular vê para o mês do cartão.

| Aspecto | Regra |
| --- | --- |
| Origem do valor | Fatura vinda do provedor usa o total do banco. Fatura de cartão manual usa a soma dos itens locais, como hoje. |
| Ações permitidas | Cartão com fatura do provedor: correção de categoria, nota e vínculo de estorno. Cartão manual: essas ações mais incluir, editar e excluir item e registrar pagamento. |
| Estados | Aberta, fechada e paga, como hoje. Indisponibilidade é explícita quando a informação do banco ainda não chegou. |
| Valor ausente | Nunca cai para total manual nem para zero. |

### Divergência de fatura

Informação derivada, exibida no detalhe da fatura do provedor.

| Aspecto | Regra |
| --- | --- |
| Composição | Total do banco, soma das compras conhecidas e diferença entre os dois. |
| Persistência | Nenhuma. Calculada na leitura, depois de decifrar, com `BigDecimal`. |
| Efeito | Apenas informativo. Não altera a fatura, o item, o pagamento, a projeção de gastos ou qualquer total de análise. |
| Ausência | Sem total do banco, a divergência não é exibida; aparece o estado de indisponibilidade já existente. |
| Igualdade | Diferença zero não gera aviso. |

### Item manual de fatura

Compra ou ajuste digitado pelo titular.

| Aspecto | Regra |
| --- | --- |
| Onde é permitido | Somente em cartão cuja fatura não vem do provedor. |
| Dados existentes | Itens manuais já gravados em fatura importada permanecem consultáveis no detalhe e compõem a divergência. |
| Efeito no total | Nenhum em fatura importada. No cartão manual, segue somando como hoje. |

### Detalhe técnico do lançamento

Conjunto recolhido no detalhe da transação.

| Campo | Origem |
| --- | --- |
| Proveniência da categoria | Classificação já existente na transação. |
| Prioridade e versão da regra | Regra aplicada, já retornada pelo endpoint atual. |
| Identificador externo | Máscara já existente. |
| Histórico de correções | Correções já registradas em `TransactionCorrection`. |

Regra de apresentação: categoria, conta, data, valor e notas na primeira camada; o restante recolhido por padrão e nenhum conteúdo removido. Estado vazio é explícito.

### Aplicação em lote

| Aspecto | Regra |
| --- | --- |
| Prévia | Somente acima de 50 lançamentos. Até 50, aplicação direta com aviso. |
| Desfazer | Mesma janela já vigente, a mesma de `CategoryBatchService`, válida também para conjuntos de até 50. |
| Falha parcial | Informa o que foi aplicado e mantém o desfazer do que foi aplicado. |
| Modos | `SIMILAR`, `SELECTION`, `ALL_FILTER`, `RULE`, `SET_EXCLUDED`, `ADD_TAG` e `REMOVE_TAG` sem mudança de semântica. |

### Regra sugerida

| Aspecto | Regra |
| --- | --- |
| Entrada | Descrição utilizável do lançamento e categoria escolhida. |
| Confirmação | Obrigatória. Nunca criada por efeito colateral de uma edição. |
| Aplicação | Somente a lançamentos futuros, na importação. Não retroage. |
| Duplicidade | Não é oferecida quando já existe regra equivalente para o mesmo trecho e categoria. |
| Exclusões | Não é oferecida em transferência, pagamento de fatura, item sem categoria e descrição vazia. |

### Valor reservado da conta

| Aspecto | Regra |
| --- | --- |
| Apresentação | Uma linha informativa na conta. Conta sem reserva não mostra a linha. |
| Escolha de tratamento | Deixa de ser oferecida. O seletor e a série mensal não existem mais. |
| Efeito em contas e análises | Nenhum. O saldo de conta, Início, Orçamento e total de análise continuam iguais. |
| Efeito no patrimônio | Preservado como hoje. `WealthService.addReservedBalances` continua somando a reserva como ativo separado quando o tratamento resolvido é `SEPARATE_ASSET`. A consolidação em uma regra única é da limpeza técnica, com aviso e migração. |
| Agregação | Soma as reservas conhecidas da conta, em memória, depois de decifrar. |
| Valor desconhecido | Apresentado como indisponível. Nunca como zero. |
| Aritmética | Reserva igual, maior ou menor que o saldo não altera o saldo exibido. |
| Nomes | Nome de exibição da conta e da reserva preservados. |
| Dados históricos | Série de reserva mantida e exportável; apenas deixa de ser exibida. |

### Valor aplicado no mês

| Aspecto | Regra |
| --- | --- |
| Significado | Aplicações menos resgates de ativos no mês, com o mesmo valor líquido já calculado para Rendimento. |
| Local | Dentro da aba Rendimento. |
| Efeito | Nenhum sobre posição, provento, patrimônio ou total de análise. |
| Referência antiga | Aba de aportes deixa de existir; link antigo abre Rendimento. |

### Registro patrimonial

| Aspecto | Regra |
| --- | --- |
| Produção | Automática, pelo serviço de patrimônio já existente. Sem captura manual. |
| Apresentação | Série mensal. Detalhe por registro deixa de ser oferecido. |
| Mês sem registro | Ausência de dado, com a data do último registro conhecido. Nunca zero. |
| Itens manuais | Cadastro, edição e exclusão continuam. |
| Retenção | Nenhum registro apagado. Exportação pessoal inalterada. |

### Link de lançamentos por recorte

| Aspecto | Regra |
| --- | --- |
| Entrada | Categoria, mês, tag ou conta. |
| Saída | Os mesmos parâmetros que a lista de Transações já aceita, preservando `month`. |
| Invariante | O total exibido na lista é igual ao total que originou o clique, salvo cobertura parcial declarada, que a lista rotula como parcial. |
| Recorte vazio | Abre no estado vazio, com mês e categoria ainda identificados, e total zero identificado como zero real. |

## Operações descontinuadas na interface

| Operação | Substituição |
| --- | --- |
| Conciliação entre total local e fatura do banco | Total do banco como valor exibido e divergência como aviso |
| Inclusão, edição e exclusão de item em fatura importada | Bloqueadas nesse cartão; permanecem em cartão manual |
| Registro de pagamento em fatura importada | Bloqueado nesse cartão; permanece em cartão manual |
| Composição de lançamentos do Orçamento | Link para Transações filtrada pela categoria e pelo mês |
| Drill-down do Dashboard | O mesmo link para Transações |
| Aba Aportes | Valor aplicado no mês em Rendimento |
| Seletor de tratamento de saldo reservado | Nenhuma: a escolha deixa de existir; o efeito atual no patrimônio é preservado até a limpeza técnica |
| Série mensal de reserva | Linha única de valor reservado |
| Prévia de lote até 50 itens | Aplicação direta com desfazer |
| Página de regras como único caminho de criação | Oferta de regra na edição rápida; página continua em Configurações |
| Captura manual de posição e detalhe de registro patrimonial | Série mensal automática |

## Invariantes de aceitação

1. Saldo de conta, total de fatura, patrimônio, proventos e totais de análise são iguais antes e depois de cada história, ao centavo, para os mesmos recortes.
2. A fatura de cartão importado exibe exatamente o valor informado pelo banco, inclusive quando diverge da soma das compras conhecidas.
3. A divergência informada corresponde à diferença entre o total do banco e a soma das compras conhecidas, sem valor persistido.
4. O total da lista de Transações aberta por um link de recorte é igual ao total que originou o clique, ou aparece rotulado como parcial.
5. Nenhum valor ausente é apresentado como zero: reserva desconhecida, fatura sem informação do banco e mês sem registro patrimonial têm estado explícito.
6. Valores ocultos pela máscara permanecem ocultos em texto visível e em texto acessível, incluindo o aviso de divergência, a linha de reserva, o aplicado no mês e o bloco de detalhes técnicos.
7. Recurso de outro titular responde 404 indistinguível em toda leitura e ação tocada por esta entrega.
8. Todos os registros que perdem edição continuam presentes na exportação pessoal e sujeitos à exclusão de conta.
9. Reverter uma área não exige reverter as demais; nenhuma área compartilha migração, coluna ou cache com outra.
10. Nenhuma estrutura de dados é removida nesta entrega.
