# Modelo de dados — F13

## Correspondência interna

Estender `internal_match`. Preservar titular, tipo, débito, pontuação histórica, versão do critério, estado e instante. Adicionar origem da confirmação (`AUTO` ou `USER`, nula enquanto não houver confirmação), alvo alternativo `invoice_id` e estado histórico `INVALIDATED`. A rejeição guarda o fato de que o titular vetou o par. Preservar a origem anterior ao desfazer.

| Regra persistida | Comportamento |
| --- | --- |
| `TRANSFER` | Um débito e um crédito distintos, ambos do titular. |
| `CARD_PAYMENT` | Débito e exatamente um alvo primário, crédito ou fatura. A fatura permite resolver o pagamento mesmo sem lançamento de crédito. |
| Identidade | FKs compostas com titular e unicidade por titular, tipo, débito e alvo. Preservar a chave do par existente e acrescentar índice para alvo fatura. Bloquear participantes em ordem estável e validar exclusividade das pernas em qualquer papel. |
| Evidências da mesma liquidação | A identificação do ciclo pelo crédito permite comparar os dois alvos. Havendo migração da evidência para crédito observado depois, preservar decisão anterior, veto e identidade da liquidação. Duas liquidações reais identificadas por créditos independentes seguem as regras de pagamento parcial da F05. |
| Compatibilidade | Confirmados antigos viram USER, inclusive transferências manuais na criação. Preservar pendentes, rejeitados, IDs e datas. Não recalcular o histórico na migração. |

**Transições.** PENDING → CONFIRMED por decisão elegível AUTO ou USER. PENDING → REJECTED por decisão humana. CONFIRMED/AUTO → REJECTED por “Não é”. CONFIRMED → INVALIDATED quando a origem deixa de satisfazer a política aplicável. Uma identidade invalidada pode ser reavaliada com nova evidência e decisão auditada. Um veto humano bloqueia automação para a mesma identidade, inclusive se a apresentação da evidência passar de fatura a crédito. Registrar cada transição antes de reutilizar uma identidade.

**Efeitos.** Aplicar a classificação às pernas reais. Na ausência de crédito, vincular o débito ao ciclo para a projeção do pagamento. A correspondência com o total fechado, por si só, não cria item, crédito nem baixa adicional na fatura. Quando já existe pagamento reconhecido, reutilizá-lo, inclusive ao determinar a conta pagadora. Ao desfazer, recompor somente a atribuição derivada daquele vínculo, preservando decisões manuais, compras, pagamentos e evidência oficial. Histórico e auditoria contêm IDs internos, origem, estados, tempo, versão e motivo sanitizado.

## Ocorrência e vínculo recorrente

Preservar `recurring_occurrence`, as revisões dos fatos, as versões da ocorrência e os índices parciais existentes da V034. `recurring_match.origin` passa a aceitar AUTO, MANUAL e SUGGESTED. AUTO só se aplica a regra de modo FIXED, ocorrência aberta e candidato único nos dois sentidos. Aplicar o valor e a conta vigentes para aquela ocorrência, inclusive em históricos com mudanças da regra.

Uma associação cria um vínculo ACTIVE e a agenda projeta MATCHED. Desfazer encerra como UNDONE e veta nova automação do par. Reutilizar a história UNDONE de vínculo AUTO e o veto IGNORED existente nas consultas de elegibilidade. INVALIDATED guarda mudança material e reabre o previsto conforme a data. Apenas um vínculo ativo por (titular, ocorrência) e por (titular, lançamento). Preservar expurgo da origem, versões, campos cifrados e histórico da F07.

## Leituras derivadas

- **Transferência para conta não conectada** usa a categoria canônica de natureza TRANSFER, origem USER_OVERRIDE e histórico de alteração do lançamento. Dispensa registro de par.
- **Caso para revisão** associa o lançamento aos comandos disponíveis. Para transferência/fatura com alternativas, a unidade da fila é o débito de origem. Para ocorrência com candidatos, é cada lançamento que admite uma ação de revisão. Reunir motivos do mesmo lançamento em uma única linha. Um crédito isolado pode iniciar uma escolha manual fora do filtro.
- **Contagem** é o número de IDs distintos de casos no recorte, antes da paginação. A lista sem filtro também fornece essa contagem para o chip. O Dashboard usa o mesmo período e contas do link. No modo histórico, a mesma regra vale para todas as datas solicitadas.
- **Revisão financeira** deriva do conteúdo da projeção compartilhada. Publicar mudanças para IDs reais após decidir e invalidar as consultas do cliente após sucesso. Nenhum identificador de titular vem da requisição.

A nova migração Flyway deve ser validada em instalação vazia e sobre dados da V034. Incluir origem, alvo e decisões na exportação pessoal e testar exclusão por titular/conexão. Reutilizar a rotação de dados sensíveis já cifrados. IDs e enums novos dispensam nova chave criptográfica.
