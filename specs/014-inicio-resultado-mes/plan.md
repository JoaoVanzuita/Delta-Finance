# Plano de implementação · Início com o resultado do mês

**F10** · `014-inicio-resultado-mes` · **Branch do checkout** `feature/simplificacao-conveniencia` · **Data** 05/12/2026 · [Especificação](spec.md)

## Resumo

Recompor a página `/dashboard` em torno do resultado realizado. Reusar o seletor da F09, o resumo e as categorias do reporting, as faturas abertas da F19 e os totais de Transações da F08. A mudança de backend é localizada na série do endpoint existente e no reconhecimento de um grupo virtual ao filtrar totais. [Decisões e alternativas](research.md)

## Contexto técnico

| Área | Escolha |
| --- | --- |
| Cliente | React, TypeScript, React Router, TanStack Query e componentes de interface locais. Preservar formatação pt-BR, preferência de visibilidade por titular e tokens dos dois temas. |
| Servidor | Java/Spring, módulo reporting e projeção financeira existente. Valores decimais agregados no serviço, sobre entradas autorizadas. Armazenamento e esquema do banco existentes. |
| Interface | Contrato canônico em `specs/001-finance/contracts/openapi.yaml`, tipos gerados em `client/src/lib/api/schema.d.ts`. Entregar extensão aditiva da série e testar consumidores anteriores. [Contrato de leitura e navegação](contracts/inicio.md) |
| Verificação | Testes de integração com dados sintéticos, Vitest, Playwright, axe e verificação manual de teclado/leitor de tela. O início solicita uma série por janela. Medir o número de consultas no cenário de seis meses e confrontar com a linha de base do reporting. |
| Dependências | F09, F19 e F08 já presentes no checkout. A análise detalhada e o menu completo continuam sob as rotas existentes. |

## Verificação da constituição

| Portão | Como o desenho atende |
| --- | --- |
| I–II e XI · Integridade e autoridade do servidor | Reusar a projeção por mês, conta e categoria. Provar a igualdade com o resumo isolado e os totais da F08, incluindo estorno e pagamento de fatura. |
| III–IV, VI e XIV · Isolamento, privacidade e persistência | Reutilizar o titular autenticado do reporting. Somente os dois grupos virtuais públicos têm tratamento especial. Validar dois titulares, máscara, ausência de montantes em logs e uso de fixtures sintéticas. Sem persistência nova. |
| V, VII–X · Módulos, compatibilidade e dados do banco | Contrato primeiro. Isolar o comportamento novo pelo parâmetro optativo. Qualidade e reconexão vêm das fontes existentes. O desenho só lê dados. |
| XII–XV · UX, testes e evidência | Veredito em primeiro lugar, equivalente textual das barras, acesso por teclado e testes financeiros, de contrato e de interface. Registrar comparação de passos e capturas do produto durante a implementação. |

**Revisão pré e pós-desenho** · O contrato proposto, o modelo e o roteiro atendem aos portões de planejamento. A execução e as evidências de produto pertencem às tarefas da entrega.

## Estrutura do projeto

- `server/src/main/java/com/deltafinance/reporting/{api,application}/` recebe o modo mensal explícito. Reusar a montagem de entradas e a alocação por categoria de destino. Particionar fatos pela data de análise e reaproveitar metadados invariantes do recorte. Evitar repetir saldo, faturas, investimentos e pendências por ponto.
- `client/src/features/dashboard/pages/DashboardPage.tsx` coordena estado e consultas. Substituir o hero por `MonthResultCard`, acrescentar `MonthHistoryBars`, `CategorySpendList` e selo local. Montar resultado, posições secundárias, histórico, categorias e atenção. A análise detalhada passa a um modal amplo e a lista recente dá lugar ao link.
- `client/src/features/dashboard/api.ts` e `client/src/lib/query-keys.ts` distinguem a janela mensal da evolução antiga. “Ver análise” carrega as consultas da aba ativa. A página deve continuar útil com falha isolada da série, qualidade ou categorias.
- `client/src/components/layout/navigation.ts` recebe o rótulo “Início”. `client/src/features/transactions/` recebe o grupo virtual legível e o tratamento de lista vazia com total positivo.
- Os documentos desta entrega são [especificação](spec.md), [pesquisa](research.md), [modelo](data-model.md), [contrato](contracts/inicio.md), [roteiro de validação](quickstart.md) e [tarefas](tasks.md).

