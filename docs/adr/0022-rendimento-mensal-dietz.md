# ADR-0022 — Rendimento mensal pelo Dietz modificado

**Status:** aceito · **Data:** 07/12/2026 · **Fase:** F17 (021-rendimento-investimentos)

## Contexto

O Delta já importa posições, movimentos, proventos e snapshots patrimoniais. Faltava
responder à pergunta principal da fase 4: quanto a carteira rendeu no mês e de onde
veio o resultado. As fontes disponíveis têm granularidades diferentes:

- o snapshot patrimonial é datado e imutável, mas pode faltar em um mês, não conter
  item de investimento ou registrar uma posição excluída;
- a posição atual é a única observação do mês em curso;
- movimentos de principal (`BUY`, `SELL`, `AMORTIZATION`) têm data individual;
- o livro de proventos é resolvido por leitura e pode conter itens sem posição;
- a moeda estrangeira não pode entrar silenciosamente no consolidado BRL.

O cálculo precisa preservar sinais, distinguir zero conhecido de valor ausente e ser
reproduzível a partir dos fatos armazenados, sem cotações externas nem preenchimento
retroativo.

## Decisão

### Fin de dia e intervalo

- O mês civil usa `America/Sao_Paulo`. Para um mês fechado, `B` é o último dia do mês
  anterior e `E` o último dia do mês consultado. No mês em curso, `E` é hoje.
- Fluxos e proventos entram no intervalo **(B, E]**. Um fluxo no dia `d` é tratado no
  fim do dia; seu peso é `(E − d) / (E − B)` em dias civis. O fluxo do último dia tem
  peso zero.
- Uma prévia intramês pode usar `B` igual à data da primeira captura do mês corrente.
  Nesse caso o intervalo efetivo é explícito e a linha é `PARTIAL` com
  `PARTIAL_PERIOD`.

### Componentes e taxa

- `netApplied = Σ F`, com `BUY` positivo e `SELL`/`AMORTIZATION` negativos. O valor é
  `netAmount` com fallback para `amount`.
- `appreciation = endValue − startValue − netApplied`.
- `gain = appreciation + income`.
- `weightedCapital = startValue + Σ (peso × F)`.
- `rate = 100 × gain / weightedCapital`, somente com `startValue > 0` e
  `weightedCapital > 0`.

### Unidade, precisão e arredondamento

- Taxa, referência e diferença são **pontos percentuais** em string decimal.
- Precisão intermediária `DECIMAL128`; arredondamento final `HALF_EVEN`.
- Taxa exposta com seis casas (`0.800000`); valores monetários com duas casas.
- `differencePp = rate − reference`, positivo quando o rendimento supera a referência.

### Zero versus indisponível

- `rate = null` significa **indisponível**; `rate = 0.000000` significa **zero
  conhecido**. Somente `null` interrompe o acumulado; zero participa como fator 1,00.
- Base inicial zero ou capital ponderado não positivo preserva o ganho em reais, mas
  produz `rate = null` e o motivo `INVALID_RATE_BASE`. A tela não exibe `0,00%`.
- Um fechamento sem item de investimento não comprova carteira zerada. A ausência de
  evidência é `NO_OPENING_VALUE`/`MISSING_SNAPSHOT`, nunca zero.

### Acumulado

- `accumulated = 100 × (Π(1 + rate/100) − 1)` nos meses do intervalo calculável, do
  `from` efetivo até `to`.
- `from` omitido usa o primeiro mês calculável dentro da janela máxima de 36 meses; sem
  mês calculável, retorna o mês escolhido com sua cobertura.
- Uma lacuna fica explícita na série e interrompe o acumulado. A composição não
  arredonda cada mês antes de multiplicar.

### Limites e cobertura

- A série aceita no máximo **36 meses** por requisição; intervalo maior é rejeitado com
  `VALIDATION_FAILED` (422).
- Motivos estáveis: `NO_OPENING_VALUE`, `MISSING_SNAPSHOT`, `PARTIAL_PERIOD`,
  `POSITION_UNAVAILABLE`, `FOREIGN_CURRENCY`, `INCOMPLETE_FLOWS`,
  `CLASS_UNATTRIBUTED`, `STALE_POSITION` e `INVALID_RATE_BASE`. Motivos aplicáveis podem
  coexistir.
- `STALE_POSITION` usa a referência antiga da posição: o item de snapshot marcado
  `stale` na captura, ou a observação corrente com referência anterior ao limiar do
  produto (30 dias, o mesmo usado pelo resumo patrimonial). O valor continua visível,
  mas a linha é `PARTIAL` e não é tratada como observação atual.
- Posições comparáveis são as presentes nos dois limites ou com entrada/saída
  documentada por `BUY`, `SELL` ou `AMORTIZATION`. Desaparecimento sem documento não
  vira desvalorização.

### Moedas

- O consolidado é BRL. Posições e proventos em outra moeda são excluídos dos totais,
  com `FOREIGN_CURRENCY`, e não contaminam a soma em reais.
- A moeda permanece no livro de proventos interno para que a deduplicação só compare
  valores na mesma moeda. Um juro estrangeiro não suprime um crédito BRL de mesmo
  valor.
- Não há conversão cambial inferida.

### Acumulado e proventos

- `income` usa o mesmo livro resolvido da aba Proventos, restrito a BRL, credores
  `POSTED`/`RECONCILED` de conta marcada, categorias de rendimento, itens manuais e
  `INTEREST` da instituição. O mesmo pagamento aparece uma única vez.
- Em filtro de classe, crédito BRL sem posição identificada é excluído e a linha
  recebe `CLASS_UNATTRIBUTED`.

## Alternativas consideradas

1. **Retorno simples `end/start − 1`.** Fácil, mas uma compra no meio do mês parece
   rendimento. Rejeitada.
2. **Dietz original (peso 0,5 para todos os fluxos).** Menos precisa em aportes
   concentrados no início ou no fim. Rejeitada em favor do peso por dias civis.
3. **Reconstruir posições retroativamente.** Exigiria dados que o provedor não garante
   e violaria a imutabilidade dos snapshots. Rejeitada.
4. **Converter moeda estrangeira por cotação externa.** Introduziria dependência e
   precisão não auditável. Rejeitada.
5. **Preencher mês ausente com zero.** Transformaria falha de cobertura em perda ou
   ganho fictício. Rejeitada.

## Consequências

- O primeiro mês fechado exige dois snapshots consecutivos. Instalações novas veem
  `UNAVAILABLE` até a segunda captura; a UI explica o motivo.
- A captura passa a registrar posições encerradas e indisponíveis como itens excluídos,
  preservando a evidência sem alterar totais patrimoniais.
- Consultas usam uma leitura de fechamentos, uma de fluxos, uma do livro de proventos e
  uma das posições atuais, independentemente do tamanho da série.
- A preferência pessoal exige uma tabela cifrada adicional, incluída em exportação,
  exclusão e rotação de chaves.
- O cálculo é determinístico e coberto por vetores unitários e por integração com
  PostgreSQL real.
