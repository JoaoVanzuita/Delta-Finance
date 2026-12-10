# Especificação F34 — Configurações v2

**Feature** `034-configuracoes-v2` · **Data** 09/12/2026 · **Estado** Implementada · **Dependência** F25 (design system v2), F26 (shell), F29–F32 (telas v2) · **Plano** `docs/plans/Delta Finance — Refatoração de produto e UI (plano técnico).md`, seção 034

Configurações vira uma lista de seções. Cada linha abre a página que já existe. Instituições mostra uma linha por conexão com selo próprio; o detalhe técnico fica recolhido em Diagnóstico. Aparência tem só o tema. O atalho `N` fica sempre ativo.

## Cenários de uso e aceitação

### US1 — Índice em lista (P1, MVP)

1. `/settings` mostra uma `ListSection` com seis linhas: Instituições, Categorias e regras, Tags, Aparência, Privacidade e Conta.
2. Cada linha é um link para a página existente (`/settings/integration`, `/categories`, `/categories#tags`, `/settings/preferences`, `/settings/privacy`, `/account`). As subpáginas não foram reescritas.
3. Nas subpáginas, a navegação secundária segue visível; no índice ela não aparece.

### US2 — Instituições com selo por conexão (P1)

1. Cada conexão é uma `ListRow` com nome, estado e um `SyncPill` próprio. O selo usa os mesmos estados do selo global (atualizado, desatualizado, atualizando, atenção).
2. Tocar no selo pede a consulta dessa conexão (`POST /connections/{id}/sync`).
3. "Diagnóstico" é uma seção recolhida, fechada por padrão. Dentro dela ficam o painel de sincronização (datas, cobertura, histórico de execuções), os cartões com detalhes e ações, e a configuração Meu Pluggy.
4. O botão "Administrar conexões" do limite abre o Diagnóstico e rola até a lista.

### US3 — Aparência só com tema (P1)

`SegmentedControl` com Sistema, Claro e Escuro. Sem prévia de valores, sem paletas e sem preferência do atalho. A escolha é aplicada na hora e fica neste navegador.

### US4 — Atalho `N` sempre ativo (P1)

O atalho `N` abre um novo lançamento sempre. Ele continua ignorado quando o foco está em campo de texto, com modificadores ou com outro diálogo aberto. A preferência que o desligava foi removida (leitura e escrita).

### US5 — Puxar para atualizar no celular (P2)

No índice, puxar para baixo a partir do topo (touch, 72 px) pede a consulta de todas as conexões e depois recarrega o estado de sincronização. Usa a mesma chamada por conexão do selo da linha. Não há atualização automática em segundo plano.

## Decisões

- **Tags** não tinham página própria; a seção fica dentro de Categorias. A linha aponta para `/categories#tags` (âncora nova na seção).
- **Gesto de puxar** foi implementado de forma simples, com listeners de toque passivos no container do índice (`usePullToSync`), sem biblioteca. Ele dispara `POST /connections/{id}/sync` por conexão, que é a regra do plano. O selo do cabeçalho só invalida o estado; por isso o gesto reutiliza a função `refreshSyncState` do selo para a etapa final.
- **Atalho N:** a preferência foi removida. As chaves antigas `delta.quick-entry.shortcut-disabled.*` no `localStorage` ficam sem leitura e não causam efeito.
- **Contrato:** nenhuma mudança em OpenAPI nem em `schema.d.ts`. Nenhuma rota nova: as rotas usadas (`/connections`, `/connections/{id}/sync`, `/sync/status`) já existem no mock de e2e.
- **Medição de simplicidade:** não foi refeita nesta feature; a meta de 034 é só a lista e o Diagnóstico recolhido.

## Fora de escopo

Servidor, migrações, paletas, nova página de Tags, sincronização em segundo plano, alteração das subpáginas de Privacidade, Conta e Categorias.
