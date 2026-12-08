# Evidência — depois da F17

**Data:** 07/12/2026 · **Feature:** 021-rendimento-investimentos

Comparação com [antes.md](antes.md). Dados sintéticos; nenhum valor de usuário real.

## O que mudou na jornada

| Antes | Depois |
| --- | --- |
| `/investments` abria em Resumo | `/investments` abre em **Rendimento**, com `?tab=` preservado |
| Sem seletor de mês em Investimentos | `MonthStepper` com `?month=` compartilhado com Patrimônio |
| Sem taxa mensal | Ganho, taxa (duas casas), referência e diferença em p.p. na primeira dobra |
| Resultado só por posição | Decomposição mensal: aplicado líquido, proventos, valorização, ganho e acumulado |
| Sem série de rendimento | Barras mensais com tabela acessível equivalente e cobertura por motivo |
| Sem referência pessoal | Formulário “Sua referência mensal” com rótulo e taxa; persiste cifrado |
| Sem sugestão de conta | Pergunta contextual por conexão, com candidatas e confirmação explícita |
| Cobertura só no Resumo | Cobertura e frescor por conexão também na aba Rendimento |

## Passos verificados

1. Abrir `/investments`: a aba **Rendimento** mostra o resumo do mês, a taxa e a
   decomposição. Em novembro, o exemplo de R$ 50.000 com R$ 400 de proventos mostra
   ganho de R$ 400,00 e taxa de 0,80%.
2. Alterar o mês pelo teclado ou pelo diálogo: `?month=` muda, a URL é recarregável e
   Patrimônio preserva o mês.
3. Selecionar uma classe: valores, barras, tabela e acumulado passam a representar o
   mesmo recorte. Classe sem posição produz cobertura, não zero.
4. Salvar “Cofrinho” e 0,80%: a tabela e o gráfico mostram a referência e a diferença de
   0,00 p.p.; com 1,00%, a diferença passa a −0,20 p.p.
5. Confirmar uma conta sugerida: a pergunta desaparece da conexão; as opções continuam
   disponíveis em caso de falha e a desmarcação em Contas traz a sugestão de volta.
6. Ativar a máscara: resumo, barras, tabela e descrições acessíveis ocultam os valores.
7. Ler a série longa: 36 meses, 14 consultas e 18 ms no ambiente de teste; 37 meses
   retornam 422.

## Critérios de sucesso

- **SC-001** ✓ Investimentos abre com ganho e taxa do mês, ou o motivo da
  indisponibilidade. O caso de 50.000/400 fecha em 0,80% (`InvestmentReturnIT`).
- **SC-002** ✓ `gain − appreciation = income` ao centavo em cada mês verificável; a soma
  de proventos coincide com a aba Proventos no mesmo recorte BRL
  (`InvestmentReturnIncomeIT`: 52,00 nas duas leituras).
- **SC-003** ✓ Aporte, resgate total, base zero, moeda estrangeira e lacuna distinguem
  movimentação de rendimento e mostram a cobertura (`InvestmentReturnIT` e
  `InvestmentReturnSection.test.tsx`).
- **SC-004** ✓ 0,80% de novembro e o acumulado composto aparecem no gráfico e na tabela,
  com máscara respeitada.
- **SC-005** ✓ Uma confirmação remove a sugestão da conexão; duas sessões independentes
  não cruzam sugestões, preferências nem alterações (`InvestmentPerimeterSuggestionIT`,
  `InvestmentPreferenceIT`).

## Requisitos funcionais

| FR | Situação | Evidência principal |
| --- | --- | --- |
| FR-001 | ✓ | aba padrão, `month`, navegação e Aportes preservado |
| FR-002 | ✓ | cálculo e vetores de aporte/resgate |
| FR-003 | ✓ | Dietz, zero conhecido e indisponível |
| FR-004 | ✓ | adapter de snapshots, cobertura e frescor |
| FR-005 | ✓ | paridade BRL com Proventos e filtro de classe |
| FR-006 | ✓ | barras, tabela, acumulado e drawer da posição |
| FR-007 | ✓ | preferência cifrada e diferença |
| FR-008 | ✓ | sugestão por cobertura verificada e confirmação |
| FR-009 | ✓ | exportação, exclusão, rotação e auditoria sanitizada |
| FR-010 | ✓ | teclado, tabela acessível, máscara e breakpoints |

## Artefatos

- ADR: `docs/adr/0022-rendimento-mensal-dietz.md`.
- Contrato: `specs/001-finance/contracts/openapi.yaml` e `client/src/lib/api/schema.d.ts`.
- Migração: `server/src/main/resources/db/migration/V038__investment_reference_rate.sql`.
- Evidência de antes: `evidence/antes.md`.
- Gates e medições: `evidence/verificacao.md`.
- Screenshots do e2e: `evidence/rendimento-320.png`, `rendimento-375.png`,
  `rendimento-768.png`, `rendimento-1280.png`, além de `proventos-375/768/1280.png`,
  com dados sintéticos e sem valores reais.
