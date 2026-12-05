# Plano de implementação · Mês como unidade

**F09** · **Diretório** `013-mes-como-unidade` · **Branch de trabalho** `feature/simplificacao-conveniencia` · **Data** 05/12/2026 · [Especificação](spec.md)

Extrair o controle mensal do Orçamento e fazer das URLs das telas a fonte do mês de referência. O cliente traduz esse mês para os parâmetros que cada consulta já recebe. O menor incremento utilizável é consultar outro mês no Dashboard, no Orçamento e na agenda. Em seguida, integrar Transações e o menu.

## Contexto técnico

SPA React 19, TypeScript 6, React Router 8, TanStack Query 5 e Vite 8. Controles locais em Tailwind 4. Validação com Vitest, Testing Library, Playwright e axe. As versões são as do manifesto `client/package.json`. As cinco rotas já existem. A seleção requer uma navegação e reutiliza as consultas e o cache da tela. O desenho não introduz chamadas para descobrir os meses disponíveis.

O mês fica no endereço da aba. A feature é de frontend e usa as APIs presentes no checkout, inclusive os totais da F08 onde disponíveis. Nenhuma conta Pluggy, nova persistência, alteração do OpenAPI ou migração Flyway integra o desenho. A leitura de cartões por mês fica para F12.

## Verificação da constituição

| Princípios | Decisão de projeto e evidência prevista |
| --- | --- |
| I, II e XI · Integridade, duplicação e autoridade | Derivar somente datas civis. Usar a classificação e os totais do servidor. Conferir a categoria do mês no Dashboard, no Orçamento e no total filtrado com o mesmo escopo e a mesma revisão dos dados. |
| III, IV e XIV · Isolamento e privacidade | Consultas usam a sessão existente. Manter 404 de outro titular em detalhes, máscara e anúncios acessíveis. A navegação acrescenta somente o mês aos links de menu. Usar dados sintéticos nas evidências. |
| V a X · Arquitetura, persistência, contratos e reuso | Layout e helpers locais atendem à feature. Manter autenticação, integração bancária, automações, serviço financeiro, esquema e tipos gerados existentes. |
| XII, XIII e XV · UX, testes e documentação | Prever navegação por teclado e leitor, 44 px, testes de fronteira, histórico, largura, temas e falhas. Registrar medições, atualizar inventário de telas e documentar a decisão em ADR. |

**Avaliação antes da pesquisa** · O escopo cabe na camada de apresentação e nos contratos de leitura existentes. **Reavaliação após o desenho** · As precedências, os limites parciais e o modo histórico estão documentados. Nenhum desvio exige exceção constitucional. A aprovação de execução depende dos testes futuros.

## Estrutura e sequência

| Área | Trabalho planejado |
| --- | --- |
| `client/src/lib/month/useMonthParam.ts`, `client/src/lib/format/index.ts`, `client/src/features/recurring/labels.ts` | Centralizar mês válido, limites inclusivos e transições do endereço. Reaproveitar formatação, deslocamento e regra de fim de mês. |
| `client/src/components/ui/month-stepper.tsx` | Controle compartilhado com anterior, mês/ano em português e próximo. O botão central abre escolha acessível com confirmar e cancelar. |
| `client/src/features/{budgets,recurring,dashboard}/` | Aplicar o controle nos pontos existentes. Manter datas derivadas fora dos rascunhos avançados. Atualizar todas as consultas dependentes e atalhos do Dashboard. |
| `client/src/features/transactions/` | Separar filtro da URL e critérios da API. Tratar os modos mensal, intervalo e histórico na busca, nos totais, na seleção por filtro e na série. |
| `client/src/components/layout/{AppShell.tsx,navigation.ts}` | Montar links com mês mantendo o caminho estático para matching de rota e destaque do grupo. |
| `client/e2e/`, `docs/adr/`, `docs/features.md`, `docs/screens.md` | Exercitar percurso real, acessibilidade, regressões e registrar a decisão e as evidências. |

**Fase 0** · As decisões e os conflitos de numeração estão na [pesquisa](research.md).

**Fase 1** · O [modelo de estado](data-model.md) e o [contrato de navegação](contracts/navigation.md) definem a tradução entre endereço, estado visível e consultas. O [roteiro de validação](quickstart.md) define os cenários e comandos para depois da implementação.

**Entrega incremental** · Base compartilhada → US1, US2 e US3 → validação integrada. US2 e US3 podem avançar em paralelo à US1 após a base. O [backlog](tasks.md) detalha dependências e evidências de aceite.
