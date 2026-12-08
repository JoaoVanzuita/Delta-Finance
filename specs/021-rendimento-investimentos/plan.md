# Plano de implementação — Rendimento dos investimentos

**F17 · 021-rendimento-investimentos · 07/12/2026** · Branch de trabalho `feature/simplificacao-conveniencia` · [Especificação](spec.md)

## Resumo

Entregar Rendimento como entrada de Investimentos. A leitura combina os dois valores da carteira com movimentos de principal datados e o livro de proventos já conciliado. Apenas a referência pessoal requer nova tabela. A confirmação da conta usa a operação de Contas existente. A primeira entrega utilizável é a US1, com ganho, taxa, qualidade, decomposição e navegação mensal.

## Contexto técnico

| Área | Escolha |
| --- | --- |
| Plataforma | Monólito modular Java 25, Spring Boot 4.1, PostgreSQL e Flyway. Cliente React 19, TypeScript, Vite e TanStack Query. Instalação web privada, desktop e mobile. |
| Financeiro | Money e BigDecimal no servidor. Separar fluxo de caixa, valor dos ativos e renda recebida. Usar data civil em America/Sao_Paulo, limites observados e pesos por dia. |
| Leituras | Buscar limites e itens em lote, indexar por data e posição, percorrer movimentos e livro resolvido uma vez por intervalo. Evitar chamar histórico, holdings completos ou ledger em um laço mensal. Verificar contagem de consultas e duração com série longa nos gates da F00. Limitar a série a 36 meses por requisição. |
| Persistência | Projeções calculadas na leitura. Preferência cifrada e única por usuário com migração aditiva V038, se disponível ao integrar. Sem serviço de cotações e sem preenchimento retroativo de snapshots. |
| Validação | JUnit, Testcontainers PostgreSQL, ArchUnit, Vitest, Testing Library, Playwright e axe. Os comandos e casos numéricos estão no [roteiro de validação](quickstart.md). |

## Constitution Check

Revisão de desenho antes da pesquisa e após a definição do modelo e dos contratos, conforme a [constituição](../../.specify/memory/constitution.md).

| Princípios | Decisão de desenho | Evidência a produzir |
| --- | --- | --- |
| I, II, XI | Servidor calcula ganho, taxa, diferença e acumulado com decimais. Compartilhar livro de proventos, excluir caixa e moedas incompatíveis. | Vetores de cálculo, resgate total, zero conhecido versus taxa indisponível, `differencePp = rate − reference`, paridade com Proventos e conciliação dos totais das telas já existentes. |
| III, IV, XIV | Usuário da sessão em todas as leituras, confirmação de conta pelo serviço existente, valores e rótulo cifrados, erros e auditoria sanitizados. | Dois titulares com conexões independentes, 404, CSRF, exportação, exclusão, rotação de chaves e auditoria sanitizada da preferência. |
| V–IX | Interface de leitura de snapshots em investments, implementação em wealth. Contrato antes do código, captura aditiva de evidência de cobertura, imutabilidade dos snapshots antigos. Usar dados locais. | ModuleBoundaryTest, upgrade e instalação vazia, regressão de consumidores de histórico, comportamento com fonte indisponível e elegibilidade da sugestão por `ProviderInvestmentScope.AVAILABLE` com recursos verificados, sem `products` como prova. |
| X, XII | Mostrar causa de cobertura, última tentativa, última sincronização bem-sucedida e frescor por conexão; pedir confirmação explícita; permitir desfazer em Contas; manter o mês e valores acessíveis e mascaráveis. | Confirmação repetida, URLs existentes, teclado, tabela equivalente, axe nos breakpoints do plano e cobertura/frescor visíveis na aba Rendimento. |
| XIII, XV | Testes financeiros e de privacidade por história, documentação e ADR reservado para a implementação. | Gates do repositório e evidência antes/depois na pasta da feature. |

O desenho atende aos princípios sem exceções. Os testes e gates de software fazem parte da implementação futura.

## Estrutura do projeto e sequência

1. **Contrato e convenções.** Integrar o [recorte de API](contracts/api.md) ao contrato único em `specs/001-finance/contracts/openapi.yaml`, regenerar os tipos e registrar a convenção Dietz e limites no próximo ADR livre. O [modelo](data-model.md) define unidade das taxas, arredondamento, sinais, zero versus indisponível, `differencePp`, janela máxima, cobertura e estados nulos.
2. **Fontes.** Em `server/src/main/java/com/deltafinance/wealth/`, adaptar leitura em lote e preservar sinais de cobertura nas capturas futuras sem alterar totais de patrimônio. Em `investments/application/`, extrair a leitura de movimentos do provedor e preparar um único recorte do livro de proventos em reais. Reusar as regras de deduplicação da E01. A [pesquisa](research.md) documenta os casos em que os agregados atuais perdem informação.
3. **US1.** `InvestmentReturnService` monta uma série mensal a partir das fontes e de uma função pura de cálculo. Publicar a leitura no módulo investimentos. No cliente, reunir a navegação em `client/src/app/section-layouts.tsx`, preservando /wealth, links de Aportes e acesso a alocação, histórico e cobertura. Rendimento abre por padrão em /investments, usa MonthStepper, filtro de classe, gráfico com tabela e componentes de privacidade. Mantém a cobertura e o frescor por conexão visíveis. Mostrar resumo de resultado do provedor e estimado no drawer da posição.
4. **US2.** Adicionar persistência cifrada, catálogo de exportação, exclusão e rotação. Integrar preferência ao cálculo e à tela com linha de referência, diferença em pontos percentuais e formulário. Invalidar a leitura após escrita. Validar concorrência no primeiro upsert, repetição e troca de chave.
5. **US3.** Em investimentos, cruzar a cobertura verificada (`ProviderInvestmentScope.AVAILABLE` com recursos) e as contas do titular por conexão; `products` não é prova. A sugestão aparece no contexto da carteira sem bloquear o acesso ao rendimento. Confirmar com o comando existente e atualizar as consultas afetadas. Preservar a gestão manual em Contas.
6. **Validação final.** Testar regressões de Proventos, Aportes e Patrimônio, isolamento, máscara em células, gráfico e textos acessíveis, atalhos e URL do mês. Registrar as medições da fase 4 e atualizar funcionalidades e telas. O [backlog](tasks.md) especifica a ordem de execução.

Artefatos de planejamento desta feature ficam em `specs/021-rendimento-investimentos/`. A remoção de Aportes e a descontinuação do seu endpoint pertencem à F21.
