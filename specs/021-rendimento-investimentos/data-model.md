# Modelo de dados — Rendimento dos investimentos

## Preferência persistida

Uma linha em `investment_preference` por titular que salvou a comparação. A migração aditiva proposta é `V038__investment_reference_rate.sql`, sujeita à ordem de merge. Instalações existentes começam sem referência e sem backfill.

| Campo | Regra |
| --- | --- |
| id | UUID estável, chave primária e identificador do registro para AAD |
| user_id | UUID obrigatório, FK app_user(id), único, obtido da sessão |
| reference_label_enc | bytea obrigatório; texto livre após trim, de 1 a 80 caracteres |
| reference_monthly_rate_enc | bytea obrigatório; decimal finito em pontos percentuais, até 6 casas, maior ou igual a −100 |
| updated_at | instante obrigatório, compatível com o catálogo de rotação |

Upsert atômico por titular mantém o UUID da linha vencedora. Escritas concorrentes precisam cifrar com o ID efetivamente persistido. Uma regravação substitui ambos os campos juntos. AES-GCM com CryptoContext(titular, tabela, coluna lógica, id). A exportação autorizada lê os dois campos e a exclusão pessoal remove a linha antes do tombstone do titular. A rotação registra os dois campos cifrados.

## Observações e movimentos lidos

| Fonte | Identidade e recorte |
| --- | --- |
| Fechamento | Titular, data civil e itens INVESTMENT. Usar classe gravada à época, posição, moeda, valor decifrado, disponibilidade e exclusão. Um snapshot de conta sem evidência sobre posições não comprova uma carteira zerada. |
| Posição corrente | Titular, posição e classe conforme InvestmentClassification, saldo em BRL e cobertura na data da leitura. Dinheiro em BANK e itens manuais de patrimônio ficam fora. |
| Fluxo de ativo | Titular, posição, data e valor com sinal econômico. BUY positivo, SELL e AMORTIZATION de principal negativos. Excluir removidos. Entradas de ativos novos e saídas liquidadas devem ficar no mês do movimento. |
| Provento pago | Item do livro resolvido na data de pagamento, com moeda e identificação de ativo quando disponível. Crédito bancário elegível: conta marcada como investimento, categoria de rendimentos e status `POSTED` ou `RECONCILED`, com ou sem vínculo a posição. Crédito BRL sem vínculo entra no consolidado BRL e recebe `CLASS_UNATTRIBUTED`. |
| Sugestão | Resultado derivado da interseção entre conexões do titular com escopo de investimento verificado (`ProviderInvestmentSync.scope = AVAILABLE` e `resourceCount > 0`), ausência de conta marcada naquela conexão e contas BANK importadas e ativas da mesma conexão. `products` não é prova de cobertura; `UNKNOWN`, `ERROR`, `NOT_SHARED` e `PENDING_AUTHORIZATION` não geram sugestão. Uma sugestão some na leitura após a confirmação. |

## Cálculo do período

Sejam B o dia da avaliação inicial e E o da avaliação final. Para o mês fechado, B é o último dia do mês anterior e E o último dia do mês consultado. No mês corrente, E é hoje em America/Sao_Paulo. Um primeiro snapshot intramês pode servir de B apenas para a prévia “desde B” do mês corrente. Somar fluxos e proventos no intervalo **(B, E]**. Para a linha civil sem base, informar os componentes observáveis do mês, mesmo que as métricas derivadas sejam nulas.

1. Para um fluxo assinado F no dia d, adotar fim do dia como instante do fluxo. O peso é (E − d)/(E − B), em dias civis. Um fluxo no último dia tem peso zero. Uma prévia com B = E carece de duração para taxa.
2. netApplied = soma(F). appreciation = endValue − startValue − netApplied. gain = appreciation + income. Os valores negativos representam perda, retirada líquida ou desvalorização conforme o campo.
3. Capital ponderado = startValue + soma(peso × F). Calcular a taxa apenas com base inicial positiva, capital ponderado positivo e operandos comparáveis. rate = 100 × gain / capital ponderado.
4. `rate = null` significa taxa indisponível; `rate = 0.000000` significa zero conhecido. Apenas `null` interrompe o acumulado. Zero participa da composição como fator 1,00. Base inicial zero ou capital ponderado não positivo preserva o ganho em reais, mas produz `rate = null` e `INVALID_RATE_BASE`.
5. accumulated = 100 × (produto(1 + rate/100) − 1) nos meses do intervalo calculável, do `from` efetivo até `to`. O `from` efetivo é o mês solicitado ou, quando omitido, o primeiro mês calculável dentro da janela máxima de 36 meses. Calcular no servidor com precisão decimal antes do arredondamento de saída. Um mês com `rate = null` interrompe a composição; um mês com `rate = 0.000000` participa como fator 1,00. Uma lacuna não pode desaparecer da multiplicação.
6. `differencePp = rate − reference`, em pontos percentuais, com seis casas e HALF_EVEN. É `null` quando `rate` ou `reference` for `null`. Valor positivo indica rendimento acima da referência.
7. Usar Money/BigDecimal, precisão intermediária DECIMAL128 e HALF_EVEN na apresentação. Contrato monetário com duas casas e taxas com até seis casas. A diferença em pontos percentuais sai do servidor.
8. A série mensal aceita no máximo 36 meses por requisição. Um intervalo maior é rejeitado com `VALIDATION_FAILED`.

