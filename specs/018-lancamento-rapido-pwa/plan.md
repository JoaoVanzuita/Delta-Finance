# Plano de implementação — Lançamento rápido e PWA

**F14 · 018-lancamento-rapido-pwa · 06/12/2026** · Branch de trabalho `feature/simplificacao-conveniencia` · [Especificação](spec.md)

## Resumo

Disponibilizar um painel de registro no shell autenticado da F11, apoiado no comando manual existente. Em seguida, aproveitar a última conta e o formulário completo e publicar a instalação web com atalho para o mesmo painel. O incremento usa seleção manual de categoria e dados online. O cache da instalação contém apenas a estrutura pública da aplicação.

## Contexto técnico

Frontend React 19, TypeScript, Vite, React Router e TanStack Query, com componentes locais. Caddy serve o build na distribuição Docker. A API Spring Boot e o PostgreSQL já registram a transação com isolamento por titular, idempotência e trilha. Testes com Vitest, Testing Library, Playwright, axe, JUnit/Testcontainers e navegador em aparelho real. Manter consultas de contas e categorias sob demanda com as chaves existentes, sem requisitar sugestões a cada tecla. O painel suporta lançamentos no ambiente LAN atual mesmo se a instalação estiver indisponível. Para a PWA no aparelho, usar HTTPS confiável pela CA interna ou domínio com ACME.

## Constitution Check

| Princípios da [constituição](../../.specify/memory/constitution.md) | Checagem inicial e após o desenho |
| --- | --- |
| I, II, X, XI · integridade e autoridade | Enviar valor decimal textual e uma operação. Servidor define sinais, moeda, duas pernas, origem e totais. Preservar aviso de saldo importado. Confirmar no servidor antes de mostrar sucesso. |
| III, IV, XIV · isolamento e privacidade | Sessão autenticada e CSRF. Preferência por titular com ID opaco, rascunho volátil, API fora do worker. Verificar dois usuários, expiração, rejeição de recursos alheios e expurgo no logout. |
| V–IX · arquitetura, evolução e integração | Reusar formulário, transportes, idempotência, domínio e sincronização existentes. Recorte documenta o contrato vigente, sem nova migração. Nenhum dado novo no servidor exige alterar exportação, exclusão ou rotação. |
| XII, XIII, XV · experiência e evidências | Uma ação de criação por contexto, foco, atalho desativável, teclado e 44 px. Testar tela em 375 px e matriz de quatro larguras, instalação real, headers das duas variantes, regressões e evidências sintéticas. |

Nenhuma exceção de desenho identificada. Os gates de execução pertencem à implementação.

## Estrutura e sequência

1. **Baseline e contrato.** Comparar o fluxo atual de Transações → Novo lançamento com a abertura proposta a partir dos seis destinos. Registrar o resultado sintético e conferir o [contrato de criação](contracts/lancamento.md), o [contrato da PWA](contracts/pwa.md) e o [modelo de estado](data-model.md).
2. **Criação compartilhada.** Adaptar `client/src/lib/api/domains/transactions.ts` para aceitar chave opcional. Reusar a geração de chave do transporte inclusive em LAN sem contexto seguro. Guardar corpo e chave da intenção em memória. Reusar os campos, a normalização e a invalidação do `ManualEntryForm` nos dois modos. Manter a página completa e compatibilidade de chamadas existentes.
3. **US1, MVP.** Montar um `QuickEntryButton` e um `QuickEntryDrawer` no AppShell, adequar a CTA local em Transações e tratar N e foco. Não carregar catálogos até a abertura. Consultar só itens do titular e excluir destinos incompatíveis. Despesa, receita e transferência usam uma submissão cada. Manter navegação, filtros, avisos e estados de falha. Exibir confirmação acessível após fechar o painel.
4. **US2.** Isolar a última conta sob o ID da sessão, ler somente após conhecer o titular e validar contra a consulta de contas. Usar o mesmo ponto de sucesso para modo rápido e completo, inclusive acesso direto. Preservar rascunho em memória ao expandir “Mais opções” e descartar campos incompatíveis quando o tipo muda.
5. **US3.** Em `client/public/` e no build de `client/vite.config.ts`, publicar manifesto, ícones, worker e lista de recursos públicos da versão. Registrar em `client/src/main.tsx` e reusar tema e fluxo de login. Integrar limpeza à rotina de sessão. Ajustar os dois Caddyfiles que servem conteúdo estático e testar no build de distribuição. Validar instalação e atalho no telefone.
6. **Fechamento.** Executar o [roteiro de validação](quickstart.md), medir ações antes/depois e atualizar funcionalidades, telas e instruções de instalação conforme as [tarefas](tasks.md).

A [pesquisa](research.md) registra os pontos de reuso, a diferença entre teste no preview e no aparelho e a verificação de instalação nas versões atuais do navegador.
