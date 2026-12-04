# Checklist de qualidade da especificação — F07

**Propósito** · Verificar se as histórias e os critérios permitem planejar e avaliar a F07.
**Data** · 2026-12-02
**Feature** · [Lançamentos recorrentes e compromissos previstos](../spec.md)

## Qualidade do conteúdo

- [x] A especificação descreve comportamento de produto sem prescrever arquitetura, linguagem ou contratos de implementação.
- [x] As histórias partem de decisões do titular com benefício financeiro identificável.
- [x] A comparação entre previsão e extrato pode ser entendida por quem usa o produto.
- [x] Todas as seções obrigatórias do modelo estão preenchidas.

## Completude dos requisitos

- [x] As escolhas em aberto têm premissas explícitas, sem marcadores de esclarecimento.
- [x] Os requisitos têm condições e efeitos observáveis, inclusive para cancelamento, concorrência e correção do vínculo.
- [x] Os critérios de sucesso têm metas mensuráveis.
- [x] Os resultados podem ser avaliados independentemente da tecnologia.
- [x] Cada história tem cenários de aceitação e teste independente.
- [x] Os casos de fronteira incluem calendário, meses distintos, dados parciais e perda de elegibilidade.
- [x] O escopo define três frequências, previsão por regra e confirmação pelo titular.
- [x] Dependências, premissas e verificação de reuso na F00 e no código atual estão documentadas.

## Prontidão da feature

- [x] Os requisitos funcionais têm critérios de aceitação, inclusive as 14 regras de texto e acessibilidade.
- [x] Os cenários cobrem cadastro, gestão da regra, revisão, confirmação, rejeição da sugestão e associação manual.
- [x] Os critérios de sucesso medem o resultado das histórias e a preservação das invariantes financeiras.
- [x] As referências de código fundamentam a análise de reuso sem determinar o desenho da solução.

## Notas da revisão

Na história 2, “Despesas ainda previstas · R$ 1.200 → R$ 200” retira o aluguel pelo valor previsto de R$ 1.000. Os R$ 980 já efetivados têm data própria e continuam contabilizados uma única vez. O cenário de virada de mês verifica que a decisão respeita o período de cada registro.

Os 16 itens avaliam a qualidade da especificação. Os cenários de produto, a avaliação de uso e os testes de presença e ausência são critérios para a implementação.
