# F12 — Cartão e fatura em uma página

**Feature** `016-cartao-uma-pagina` · **Data** 2026-12-06 · **Estado** Planejada para implementação

O titular precisa saber quanto deve no cartão, conferir o que compõe a fatura e registrar um pagamento a partir da mesma página. O mês da consulta é o do vencimento. [Plano técnico de simplificação, F12](../../docs/plans/Delta%20Finance%20%E2%80%94%20Plano%20t%C3%A9cnico%20de%20implementa%C3%A7%C3%A3o%20%28simplifica%C3%A7%C3%A3o%29.md)

## Cenários de uso e aceitação

### US1 — Abrir o cartão e consultar a fatura do mês (P1)

É a jornada diária e o primeiro incremento utilizável. Teste independente: em Contas e cartões, abrir um cartão cuja fatura de dezembro contém uma compra de novembro. Trocar de mês e retornar com Voltar.

1. Ao abrir o cartão para dezembro, o titular vê nome, limite disponível e uso. Logo abaixo encontra o seletor mensal, situação da fatura, total, vencimento, valor pago, saldo devedor e a ação de registrar pagamento quando elegível. A compra conserva sua data de novembro.
2. Quando o titular muda o mês, a página exibe as compras, seu total e os pagamentos referentes à fatura selecionada. Exibe o uso do cartão com sua qualificação de estimativa quando aplicável. Recarregar ou voltar pelo navegador recupera a seleção.
3. Quando não há fatura no mês, a pessoa vê “Sem fatura neste mês”. Se houver histórico no cartão, pode abrir a fatura mais próxima. A página só troca o mês após essa escolha. Um cartão sem histórico permite continuar consultando outros meses.
4. Uma fatura do banco sem detalhamento local mostra o total informado e explica a ausência de itens. Uma compra sem vínculo com fatura aparece apenas na seção recolhida “Compras ainda sem fatura” quando há compras nessa condição. Esses movimentos pertencem ao cartão, fora do total do mês consultado.

### US2 — Registrar um pagamento e conferir seus efeitos (P1)

O valor pendente orienta a decisão do titular. Teste independente: abrir uma fatura elegível de R$ 100, sem crédito anterior, registrar R$ 40 pelo fluxo atual e conferir os valores após recarregar.

1. A ação identifica a fatura e o cartão selecionados. No exemplo, o total continua R$ 100, o valor pago fica R$ 40 e o saldo devedor R$ 60. O histórico mostra um registro mesmo após repetição da mesma solicitação.
2. Quando há estorno, crédito excedente, parcela ou achado de conciliação, o titular pode distinguir a compra, sua redução e o pagamento. A comparação com a fatura do banco fica recolhida, com acesso à conciliação e às correções auditadas já permitidas.
3. Em fatura paga ou exclusivamente do banco, as permissões existentes determinam as ações disponíveis. Falha ao registrar permite conferir o resultado e repetir com segurança. Registrar no Delta documenta um pagamento já ocorrido.

### US3 — Retomar um favorito e ajustar o cartão (P2)

Favoritos, detalhes vindos do orçamento e ajustes de ciclos incompletos precisam continuar úteis. Teste independente: abrir um favorito de fatura, voltar ao orçamento e comparar a engrenagem em cartões com e sem ciclo completo informado pela instituição.

1. Um link para a lista antiga leva ao cartão no mês solicitado. Um link para uma fatura específica abre o cartão no mês do seu vencimento e na fatura exata. Quando o link identifica uma compra ou um pagamento, a página destaca o registro e permite o retorno à origem suportada.
2. A engrenagem reúne o nome de exibição e os ajustes aplicáveis. Quando o banco informa fechamento e vencimento, as datas dispensam configuração. Quando falta o ciclo completo, o titular pode configurá-lo em um único lugar. Os ajustes de nome e limite seguem as permissões atuais.

### Casos de borda

