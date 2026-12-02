# Checklist de qualidade da especificação — F06

**Finalidade** · Verificar se os requisitos de orçamento mensal estão prontos para planejamento.
**Revisão** · 28/11/2026 · [Especificação](../spec.md)

## Qualidade do conteúdo

- [x] O escopo descreve comportamentos observáveis, sem prescrever implementação.
- [x] As histórias identificam necessidades e resultados para a pessoa que acompanha os gastos.
- [x] Os fluxos, exemplos em reais e estados podem ser revisados por leitores de produto.
- [x] As seções obrigatórias do modelo estão preenchidas.

## Completude dos requisitos

- [x] As decisões de produto estão explícitas e não há perguntas bloqueantes.
- [x] Os requisitos admitem verificação objetiva, inclusive nas fronteiras de 80% e 100%.
- [x] Os critérios de sucesso definem medidas ou resultados esperados.
- [x] As medidas de sucesso independem da tecnologia escolhida.
- [x] Cada história inclui cenários de aceitação independentes.
- [x] Os casos de borda cobrem ausência de configuração, exclusões, estornos, parcelamento, falha e mudança de mês.
- [x] O MVP e suas exclusões estão delimitados.
- [x] As premissas e dependências distinguem a nova configuração das capacidades existentes, com busca datada e reproduzível.

## Prontidão da feature para planejamento

- [x] Cada requisito possui um resultado verificável nos cenários, na tabela de bordas ou nas condições de aceite do próprio requisito.
- [x] As histórias cobrem configuração, consulta de consumo, composição, exclusões e histórico.
- [x] Os critérios de sucesso permitem aferir os resultados financeiros e de uso descritos nas histórias.
- [x] As referências ao código registram a investigação do produto atual. A especificação deixa o desenho técnico para o planejamento.

## Notas da revisão

- FR-003 a FR-009 e SC-002 explicitam a conciliação até o centavo, inclusive quando parte de um estorno afeta outra categoria.
- FR-012 a FR-015 definem critérios de presença, ausência, unicidade e acessibilidade para verificação na implementação.
- Os itens assinalados avaliam a qualidade da especificação. Os testes de produto e de usabilidade descritos são critérios para a entrega da F06.
