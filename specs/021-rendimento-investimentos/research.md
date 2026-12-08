# Pesquisa de planejamento — F17

## Como distinguir resgate, ausência e saldo zero?

`wealth/application/WealthSnapshotJob.java` captura no primeiro dia com data de referência no último dia do mês anterior. A captura manual registra a posição do dia. Em `WealthSnapshotService.investmentHistory`, os itens precisam ser incluídos e BRL, e pontos com total zero são descartados. O status global do snapshot também inclui contas e passivos que não participam da carteira.

**Decisão.** Consultar snapshots e seus itens em lote por titular, incluindo o fechamento anterior ao intervalo. Ler data, fonte, ID de posição, classe registrada, moeda, inclusão, motivo e valor. Montar uma projeção interna para F17. O leitor público de histórico pode conservar seu contrato. Uma porta em `investments/application` é implementada no módulo `wealth`, que já depende de investimentos. Isso evita criar o ciclo inverso. O valor atual vem das posições de `InvestmentQueryService`, com cobertura explícita. O saldo agregado do overview perderia a distinção entre zero e dado ausente.

`WealthService.addProviderInvestment` omite posições indisponíveis ou encerradas. A captura resolve metadados com posições ativas e pode ter apenas o motivo textual de exclusão em registros antigos. Preservar evidência de indisponibilidade, moeda e classe nas próximas capturas usando itens excluídos de investimento, respeitando os consumidores de Patrimônio. Para o legado, usar os fatos datados disponíveis, sem deduzir encerramento de uma simples ausência ou usar a situação de hoje como prova histórica. Uma venda integral documentada e um fechamento compatível permitem reconhecer zero. A comparação opera sobre posições com base comparável nos dois limites, admitindo aquisição ou liquidação comprovada durante o período. Assim, desaparecimento ou mudança de classe não vira desvalorização.

## Quais movimentos entram?

`investments/application/InvestmentContributionService.providerFlows` já lê BUY, SELL e AMORTIZATION, descarta removidos e filtra moeda pela posição. A data é transactionDate ou, em sua ausência, tradeDate. O valor vem de netAmount, com fallback para amount. INTEREST e taxas têm tratamento próprio. A tela de Aportes também agrega caixa, transferências e liquidações.

**Decisão.** Reaproveitar a normalização dos movimentos de ativos, conservando data individual para o peso Dietz e distinguindo amortização de principal de provento. Usar inclusive os movimentos de posições hoje encerradas. O total mensal pronto de Aportes perderia a data de cada aplicação e incluiria conceitos de caixa. Uma movimentação incompleta ou uma fonte sabidamente incompleta gera aviso de cobertura. Aplicar o mesmo sinal econômico uma única vez, sem adicionar taxas já presentes no líquido.

## Como fazer a soma fechar com Proventos?

`InvestmentIncomeAggregationService.ledger` resolve instituição, entradas manuais e créditos bancários sobre o histórico antes de recortar datas. `ResolvedIncomeLedger` admite um crédito sem investmentId. A origem bancária já exige BRL. A linha resolvida atual não carrega moeda e os juros da instituição podem pertencer a posição estrangeira.

**Decisão.** Preservar moeda/proveniência internamente e garantir recorte BRL comum ao total de Proventos e à F17. Comparar candidatos à deduplicação em moeda compatível para que um juro estrangeiro não suprima um crédito BRL. Manter a consulta de detalhes por posição na moeda de origem. Usar a convenção monetária do lançamento manual existente e verificar sua atribuição na leitura. Calcular o livro uma vez por consulta e depois agrupar. Crédito BRL sem posição conta na carteira e tem atribuição de classe desconhecida. A elegibilidade bancária exige conta marcada como investimento, categoria de rendimentos e status `POSTED` ou `RECONCILED`; vínculo a posição é opcional. Somar novamente INTEREST aos itens do livro duplicaria o mesmo fato.

## Como interpretar uma referência?

O plano pede uma taxa mensal informada pelo titular. A tela já usa pontos percentuais para formatar percentuais. Adotar decimal em pontos percentuais no contrato para taxa, referência e diferença. A diferença é `rate − reference`, com sinal; 0,80% contra 1,00% resulta em −0,20 p.p. Uma taxa de 0,80% é transmitida como `"0.800000"`. A composição usa a razão interna sem arredondamento mensal. A comparação usa a preferência vigente, inclusive para meses passados. No mês aberto, indicar que a referência é mensal e a observação vai até a data de corte. Uma série externa ou uma tabela temporal de preferências acrescentaria dados alheios à pergunta desta fase.

## Como localizar e confirmar a conta?

`InvestmentCoverageService` expõe por conexão o escopo e a contagem de recursos coletados. `AccountQueryService` lista as contas do titular e resolve as conexões pelos IDs locais. A regra usa esse serviço: `ProviderInvestmentScope.AVAILABLE` e `resourceCount > 0`, inclusive quando ainda não existe posição importada. `products` não é prova; `UNKNOWN`, `ERROR`, `NOT_SHARED` e `PENDING_AUTHORIZATION` não geram sugestão. A marcação usa o comando de Contas que já audita e permite desfazer. Nada precisa persistir a sugestão. Usar nomes de instituições como chave misturaria conexões distintas.

## Como encaixar a entrega no repositório?

- O Spec Kit usa numeração sequencial. A spec 020, a migração V037 e o ADR 0021 já pertencem a tags. Usar spec 021 e, no merge da implementação, confirmar os próximos números hoje livres, V038 e ADR 0022.
- `shared/crypto/KeyRotationJob` espera ID individual e usuário. A estrutura de `recurring_preference` em V034 permite usar ID estável e unicidade separada por usuário. Cifrar também o rótulo livre, que pode conter o nome da instituição.
- `app/section-layouts.tsx` já hospeda Patrimônio em /wealth. A página de investimentos tem uma segunda barra para resumo, posições, aportes e proventos. Unificar a navegação sobre essas rotas, preservar Aportes até F21 e reaproveitar o drawer que já contém os resultados por posição. O seletor de F09 e o contexto de visibilidade existem no cliente.