- Duas faturas do mesmo cartão podem vencer no mesmo mês. O titular deve distinguir seus ciclos e selecionar cada fatura individualmente. Pagamentos sempre identificam a escolhida.
- Com dados parciais, valores ocultos, moeda desconhecida, falha temporária ou sessão expirada, preservar o significado do estado. Ausência de dados financeiros não equivale a valor zero.
- A troca rápida de mês não pode misturar itens, encargos ou ações de duas faturas. Se o alvo de um favorito foi removido, explicar a ausência do registro.
- A abertura de um cartão alheio produz a mesma resposta observável de um cartão inexistente. A sugestão de fatura próxima só aparece para o cartão autorizado.

## Requisitos funcionais

| ID | Resultado exigido |
| --- | --- |
| FR-001 | A partir da lista de cartões, uma seleção abre a página com cabeçalho, fatura e seletor mensal. O padrão sem mês é o mês civil atual de São Paulo. |
| FR-002 | Selecionar a fatura pelo vencimento, incluindo faturas exclusivamente do banco. Permitir navegar entre meses, distinguir ciclos coincidentes e retomar a seleção por favorito ou histórico. |
| FR-003 | Para um mês vazio, oferecer a fatura disponível mais próxima do mesmo cartão, quando existir. Consultar e navegar preservam os registros financeiros. |
| FR-004 | Apresentar situação, total, vencimento, pago, saldo devedor, compras com data original e total, e pagamentos identificáveis. Distinguir créditos, estornos, encargos, valores estimados e detalhamento parcial. |
| FR-005 | Apresentar compras ainda sem fatura em seção recolhida quando houver ocorrências. Preservar acesso a parcelas, créditos pendentes e demais movimentos hoje consultáveis. |
| FR-006 | Registrar pagamentos elegíveis na mesma página, com identificação do alvo e proteção contra repetição. Manter as regras existentes de edição de itens, conciliação da fatura do banco e histórico de correções. |
| FR-007 | Concentrar os ajustes na engrenagem e oferecer configuração de ciclo somente quando faltar fechamento ou vencimento informado pelo provedor. |
| FR-008 | Resolver favoritos de cartão, lista e detalhe de fatura, inclusive destaques de item e pagamento e retorno ao orçamento. |
| FR-009 | Preservar isolamento entre titulares, máscara, moeda, teclado, foco e leitura dos estados de erro, vazio e carregamento em telas pequenas e grandes. |

**Entidades relevantes.** O cartão pertence ao titular e tem moeda e limites próprios. A fatura identifica um ciclo com vencimento, itens, pagamentos e eventuais créditos aplicados. Uma fatura do banco pode complementar uma fatura local ou ser a única evidência disponível.

## Critérios de sucesso

- **SC-001** Partindo do cartão visível na lista, uma ação basta para ler o total, o vencimento e o saldo devedor do mês em que há fatura. Nenhuma aba intermediária é necessária.
- **SC-002** Em todos os cenários de aceitação com fatura, a identidade, o total, o pago, o saldo devedor e a moeda coincidem com o detalhe financeiro de referência. O pagamento parcial do exemplo produz uma única baixa de R$ 40.
- **SC-003** Todos os favoritos descritos em US3 retomam a fatura, o item ou o pagamento correspondente, inclusive quando dois ciclos vencem no mesmo mês.
- **SC-004** As três jornadas são operáveis por teclado nas larguras de 320, 375, 768 e 1280 px, nos temas claro e escuro e com máscara ativa. Abrir meses consecutivos vazios cria zero faturas.

## Premissas e escopo

A F12 depende da navegação mensal da F09 e se integra ao destino Contas e cartões da F11. Usa os dados locais do titular mesmo quando a instituição está indisponível. Identificadores, itens, nomes e valores são privados. Mantêm-se a apuração de gastos pelo vencimento e a distinção entre consumo, pagamento e crédito. A F21 decide mudanças de política para cartões importados. A F18 trata da retirada das telas antigas. A entrega desta especificação é documental.
