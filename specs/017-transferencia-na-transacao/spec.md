# Especificação — Transferência na transação

**F13 · 017-transferencia-na-transacao · 06/12/2026 · Planejada**
Fonte e dependências de produto — [plano de simplificação, fase 2](<../../docs/plans/Delta Finance — Plano técnico de implementação (simplificação).md>), [totais em Transações](../012-totais-transacoes/spec.md), [navegação](../015-navegacao-seis-destinos/spec.md) e [contas fixas](../009-lancamentos-recorrentes/spec.md).

## Cenários de uso e aceitação

### US1 · Reconhecer e desfazer uma transferência própria ou um pagamento de fatura (P1)

O titular importa os extratos e vê o resultado do mês sem precisar confirmar uma movimentação inequívoca. Pode corrigir a classificação onde consulta o lançamento.

1. **Dado** um débito de R$ 200 e um crédito de R$ 200 em duas contas próprias, com dois dias de diferença e correspondência única em ambos os sentidos, **quando** termina a importação, **então** ambos mostram “Entre suas contas”. A movimentação sai de Entradas e Saídas e os saldos bancários são preservados.
2. **Dado** um débito e um crédito identificado como pagamento no cartão, de mesma moeda e valor absoluto, com sete dias de diferença e candidato único, **quando** termina a importação, **então** aparece “Pagamento de fatura”. O mesmo vale quando a evidência única é o total da fatura fechada. No consolidado a compra conta uma vez. No recorte apenas da conta pagadora o pagamento representa a saída.
3. **Dado** um vínculo automático, **quando** o titular escolhe “Não é”, **então** vê os efeitos da reversão no detalhe e nos totais. Outra importação dos mesmos dados respeita essa decisão.
4. **Dada** a suspensão de novos reconhecimentos automáticos, **quando** chega outro par exato, **então** o titular pode decidir manualmente e ainda desfazer vínculos anteriores.
5. **Dado** um vínculo automático, **quando** uma correção na origem torna os valores diferentes ou uma importação posterior revela um segundo candidato igualmente elegível, **então** a associação perde o efeito e a alteração fica registrada. A remoção comprovada de um lado também invalida o vínculo. Uma falha de conexão por si só preserva os fatos importados.

**Teste independente** — Importar, consultar Transações e Orçamento para o mesmo recorte, desfazer e reimportar. Conferir também os dois recortes de fatura.

### US2 · Resolver uma dúvida na própria transação (P2)

O titular abre “A confirmar (N)” em Transações ou o aviso em Início, compara as opções e escolhe a correspondente. Também pode identificar uma transferência por iniciativa própria.

1. **Dados** dois créditos plausíveis para um débito, **quando** o titular abre a lista filtrada, **então** encontra o lançamento, compara conta, data, valor e moeda e confirma a contraparte no detalhe. A lista e o contador passam a refletir só as dúvidas restantes.
2. **Dada** uma transferência para uma carteira fora do Delta, **quando** o titular usa “É transferência minha” e informa que a outra conta não está conectada, **então** o lançamento recebe a categoria Transferências por decisão do titular. Nenhuma contrapartida nem saldo é criado.
3. **Dado** um favorito da antiga Reconciliação, **quando** o titular o abre, **então** chega à lista “A confirmar”. Ao resolver a última dúvida, o chip e o aviso de Início desaparecem e a lista aberta informa que está em dia.

**Teste independente** — Usar um conjunto com uma divergência de valor, um débito com dois candidatos e uma transferência para carteira. Conferir decisões, contagem, ausência de duplicatas e retorno ao filtro após abrir o detalhe.

### US3 · Reconhecer uma conta fixa realizada na agenda (P2)

O titular acompanha a previsão até aparecer no extrato o lançamento que a cumpriu.

1. **Dada** uma ocorrência de valor fixo com uma única movimentação compatível, **quando** o lançamento é importado, **então** a agenda mostra “Paga · associada automaticamente” para a despesa, retira o valor do previsto e conserva o realizado do extrato.
2. **Dada** uma ocorrência estimada, de valor em aberto ou disputada por lançamentos distintos, **quando** os candidatos são consultados, **então** o titular pode revisar e decidir em um painel simples, sem associação automática.
3. **Dada** uma ocorrência associada automaticamente, **quando** o titular desfaz, **então** a previsão volta ao estado aplicável e o par permanece vetado em novas importações. Se o banco muda um fato material, a agenda revalida o vínculo e conserva a história.

**Teste independente** — Comparar previsto e realizado antes e depois da importação e do desfazer, incluindo uma ocorrência fixa, uma variável e duas ocorrências concorrendo pelo mesmo lançamento.

### Casos de borda

- As janelas incluem seus limites, inclusive na virada de mês. Três dias entre contas próprias e oito dias no pagamento já impedem confirmação exata.
- Um estorno positivo no cartão, uma compra pendente, moeda desconhecida, moedas distintas e transações de titulares diferentes não comprovam pagamento nem transferência. Evidência insuficiente não vira pendência de revisão por si só.
- Crédito do cartão e fatura fechada que identificam o mesmo pagamento representam uma liquidação. Duas faturas distintas plausíveis, um pagamento parcial sem crédito exato ou um crédito reapresentado exigem distinguir evidência, dúvida e duplicação.
- Duas abas ou duas importações simultâneas podem disputar a mesma transação. Prevalece uma única decisão válida. Uma escolha que ficou indisponível exige atualizar o detalhe.
- Ocorrências de receita usam linguagem de recebimento. Pular, cancelar, ignorar ou já associar uma ocorrência impede nova associação automática enquanto a decisão vigorar.

