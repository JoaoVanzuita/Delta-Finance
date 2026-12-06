# Plano de implementação — Navegação em seis destinos

**F11 · 015-navegacao-seis-destinos · 2026-12-05** · [Especificação](spec.md)

## Resumo

Substituir a navegação de quinze itens por cinco links de rotina e Configurações no avatar. Reunir as áreas com links que preservam favoritos e mês, aproveitar o selo da F10 em duas telas e aplicar o vocabulário definido na especificação.

## Contexto técnico

SPA web responsiva em pt-BR. O cliente usa TypeScript 6, React 19, React Router 8, TanStack Query 5, Tailwind e Vite 8. Ferramentas locais: Node 24, npm 11, Vitest, Testing Library, Playwright e axe. Reusar cache, leituras autenticadas, máscara e valores calculados pelo servidor. A composição das telas deve evitar consultas por linha e preservar a operação de cada seção em caso de falha da outra. Escopo de armazenamento restrito às URLs e ao estado de interface existentes.

## Constitution Check

Revisão de desenho segundo a [constituição 2.0.0](../../.specify/memory/constitution.md), antes da pesquisa e após definir o contrato.

| Princípios | Antes da pesquisa | Verificação pós-desenho |
| --- | --- | --- |
| I, II, X, XI — integridade, contagem e autoridade de cálculo | Mudança visual | Listas e totais mantêm consultas e escopos. Comparar seleção, BRL, máscara e valores antes/depois. |
| III, IV, XIV — titular, proteção e observabilidade | Rotas privadas | Mesma casca autenticada e cache da sessão. Validar troca de usuário e expiração com dados sintéticos. |
| V–VIII — arquitetura, persistência, contrato e reuso | Frontend sobre contratos atuais | Reutilizar páginas, tipos e drawer. Rodar openapi:check. Não há migração, endpoint ou nova dependência. |
| IX — integração bancária | Manter distinção entre origem e importação local | Selo conserva atrasos e incerteza. Detalhe mantém tentativa, sucesso e produtos por conexão. |
| XII–XV — experiência, testes, observabilidade e documentação | Cobrir teclado, telas pequenas e vocabulário | Matriz de rotas, cenários de qualidade e gates definidos no quickstart. Evidências da implementação usarão fixtures sintéticas. |

Desenho aprovado sem exceções. A verificação executável pertence à implementação.

## Estrutura e sequência

1. **Casca e rotas.** Em `client/src/components/layout/navigation.ts` trocar grupos por NAVIGATION_ITEMS e resolver destino ativo pela matriz. Em `AppShell.tsx`, apresentar os cinco links e o avatar nas larguras correspondentes, reservar espaço inferior e manter controles de sessão, tema e máscara. Integrar layouts privados em `client/src/app/router.tsx` e usar links de navegação com apresentação de abas em `client/src/components/ui/tabs.tsx`.
2. **Áreas de rotina.** Compor `features/accounts/pages/AccountsPage.tsx` com a seção extraída de `features/cards/pages/CardsPage.tsx`. Separar ações e falhas por seção. Agrupar as páginas atuais de orçamento, recorrências, metas e patrimônio conforme o contrato, conservando o estado de busca das abas de Investimentos. Redirecionar apenas a lista /cards nesta fase.
3. **Administração.** Reusar `features/settings/pages/SettingsLayout.tsx` como casca. Compor SettingsPage com seções ancoradas, navegação identificada e formulários originais. As entradas antigas mostram o mesmo conteúdo e /settings/integration/connect mantém o fluxo próprio.
4. **Atualização e linguagem.** Generalizar DashboardFreshnessBadge em `client/src/components/DataFreshnessBadge.tsx`. Aplicar o contrato a Início e Contas sem duplicar diagnóstico nem misturar bancos fora da seleção. Manter a ação do banco acessível no painel. Consolidar texto voltado ao titular em `client/src/lib/labels.ts` e `features/integration/syncLabels.ts`, inclusive nos consumidores com strings locais.
5. **Validação.** Cobrir rotas, teclado, estados de dados e regressão visual. Registrar contagem de destinos, passos e termos técnicos visíveis antes/depois. As fases seguintes cuidam dos novos fluxos listados na especificação.

Os caminhos abreviados de features partem de `client/src/`. A [pesquisa](research.md) registra as divergências entre o roadmap e o cliente. O [modelo de apresentação](data-model.md), o [contrato da interface](contracts/interface.md) e o [roteiro de validação](quickstart.md) orientam as [tarefas](tasks.md).
