# Modelo de dados e cálculo — Metas simples

## Meta e persistência

Evoluir `financial_goal`. Manter UUID, titular, nome e alvo cifrados, prazo, estado, datas e os campos descritivos antigos para exportação. Novas metas dispensam `type` e `progress_rule`, hoje obrigatórios. Alvo positivo e quantias monetárias com até duas casas. Nome de 1 a 120 caracteres após remover espaços das extremidades.

| Campo planejado | Regra |
| --- | --- |
| `source_type`, `source_id` | ACCOUNT ou INVESTMENT exige UUID do próprio titular e nenhum montante manual. MANUAL exige ausência de UUID e montante manual cifrado. Durante a conversão, tipo nulo identifica exclusivamente uma linha legada pendente. |
| `manual_amount_enc` | Quantia BRL não negativa. Substituição absoluta. Usar o contexto `financial_goal/manual_amount` com titular e ID da meta. |
| `source_since` | Data de início do vínculo atual. Criação, troca de origem ou reativação iniciam um intervalo. Edição de nome, prazo ou valor da mesma fonte não muda a data. Na conversão direta, usar a data comprovada da alocação atual, limitada pela criação e pela última reativação conhecida. Sem evidência da continuidade, usar a data do corte. |
| `frozen_amount_enc`, `frozen_at` | Valor e data do último congelamento, para pausadas/arquivadas. Qualidade indisponível admite data com montante ausente. Retomar limpa o congelamento. Editar a origem de uma meta pausada só passa a influir no guardado ao reativar. |
| `migration_notice_reason`, `migration_notice_ack_at` | Motivo estável de conversão manual e data da ciência. Nas novas metas ambos ausentes. Independentes de `changed_at` e do estado. |

Índice único parcial em `(user_id, source_type, source_id)` para fontes externas vinculadas, inclusive em metas arquivadas. Validar a titularidade, existência e elegibilidade no serviço a cada associação. Na expansão, adicionar a exigência de fonte com `CHECK ... NOT VALID`, permitindo ao PostgreSQL manter as linhas legadas preexistentes e exigir fonte nas novas gravações. Validar a restrição ao terminar a conversão, com zero pendentes e antes de liberar o tráfego. A confirmação de aviso é idempotente. Em falha na troca de origem, conservar a meta e o vínculo anteriores.

## Cálculo e ciclo de vida

- Conta ativa BANK/CASH/WALLET em BRL usa `currentBalance`. Posição ativa em BRL usa `balance`. O guardado é o maior entre zero e o saldo lido. Se o saldo for negativo, devolver indicação específica. Falta de valor, origem inativa ou moeda incompatível tornam o progresso indisponível. Valor válido antigo mantém a marca de desatualização.
- `currentValue` mantém o excesso sobre o alvo. `remainingAmount = max(targetAmount − currentValue, 0)`. Percentual é limitado a 0–100, com duas casas e HALF_EVEN. A condição de meta atingida compara os valores monetários antes de arredondar o percentual.
- Com prazo de hoje em diante, contar os meses de calendário na zona America/Sao_Paulo, incluindo mês atual e final. `monthlyAmount = remainingAmount / meses`, arredondado para cima ao centavo. Ausência de data, prazo vencido, progresso indisponível ou meta pausada/arquivada suspendem a sugestão.
- Preservar a precedência de PAUSED/ARCHIVED e o reconhecimento explícito de CHANGED. Para metas vivas com valor conhecido, derivar ACHIEVED pelo alvo e OVERDUE pelo prazo, como hoje. Com guardado indisponível, expor qualidade própria e evitar afirmar que o alvo foi atingido. Retomar recalcula a partir da fonte.
- Série de meses fechados desde `source_since`, até o último mês anterior ao atual, limitada à retenção patrimonial e à data de congelamento. Selecionar a última captura daquele mês antes do limite e dentro da vigência, depois localizar exatamente o item ACCOUNT ou INVESTMENT daquele titular e ID. Item BRL incluído e legível produz um ponto, com datas de captura e referência do item. Item ausente/excluído/inválido produz lacuna mesmo se outra captura antiga daquele mês o continha. Reativação inicia nova série do vínculo corrente. Período anterior e novas metas manuais não recebem pontos sintéticos.

## Transição

1. Aplicar expansão da V039, compatibilizar colunas legadas obrigatórias e manter tabelas filhas. Efetuar backup cifrado verificável com as chaves protegidas separadamente. Interromper escritores, inclusive sincronização que altere o estado do corte, e impedir que cliente antigo ou novo escreva durante a conversão.
2. Dentro de uma visão consistente por titular, carregar todas as metas, alocações e saldos. Avaliar todos os valores necessários **antes** da primeira atualização. Usar o cálculo legado com leitura estrita, incluindo a ordem das reservas. Para pausada/arquivada, priorizar o diário congelado. Na ausência dele, avaliar com os mesmos dados que a regra anterior usaria. Falta de dado essencial ou chave inválida impede o commit do titular. Zero comprovado, inclusive ausência válida de alocações, pode ser congelado.
3. Entre candidatas válidas de alocação única PERCENTAGE, razão 1, associar a fonte à primeira por criação e UUID. Converter todas as demais para MANUAL pelo valor apurado. Gravar o motivo e o aviso pendente apenas para conversões manuais. Copiar também o valor congelado das metas em pausa/arquivo. Preservar vínculos legados na exportação.
4. Gravar o lote por titular atomicamente. Na retomada ignorar lotes já confirmados e preservar os valores do corte mantendo as origens estáveis até a conclusão. Conferir IDs, contagens, situações e equivalência ao centavo. Habilitar o novo fluxo após validar todos os titulares e impor a restrição final. Documentar restauração de backup antes da reabertura e política de retorno após novas escritas.
5. Manter `goal_allocation` e `goal_progress_snapshot` para exportação, rotação e exclusão pessoal. Interromper as escritas de progresso diário. A retirada física exige outra migração e comprovação prévia da exportação do legado.