## Requisitos

### Requisitos funcionais

- **FR-001** — Ao concluir a importação, confirmar transferências entre contas próprias distintas do titular somente com fatos efetivos, valores absolutos iguais na mesma moeda, sentidos opostos, diferença de até dois dias e exatamente uma contraparte elegível de cada lado.
- **FR-002** — Reconhecer pagamento de fatura pelo débito na conta pagadora e pelo crédito identificado como pagamento no cartão, ou pelo total da fatura fechada do titular. Exigir moeda e valor exatos, até sete dias e identidade única do pagamento. Preservar compras, estornos, pagamentos parciais, crédito excedente e histórico da fatura.
- **FR-003** — Associar somente ocorrências de valor fixo com um lançamento efetivo de mesma conta, moeda, sentido e valor na janela da ocorrência, livre de concorrência. Conservar revisão humana para estimativas, valores em aberto e ambiguidades.
- **FR-004** — Oferecer desfazer em todo reconhecimento automático. Guardar a rejeição específica do titular, respeitá-la em tentativas futuras e distinguir a iniciativa humana da reversão por mudança dos dados. Expor a origem da associação na consulta.
- **FR-005** — Revalidar a elegibilidade com os dados efetivos após importações. Registrar confirmação, reversão e motivo, com titular e momento, sem registrar descrições nem valores na auditoria. Repetição, concorrência e falha parcial devem preservar uma decisão econômica por movimento.
- **FR-006** — Dentro de Transações, filtrar casos com candidatos concorrentes ou valores plausíveis divergentes. Mostrar chip e card em Início quando houver casos no recorte. Contar uma vez cada lançamento revisável, independentemente do número de candidatos. Reservar a revisão de ocorrências sem lançamento à agenda.
- **FR-007** — Permitir escolher uma contrapartida elegível do titular no detalhe e registrar a decisão manual. Na ausência de conta conectada, aceitar a categoria Transferências como escolha explícita, inclusive em reimportações. Oferecer revisão de fatura ou ocorrência ambígua com contexto suficiente para decidir.
- **FR-008** — Mostrar os rótulos da US1, “Não é”, “É transferência minha” e a origem da associação na agenda. Manter favoritos da Reconciliação apontando a Transações. A revisão deve funcionar por teclado, com leitor de tela e com valores ocultos, sem expor pontuação ou critérios técnicos.
- **FR-009** — Após decidir ou desfazer, atualizar lista, detalhe e totais de Transações, Início, Orçamento e agenda no próximo acesso aos dados. Transferências próprias ficam fora de receitas e despesas. Fatura segue o perímetro da F08 e competência da F19. Associar uma previsão só altera o previsto.
- **FR-010** — Restringir consultas, candidatos e decisões ao titular autenticado, inclusive por identificador direto. Um recurso alheio deve ser indistinguível de um inexistente. Tratar contas, valores e descrições como dados financeiros sensíveis.
- **FR-011** — Permitir suspender novas confirmações automáticas e continuar consultando, decidindo, desfazendo e revalidando vínculos existentes. Conservar decisões anteriores à adoção da funcionalidade.

### Entidades principais

| Entidade | Significado para o titular |
| --- | --- |
| Lançamento | Fato do extrato com conta, data, sentido, moeda e valor efetivo. |
| Correspondência | Relação entre o débito e sua contrapartida, com tipo, origem, estado e decisão. Uma fatura fechada pode comprovar o pagamento sem um crédito de cartão importado. |
| Ocorrência | Previsão individual de uma regra de conta fixa, com janela, modo de valor e eventual lançamento associado. |
| Decisão de rejeição | Memória de que o titular recusou uma associação específica. Outros pares continuam elegíveis. |

## Critérios de sucesso

- **SC-001** — Nos três exemplos exatos, a importação completa o reconhecimento com zero confirmações manuais. Nos exemplos ambíguos e de valor variável, zero confirmações automáticas.
- **SC-002** — Em todos os cenários de aceitação, a diferença entre os totais equivalentes de Transações, Início e Orçamento é R$ 0,00. Os saldos das contas antes e depois de classificar ou desfazer são iguais.
- **SC-003** — Após desfazer e repetir duas importações idênticas, nenhum par rejeitado é reassociado e nenhum pagamento é contado duas vezes.
- **SC-004** — A partir de Início, o titular chega à lista de casos do aviso em uma ação e abre o lançamento na segunda. O contador coincide com os lançamentos revisáveis do recorte, inclusive com mais de uma página.
- **SC-005** — Nos testes com dois titulares, zero candidatos alheios visíveis e zero efeitos cruzados. Auditoria e histórico permitem distinguir as decisões automáticas, manuais e desfeitas.

## Premissas e limites

Usar datas civis. Para crédito de pagamento, a referência é a data do crédito. Para fatura fechada sem crédito, assumir o vencimento como referência dos sete dias. Se Início estiver filtrado por várias contas, o card identifica “Todas as contas” e abre o período inteiro correspondente, pois Transações aceita uma conta por vez. A janela da recorrência segue os três dias antes ou depois definidos na F07. Correspondências usam dados locais da importação, sem nova consulta ao banco. O escopo é reconhecer fatos existentes. A remoção física das telas antigas fica para a F18.
