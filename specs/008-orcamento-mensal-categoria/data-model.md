# F06 · Modelo e regras de apuração

## Configuração persistida

`monthly_budget_limit` representa a escolha do titular. Uma linha corresponde a um alvo em um único mês civil.

| Campo | Regra |
| --- | --- |
| `id` | UUID gerado antes da primeira cifragem, PK imutável |
| `user_id` | UUID obrigatório, FK para `app_user.id`. Origem exclusiva na sessão |
| `month_start` | DATE obrigatório, CHECK dia = 1. Fuso do calendário America/Sao_Paulo |
| `category_id` | UUID opcional. NULL representa o limite geral. Para ID presente, FK `(user_id,category_id) → category(user_id,id)` com ON DELETE RESTRICT |
| `currency` | Código ISO obrigatório, CHECK BRL |
| `limit_amount_enc` | BYTEA obrigatório. Decimal positivo canônico cifrado pela aplicação |
| `version`, `created_at`, `updated_at` | Versão de edição positiva e timestamps com fuso. Reenvio equivalente preserva a versão |

**V033__monthly_budget_limits.sql**, aditiva sobre V032. Índices únicos parciais em `(user_id,month_start) WHERE category_id IS NULL` e `(user_id,month_start,category_id) WHERE category_id IS NOT NULL`. Ler ambos os alvos por titular/mês, verificar plano de execução com volume representativo. A tabela nasce vazia em instalações existentes. Atualizar inventário vigente de migrations na implementação, preservando o snapshot histórico F00.

**Gravação.** Alvo geral explícito na API. Para categoria, serviço público em categories busca por titular e ID e bloqueia a linha durante a validação de ativa e EXPENSE e a gravação de budgets, na mesma transação. Categorias INCOME, TRANSFER, OTHER e inativas do próprio titular geram erro de elegibilidade. UUID externo ou inexistente gera o mesmo 404. O grupo virtual de UUID zero usado pelo relatório é elegível apenas para leitura. A alteração de nome acompanha o ID. Inativação, reatribuição de lançamentos ou mudança de natureza preservam o limite e o rótulo histórico identificável, e retiram a opção de editá-lo enquanto a categoria for inelegível.

Validar string decimal positiva de centavos exatos (até duas casas na entrada), moeda e mês antes de construir `Money`. Gravar `Money.plain(amount)` com `CryptoService` e `CryptoContext(userId,"monthly_budget_limit","limit_amount",id)` (AES-256-GCM, versão de chave no envelope). Ler com `EncryptedValueReader` em modo obrigatório. Ausência, tag inválida ou cifra adulterada falham de forma sanitizada. UUIDs, mês e moeda bastam para localizar o registro. Nenhuma busca por valor, nenhum índice de texto financeiro, nome copiado, agregado ou motivo de lançamento em claro.