## Cobertura e valores ausentes

| Situação | Efeito observável |
| --- | --- |
| Limites e movimentos conhecidos, inclusive saldo final comprovadamente zero | COMPLETE. Base inicial zero conhecida preserva o ganho em reais e produz `rate = null` com motivo `INVALID_RATE_BASE`; não exibir `0,00%`. |
| Primeiro mês sem qualquer base inicial observada | UNAVAILABLE. startValue, apreciação, ganho e taxa nulos. Proventos, fluxos ou saldo final conhecidos continuam disponíveis. |
| Fechamento intermediário faltante, fonte incompleta, item indisponível ou moeda estrangeira | PARTIAL, com motivo. Exibir a parte calculável em BRL. Sem limites comparáveis, valorização, ganho e taxa são nulos. |
| Mês corrente com fechamento anterior conhecido | Apurar “até hoje”. O corte antecipado é explícito e independente de problemas nas fontes. Base intramês alternativa é PARTIAL com as datas observadas. |
| Posição desaparecida, reclassificada ou sem valor | Para o recorte atingido, comparar apenas os ativos identificáveis nos dois limites ou com entrada/saída documentada. Manter componentes conhecidos. Se fluxo ou provento não puder compor a mesma base, conservar as parcelas informativas e omitir o ganho/taxa incompatíveis. Reclassificação interna não modifica o total da carteira. |
| Intervalo composto | Taxas mensais presentes permitem composição, marcada parcial se qualquer mês for parcial ou observado só em parte. Mês com `rate = null` interrompe o acumulado do intervalo (valor nulo e motivo). Mês com `rate = 0.000000` não interrompe. |

### Motivos de cobertura

| Código | Gatilho | Efeito observável |
| --- | --- | --- |
| NO_OPENING_VALUE | Sem valor de abertura observado. | startValue, apreciação, ganho e taxa nulos; proventos, fluxos e saldo final conhecidos permanecem. |
| MISSING_SNAPSHOT | Fechamento ausente para mês fechado ou intermediário. | PARTIAL; comparar apenas posições BRL comparáveis; derivados nulos sem limites comparáveis. |
| PARTIAL_PERIOD | Prévia intramês ou intervalo não completo. | PARTIAL; taxa só com duração maior que zero; datas efetivas explícitas. |
| POSITION_UNAVAILABLE | Posição presente em um limite sem valor. | Excluir do comparável; manter componentes conhecidos; ganho/taxa nulos se a exclusão impedir a base. |
| FOREIGN_CURRENCY | Posição em moeda diferente de BRL. | Excluir dos totais BRL; PARTIAL com motivo. |
| INCOMPLETE_FLOWS | Fluxo sem data/valor ou fonte incompleta. | Incluir fluxos conhecidos; PARTIAL; ganho/taxa nulos se o fluxo não puder ser alocado ao período. |
| CLASS_UNATTRIBUTED | Crédito BRL sem posição/classe. | Incluir no total da carteira e em `income`; em filtro de classe, excluir e retornar PARTIAL com o motivo. |
| STALE_POSITION | Item de snapshot com `stale = true`, ou observação corrente mais antiga que o limiar definido no ADR 0022 (proposta: 48 h). | Usar o valor com PARTIAL e o motivo; não tratar como observação atual. |
| INVALID_RATE_BASE | Base inicial zero/negativa ou capital ponderado menor ou igual a zero. | Ganho em reais preservado; rate, differencePp e acumulado nulos; qualidade COMPLETE se os demais componentes forem conhecidos, senão PARTIAL. |

Para uma prévia desde B intramês, a comparação com Proventos usa as datas efetivamente observadas. A tabela e o gráfico identificam o intervalo para não sugerir que o valor cobre o mês inteiro.
