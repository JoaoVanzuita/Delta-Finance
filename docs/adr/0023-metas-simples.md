# ADR 0023 — Metas com fonte exclusiva e transição das alocações

**Status:** Aceita · **Data:** 2026-12-07 · **Feature:** F20 (`022-metas-simples`)

## Contexto

O modelo anterior de metas permitia alocações percentuais ou fixas em contas,
posições, itens patrimoniais manuais e patrimônio líquido. O progresso de uma meta
dependia das reservas de outras metas do mesmo titular, o que tornava o valor
difícil de explicar, exigia capacidade compartilhada e impedia a mesma fonte de
ser acompanhada por duas metas. O detalhe ainda gravava um snapshot diário durante
o `GET`, misturando leitura com escrita e criando milhares de linhas por titular.

A F20 substitui esse modelo por uma fonte exclusiva: uma conta de saldo, uma
posição de investimento ou uma quantia manual. A publicação em bases já populadas
precisa preservar nome, alvo, prazo, estado e o valor apurado de cada meta.

## Decisão

1. `financial_goal` passa a ter `source_type`, `source_id`, `manual_amount_enc`,
   `source_since`, `frozen_amount_enc`, `frozen_at`,
   `migration_notice_reason` e `migration_notice_ack_at`. As colunas e tabelas
   antigas permanecem para exportação durante a transição.
2. A fonte externa é única por titular, garantida por índice único parcial em
   `(user_id, source_type, source_id)`, inclusive para metas arquivadas. Conta e
   posição são revalidadas no serviço a cada associação; recurso alheio responde
   404 e fonte própria inelegível responde 422.
3. O progresso de conta/posição usa a totalidade do saldo observado; o guardado é
   `max(saldo, 0)`, com indicação de saldo negativo. A meta manual usa a quantia
   informada. Zero conhecido, desatualizado e indisponível são estados distintos.
4. A série mensal usa os snapshots patrimoniais existentes: última captura do mês
   fechado e item exato da fonte. Lacunas não são preenchidas com valores de
   outros meses e não há reconstrução retroativa após troca de fonte.
5. `V039` aplica a expansão com restrições `NOT VALID`. A conversão roda por
   titular, lê estritamente os valores legados, avalia todas as metas antes de
   gravar, vincula apenas a alocação única de razão 1 elegível mais antiga e
   converte as demais para manual com motivo. Só depois de zero pendências as
   restrições são validadas e a instância pode receber tráfego.
6. A confirmação do aviso de conversão é uma ação própria, idempotente e
   independente de `CHANGED` e do estado da meta.

## Alternativas consideradas

- **Manter alocações e apenas melhorar a tela:** não resolveria a ambiguidade do
  valor nem a dupla contagem de saldo; exigiria manter a checagem de capacidade.
- **Copiar ciphertext do legado em SQL puro:** inviável, porque o AAD inclui
  tabela, campo, titular e registro. A conversão precisa das chaves no processo da
  aplicação e recifra no contexto de destino.
- **Usar o snapshot diário mais recente para toda meta viva:** perderia alterações
  feitas entre a última abertura e o corte. O conversor avalia a regra antiga no
  corte consistente e usa o diário apenas para metas já congeladas.
- **Criar série própria para valores manuais:** fora do escopo acordado; o manual
  é uma informação pessoal sem histórico patrimonial mensal.

## Consequências

- Duas metas não podem mais repartir a mesma conta; a segunda recebe conflito e
  deve escolher outra fonte.
- O progresso de uma meta deixa de depender da ordem de criação de outras metas.
- O `GET` de meta passa a ser somente leitura; o histórico diário deixa de crescer.
- Bases populadas exigem backup, parada de escritores e execução do conversor. A
  restauração de backup é o rollback seguro; novas escritas após o corte exigem
  política explícita de reconciliação.
- `goal_allocation` e `goal_progress_snapshot` continuam exportáveis e excluíveis.
  A remoção física exige migração posterior e comprovação da exportação do legado.
- A cobertura de testes inclui migração em base vazia e populada, paridade de
  cálculo legado, exclusividade concorrente, isolamento entre titulares, série
  mensal, acessibilidade e máscara de valores.