**Concorrência e remoção.** Cada criação recebe um UUID novo e versão inicial 1. Emitir um token opaco autenticado a partir da identidade do titular, do mês, do alvo, do UUID e da versão. Verificar o vínculo do token antes de admitir um reenvio. A API publica a [matriz de resultados de PUT e DELETE](contracts/api.md#precondição-de-escrita).

- Guardar em `monthly_budget_creation_intent` somente `user_id` (FK para o titular), `intent_id` e `limit_id` (UUIDs obrigatórios), com chave primária `(user_id, intent_id)`. O último campo identifica a configuração que atendeu ao PUT mesmo após sua exclusão física. Manter o vínculo até o encerramento da conta. O filtro HTTP existente retém respostas por 24 horas e pode reproduzir um 200 antigo. A precondição do orçamento precisa consultar o estado atual durante toda a vida da conta.
- Criar por insert condicional com os índices únicos. Resolver a intenção, a configuração e a auditoria em uma transação. Para intenção já confirmada, conferir o UUID da configuração no alvo e o valor vigente antes de responder. Para intenção nova, vincular ao limite criado ou ao limite de mesmo valor encontrado em disputa. Em colisão concorrente da chave de intenção, reverter os efeitos da tentativa e reavaliar o vínculo vencedor. Serializar essa decisão com edição e remoção do alvo. Cifrar edições com o UUID persistido. Reenviar o mesmo valor para a mesma configuração preserva a versão. Comparar o UUID antes do valor para detectar uma recriação inclusive com valor idêntico.
- Editar ou excluir em transação, condicionando a escrita ao titular, mês, alvo, UUID e versão observados. Se a escrita condicional afetar zero linhas, reler o estado do alvo para distinguir reenvio, ausência e conflito. Um PUT de edição nunca insere uma linha. No DELETE de categoria, verificar sua titularidade inclusive após inativação. Um DELETE repetido com token válido corresponde a 204 enquanto o alvo estiver vazio. Uma linha recriada recebe outro UUID e rejeita o token anterior.
- Confirmar a alteração e o registro sanitizado de criação, edição ou remoção efetiva em AuditService na mesma transação. Registrar titular, ID e operação. Reenvio sem alteração dispensa novo registro. O rollback preserva o último estado confirmado. Registrar o campo em KeyRotationJob.FIELDS e bloquear a linha ou comparar a cifra lida durante a rotação para preservar a edição simultânea. A rotação da cifra preserva a versão lógica da configuração.

O ZIP pessoal de `ExportDatasetCatalog` deve incluir os limites próprios nas representações já oferecidas. `AccountDeletionService` mantém tombstone do usuário e remove filhos explicitamente. Apagar os vínculos de intenção e os limites gerais e individuais por titular antes das categorias nessa mesma transação. A retenção da configuração acompanha a conta. A F06 só prevê criação e edição de limite na interface.

## Projeção derivada em reporting

Entrada: titular, período resolvido e, para o Dashboard, filtros do relatório. No orçamento, calendário fechado `[primeiro dia, primeiro dia do mês seguinte)`, todas as contas do titular, incluindo histórico de contas inativas no mês, e BRL. Usar `Clock.today()` para o padrão, `postedOn` para transações e `occurredOn` para itens. Não deslocar consumo pelo sincronismo, fechamento, vencimento ou pagamento.

| Elemento em memória | Identidade e conteúdo |
| --- | --- |
| Fato | Tipo e ID locais da origem econômica, transação ou item, conta, data, moeda e valor efetivos originais, categoria efetiva, estado, vínculo e efeito. Manter proveniência e ligação para o detalhe original |
| Contribuição | ID de linha estável (tipo/ID da origem + categoria de destino + componente), categoria de origem e categoria que recebeu o efeito, data da origem e valor BRL **assinado na perspectiva do gasto** |
| Exclusão | Fato inteiramente fora do gasto, uma vez na categoria efetiva ou no grupo sem categoria. Um código principal determinístico e valor original com sua moeda. Um pagamento de fatura manual que exista apenas como pagamento é uma origem de exclusão. Uma parcela aplicada e seu excedente pertencem ao detalhe do mesmo fato |
| Grupo | Alvo geral, categoria por ID ou grupo sem categoria, nome obtido de categories, capacidade de configurar/editar, limite e versão opcionais, métricas e número de origens inteiramente excluídas |
| Cobertura | Qualificação do mês e fontes relevantes, produtos, intervalos realmente conhecidos, última importação local concluída e atualização conhecida da origem, quando existirem |

### Do lançamento à linha explicável

1. Carregar em lote candidatos de transações no período, seus valores e categorias efetivos, itens de fatura, pais necessários inclusive fora do mês, decisões de conciliação e natureza patrimonial. `TransactionQueryService` e `InvoiceReportingService` possuem as leituras nos módulos donos. Usar retorno mínimo e nomes em lote. Identificar aliases do mesmo fato pela identidade já estabelecida pelo importador/fatura. Espelho, pai substituído por parcelas e reimportação não criam um segundo lançamento nem um segundo contador.
2. Qualificar exclusivamente POSTED e RECONCILED para efeito realizado. Expor como exclusão movimentos SOURCE_REMOVED e PENDING. Identificar pagamentos integrais/parciais de fatura, transferências próprias, investimentos/aportes/resgates, receitas e moeda efetiva diferente de BRL. Uma sugestão de match não basta para alterar o efeito. A classificação patrimonial já estabelecida no módulo dono basta, mesmo sem match confirmado; a sugestão de pareamento não é classificação patrimonial. Respeitar precedência de correção e o classificador compartilhado do pagamento, inclusive dados antigos. Usar o motivo mais específico do evento, segundo a [prioridade do contrato](contracts/api.md). Para pagamento manual independente, usar o registro confirmado por paidOn, seu valor original e “Sem categoria” quando não houver categoria, nunca a categoria da compra. Se houver transação que já o represente, emitir uma única exclusão usando a relação ou decisão confirmada de invoices. A sugestão de pareamento mantém os eventos distintos. Valor obrigatório ilegível torna a leitura afetada indisponível, sem chamar `MoneyAggregator.parse(null)`.
3. Despesa de débito/compra em cartão entra pela magnitude positiva. Parcelamento individualizado entra apenas pelos itens reconhecidos nas respectivas ocorrências, usando categoria, moeda e elegibilidade do pai válidas. Itens próprios EXPENSE_INCREASE/DECREASE seguem o efeito existente. Para a redução própria de fatura, respeitar os limites já reconhecidos pelo total anterior e pelo gasto do cartão. Preservar o crédito comum de cartão que o relatório reconhece como redução. Para REFUND/CHARGEBACK e estornos vinculáveis exigir compra elegível, observando titular, moeda, vínculo efetivo e tipo do original.
4. Aplicar créditos de uma mesma compra em ordem `postedOn,id` crescente. Ler os créditos elegíveis anteriores em lote, mesmo fora do período. A franquia disponível = magnitude da compra efetiva − abatimentos já atribuídos à compra, com piso zero. Cada crédito usa o menor entre sua magnitude e a franquia. Separar **valor recebido**, **valor aceito contra a compra** e **valor aplicado ao gasto do mês**. Categoria acompanha a compra após eventual reclassificação. O lançamento conserva a data do crédito, e o mês da compra não muda. Um excesso ao teto de compra não circula para outras categorias.
5. Aplicar o teto do consumo bruto do período aos abatimentos reconhecidos, preservando o critério existente de cortar primeiro as maiores reduções, com desempate por data e ID. Em cada categoria, conservar as despesas positivas e atribuir linhas negativas às origens dos abatimentos. Quando o abatimento superar o gasto local, alocar o saldo do abatimento às categorias positivas por **saldo líquido decrescente**, empatando por ID estável. Processar créditos de mesma prioridade em ordem de data e ID, emitindo uma linha por origem e destino. O que exceder o gasto de todo o mês fica explicado e expira ali. Nenhuma categoria fica negativa. Para o geral, uma origem dividida apresenta seus componentes sem somar novamente o valor original. O contador de lançamentos usa identidades de fatos distintos.
6. Somar contribuições por destino e depois para o geral. `spent = Σ contribuição`, `remaining = limit − spent`, `percentage = 100 × spent / limit`. Ausência de limite preserva apenas o gasto conhecido. União de categorias com contribuições, com exclusões ou com limite, mais o acesso a categorias elegíveis ainda sem movimento pelo seletor. Grupo sem categoria recebe seu próprio detalhe. Geral inclui todo o conjunto e o seu limite é independente da soma de limites individuais.
7. Comparar em centavos antes de dividir: abaixo de 80% quando `100 × spent < 80 × limit`, perto a partir de 80% até o centavo anterior ao limite, atingido quando iguais, ultrapassado quando gasto maior. O servidor retorna percentual decimal (HALF_EVEN, pelo menos duas casas quando necessário, ampliando a precisão até distinguir a fronteira de 80 ou 100). Suprimir zeros finais na apresentação. A UI pode limitar o desenho da barra a 100%, preservando valor, excesso e faixa textuais recebidos.

A apuração mantém os filtros substantivos de conta, período, tipo, origem e valor do Dashboard. Para abrir uma categoria, primeiro resolver o universo de despesa do indicador com esses filtros, depois selecionar o destino das contribuições. Manter a visão explícita por tipo de estorno e o comportamento dos intervalos customizados nos contratos legados. Os buckets da série temporal continuam fechando com o total do mesmo relatório. O orçamento sempre solicita um mês sem os filtros do Dashboard.

### Cobertura e atualização

Considerar todas as fontes relevantes de conta/cartão do titular, inclusive fontes esperadas sem lançamentos. Privilegiar os fatos observados no mês. Produtos de saldo, posição, indexação textual e simples existência de limite não certificam consumo. Em mês corrente, indicar até quando se conhece a leitura. Distinguir data do movimento, última importação, última tentativa e atualização do provedor. Datas secundárias ficam em Detalhes.

| Evidência do mês | Resposta |
| --- | --- |
| Fontes aplicáveis integralmente conhecidas para o intervalo observado, por exemplo apenas livro manual lido com sucesso | COMPLETE, gasto numérico, inclusive 0 se nada elegível. Fonte manual identificada. Uma transação USD conhecida pode coexistir com COMPLETE |
| Há fatos locais ou uma parte verificável das fontes/janelas. Outra parte é incerta, incompleta ou falhou | PARTIAL, gasto apurado sobre a parte conhecida e um qualificador visível. Restante e percentual se referem ao mesmo montante parcial. Informar lacunas em Detalhes |
| Nenhum fato ou fonte com alcance comprovado para o período | UNKNOWN, gasto/restante/percentual/faixa nulos, inclusive na presença de limite. Ausência de conta/fonte não prova gasto zero |
| Falha de leitura local do consumo | Estado de erro recuperável. Carregar configuração separadamente; não publicar soma corrompida. Em falha externa, manter a evidência local com a data e a situação que lhe correspondem |

Ler por serviço de aplicação em lote as evidências de TRANSACTIONS e de cartão relevantes, com estado e momento reais. Só preencher intervalo confirmado quando a fonte o fornece. Novembro com última importação bem-sucedida em dezembro mas sem janela comprovada continua parcial ou desconhecido. Para atualização usar CURRENT/POSSIBLY_OUTDATED/UNKNOWN segundo a política das fontes relevantes, separadamente da completude, e NOT_APPLICABLE para livro exclusivamente manual. A data da tentativa que falhou nunca substitui a última conclusão.

## Matriz executável dos fixtures de apuração

Cada linha abaixo é uma expectativa sintética dos testes de T004–T006. Valores
em BRL, salvo indicação da moeda original; a data é a competência do fato.

| Caso | Fatos | Resultado esperado |
| --- | --- | --- |
| Estorno entre meses | outubro: compra 100 na Categoria A; novembro: estorno vinculado 30 e despesa 50 na Categoria B | outubro 100 em A; novembro total 20, com +50 e −30 atribuídos a B e origem do abatimento em A |
| Teto da compra | compra 100; créditos vinculados 80 e 50 | 80 aplicados, 20 aplicados e 30 excedentes; nenhum excedente circula para outra categoria |
| Saldo líquido | Categoria A: compra 100 e abatimento 80 (saldo 20); Categoria B: compra 50; crédito 30 de outra categoria sem saldo | o crédito de 30 vai primeiro a B (maior saldo líquido), não a A; A fica 20 e B 20 |
| Teto do período | compra de outubro 100; estorno vinculado 100 em novembro; única despesa de novembro 50 em outra categoria | bruto 50, redução 100, corte de 50 na maior redução; linha truncada e total 0 |
| Desempate do teto | duas reduções vinculadas 100 e 50 contra bruto 50 | corta primeiro a maior; com duas reduções iguais de 100, o desempate por data/ID é estável |
| Elegibilidade | débito e compra POSTED/RECONCILED; receita; pagamento de fatura; transferência própria; aporte/resgate; PENDING; SOURCE_REMOVED; moeda não-BRL; estorno sem vínculo | somente débito/compra e crédito vinculado entram; os demais viram exclusão com motivo próprio, uma vez por origem |
| Pagamento de fatura | pagamento de dezembro sem categoria e pagamento com categoria efetiva própria | aparece em “Sem categoria” ou na categoria do pagamento, nunca na categoria da compra |
| Cobertura | livro manual completo; duas fontes importadas com uma falha; mês sem fonte comprovada | COMPLETE com zero conhecido; PARTIAL com o observado e lacuna; UNKNOWN sem métricas, preservando o limite |