## Entrega incremental

1. **US1** · Início já responde à pergunta principal com os dados atuais. Preservar as posições atuais, as pendências e a fatura aberta.
2. **US2** · Expor e conectar a série mensal compatível com a projeção. Cada mês é verificável individualmente.
3. **US3** · Conectar categoria e mês a Transações, ajustar o grupo virtual, finalizar atenção e análise secundária. Validar a composição completa em todos os tamanhos e temas.

A extensão aditiva evita um endpoint novo e mantém os consumidores da série anterior. A F10 não requer migração de banco.

## Fase 0 · Pesquisa

Em [research.md](research.md): o resumo como autoridade, a série mensal explícita, a alocação por categoria de destino, a prova de vazio com no máximo uma entrada, a referência correta dos avisos e os controles já instalados pela F09.

## Fase 1 · Desenho e entregas

1. **Contrato e tipos.** Acrescentar `bucket=MONTH` optativo em `GET /dashboard/timeseries` e `expenseCoverage` opcional em `DashboardBucket`; regenerar `client/src/lib/api/schema.d.ts` ([contrato](contracts/inicio.md)).
2. **Série mensal.** Validar as combinações de `bucket`, `period` e datas; montar as entradas uma vez para a janela, particionar por mês e alocar cada mês com a mesma projeção do resumo. O caminho sem `bucket` permanece idêntico.
3. **Resultado do mês.** Substituir o hero por `MonthResultCard`, com veredito, Entrou, Saiu e Sobrou; acrescentar posições atuais e selo local. O vazio só é afirmado após a prova de uma entrada.
4. **Histórico e análise.** `MonthHistoryBars` consome a série mensal; a evolução, o donut e as distribuições passam a “Ver análise”. Cada barra troca o mês em uma ação.
5. **Categorias e conferência.** `CategorySpendList` ordena os gastos e leva a Transações com mês e categoria. Uma conta é reproduzida na URL; várias contas abrem o detalhe local identificado. O grupo de fatura sem detalhamento é público.
6. **Aceitação.** Testes de história, contrato, projeção, componente e navegador; [roteiro de validação](quickstart.md); medições antes e depois em `evidence/`.

## Riscos e tratamento

| Risco | Tratamento | Verificação |
| --- | --- | --- |
| A série de seis meses repetir a leitura completa do resumo | Uma montagem de entradas para a janela, partição por data de análise e metadados de qualidade compartilhados. | Medição de consultas e tempo contra a baseline do T001. |
| A barra de um mês divergir do resumo isolado | Mesma projeção, mesma alocação de destino e mesmo recorte de moeda. | IT comparando cada mês com `GET /dashboard/summary` ao centavo. |
| A prova de vazio acrescentar uma consulta em todo carregamento | Consultar no máximo uma entrada e somente quando o resumo for candidato a vazio. | Vitest da página e Playwright do mês vazio. |
| Link de categoria não reproduzir o recorte de várias contas | Uma conta vai na URL; várias contas abrem composição local com o alcance identificado. | Teste de componente e e2e. |
| A máscara revelar valores pela geometria ou pelo veredito | Veredito neutro, sem escala monetária nas barras e `MoneyText` em todo montante. | Vitest com máscara e axe. |
| A análise antiga quebrar ao introduzir `bucket` | `bucket` optativo; o caminho legado mantém granularidade e cálculo atuais. | `DashboardIT` e `DashboardPrimaryChart` existentes. |

## Fora de escopo

A unificação do selo e do menu cabe à F11; `summary.unconfirmedTransfers` e o aviso de resultado inflado ficam para depois; a página única de cartão é F12; ignorar, tags, rendimento e limpeza técnica são F15 a F18. A F10 não cria endpoint, tabela, migração Flyway ou alteração no Orçamento.

## Artefatos desta fase

[Especificação](spec.md), [pesquisa](research.md), [modelo](data-model.md), [contrato](contracts/inicio.md), [roteiro](quickstart.md) e [tarefas](tasks.md).
