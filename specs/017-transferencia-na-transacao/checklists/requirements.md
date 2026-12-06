# Checklist de qualidade — Transferência na transação

Validado em 06/12/2026 contra a [especificação](../spec.md).

## Qualidade do conteúdo

- [x] A especificação descreve o comportamento observável em linguagem de produto.
- [x] Cada história identifica um benefício para o titular.
- [x] Os cenários são compreensíveis sem conhecimento da arquitetura.
- [x] Cenários, requisitos, entidades, critérios de sucesso e premissas foram preenchidos.

## Completude dos requisitos

- [x] As decisões de escopo estão resolvidas e as premissas estão explícitas.
- [x] Os requisitos têm condições observáveis de entrada e saída.
- [x] Os critérios de sucesso têm resultados mensuráveis.
- [x] A verificação dos resultados independe da tecnologia escolhida.
- [x] Cada história contém cenários de aceitação.
- [x] Os casos de borda incluem ambiguidade, rejeição, mudança material e disputa.
- [x] O limite entre reconhecimento, movimentação bancária e limpeza posterior está definido.
- [x] Dependências de totais, competência, recorrência e navegação foram identificadas.

## Prontidão

- [x] As jornadas exercitam FR-001 a FR-011, incluindo reversão, isolamento e suspensão da automação.
- [x] Há teste independente para cada história.
- [x] SC-001 a SC-005 permitem verificar o resultado a partir de importação, agenda, extrato e totais.
- [x] Tecnologia, contratos HTTP e desenho de persistência ficam no plano.

A validação avalia o texto da especificação. A execução dos cenários pertence à implementação.
