# Plano de implementação — Metas simples

**F20 · 022-metas-simples · 07/12/2026** · Branch de trabalho `feature/simplificacao-conveniencia` · [Especificação](spec.md)

## Resumo

Simplificar o domínio de metas e a tela em Planejamento. Cada meta acompanha uma fonte exclusiva ou um valor manual. A parte crítica do release é o corte das regras antigas: o progresso de metas com múltiplas alocações depende das reservas de outras metas do mesmo titular. O plano prevê calcular o conjunto antes de convertê-lo. A US1 entrega o fluxo básico em base nova. A US3 é obrigatória antes de abrir uma instalação já populada.

## Contexto técnico

| Área | Decisão |
| --- | --- |
| Plataforma | Monólito Spring Boot e Java 25, PostgreSQL, JPA e Flyway. Cliente React 19, TypeScript, Vite e TanStack Query. Instalação privada por Docker Compose, desktop e mobile. |
| Domínio e serviços | Evoluir `goals`. Buscar por serviços de aplicação de `accounts`, `investments` e `wealth`. Para seleção inicial, reutilizar listagens existentes. Não chamar o provedor para ler uma meta. |
| Dinheiro e tempo | Money, BigDecimal e Clock no servidor. Valores em BRL, datas civis em America/Sao_Paulo. Cliente formata os resultados. |
| Consultas | Lista sem histórico ou escrita diária. Carregar saldos em lote por titular/tipo. No detalhe, uma busca de cabeçalhos dentro da retenção e uma de itens por lote. Medir consultas com 1 e 20 metas e com 1 e 24 meses para detectar crescimento por linha. |
| Persistência | V039 é a próxima versão livre após V038 de investimentos. Conferir a sequência no merge. Expansão de `financial_goal`, índice único parcial, conversão com o key ring e restrição final. Conservar o legado durante a janela de exportação. |
| Verificação | JUnit, PostgreSQL/Testcontainers, ArchUnit, Vitest, Testing Library, Playwright, axe e validação OpenAPI. [Roteiro de validação](quickstart.md) |

## Constitution Check

Revisão pré-pesquisa e pós-desenho segundo a [constituição](../../.specify/memory/constitution.md). O desenho atende aos princípios aplicáveis sem exigir emenda. Os gates abaixo pertencem à implementação futura.

| Princípios | Aplicação e prova prevista |
| --- | --- |
| I, II, XI | Uma fonte, exclusividade por titular, cálculo em decimais, zero distinguível de falha, comparações ao centavo e invariância de saldos, lançamentos e agregados após cada operação. |
| III, IV, XIV | Consultas e comandos escopados pela sessão. 404 entre titulares, CSRF, AEAD para novos campos monetários, rotação, exportação, exclusão e auditoria sem nomes ou valores. |
| V, VII, VIII, IX | Contrato primeiro e tipos gerados. Reusar os serviços locais e a captura existente, respeitar a qualidade do dado importado. Regressões de Patrimônio e testes de fronteira modular. |
| VI, X | Expansão em banco vazio e populado, conversão atômica por titular, restauração, retomada, aviso idempotente e retenção das duas tabelas para exportação. Não ativar o fluxo novo com conversão parcial. |
| XII, XIII, XV | Teclado, leitor de tela, máscara, estados vazios e degradados. Testes financeiros e de interação por história, registro de decisões e evidência antes/depois nas larguras do roteiro. |

## Estrutura e sequência de entrega

1. **Contrato e linha de base.** Incorporar o [recorte de API](contracts/api.md) ao contrato canônico e regenerar o cliente. Registrar a criação e a consulta de uma meta no fluxo atual, os consumidores legados e a contagem de passos. Reconciliar versões e decisões a partir da [pesquisa](research.md).
2. **Fundação.** Em `server/src/main/resources/db/migration/`, expandir o esquema sem remover os filhos. Em `server/src/main/java/com/deltafinance/goals/`, evoluir entidade, restrições, proteção dos campos e acesso às fontes do usuário. Separar o cálculo antigo necessário ao corte do serviço de leitura novo. O [modelo](data-model.md) fixa os dois caminhos e a ordem de conversão.
3. **US1.** Evoluir `GoalService`, `GoalProgressService`, `GoalController` e os tipos de transporte. Implementar CRUD, exclusividade concorrente, congelamento, estados e cálculo. Em `client/src/features/goals/`, simplificar formulário, cartões, detalhe e ações. Atualizar `client/src/lib/api/domains/goals.ts`, exportações de tipos, invalidação e queries. Preservar a rota da F11 e o mês na navegação.
4. **US3.** Implementar o conversor executado em manutenção, sem chamadas ao provedor. Finalizar as restrições somente depois de verificar o backfill. Um modo de atualização explícito abre o novo contrato só após a conversão completa. Implementar confirmação do aviso no detalhe, privacidade, procedimentos de upgrade e recuperação. Exercitar base vazia, populada, falha no meio e repetição após edição manual.
5. **US2.** Ampliar a interface de leitura de `wealth/application/WealthSnapshotService`, consumida por `goals/application/`. Calcular a parcela mensal e servir as observações do vínculo. Substituir o carregamento diário infinito no detalhe por valores mensais e seus estados. A US2 e o conversor podem avançar em paralelo após os contratos comuns, em arquivos distintos.
6. **Release.** Executar gates, validar a navegação e rever docs de telas e funcionalidades. Registrar exportação legada e evidência de restauração. A limpeza destrutiva será uma entrega posterior com migração própria.

Os documentos da F20 ficam em `specs/022-metas-simples/`. A [lista de tarefas](tasks.md) identifica os testes independentes e as dependências.
