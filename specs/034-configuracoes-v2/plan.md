# Plano de implementação — Configurações v2

**F34 · 034-configuracoes-v2 · 09/12/2026** · [Especificação](spec.md)

## Decisões

| Tema | Decisão |
| --- | --- |
| Índice | `SettingsPage` renderiza uma `ListSection` com `ListRow` com link (chevron). Os formulários não são mais embutidos no índice. |
| Instituições | `ConnectionRows` (uma linha por conexão, `SyncPill` próprio). `IntegrationSetupPage` coloca os cartões, o painel de sincronização e Meu Pluggy dentro de `<details>` "Diagnóstico", fechado por padrão e controlado por estado (para o botão do limite abrir). |
| Selo por conexão | `connectionSyncReading`: `syncing` (SYNCING ou importação pendente), `error` (ação necessária, indisponível, erro temporário), `stale` (sem data, desatualizado, desconhecido), `fresh`. Tempo relativo via `ago` em `lib/sync-status.ts`. |
| Aparência | `PreferencesPage` só com `SegmentedControl` do tema. |
| Atalho N | Removidos `readShortcutDisabled`, `writeShortcutDisabled`, a assinatura e o evento de `quick-entry-preferences.ts`; `QuickEntryProvider` não consulta mais a preferência. |
| Puxar para atualizar | `usePullToSync` (listeners de toque passivos, `scrollY <= 0`, limiar 72 px). A mutação percorre `GET /connections` e chama `POST /connections/{id}/sync` em cada uma (`Promise.allSettled`), depois `refreshSyncState`. |
| Compartilhamento | `refreshSyncState` e `ago` saíram de `SyncIndicator.tsx` para `lib/sync-status.ts` (evita export de não-componente). |
| Contrato | Sem alteração em OpenAPI ou `schema.d.ts`. |

## Sequência

1. Spec/plano/tarefas. 2. Atalho N e Aparência. 3. Selo por conexão e Diagnóstico. 4. Índice e gesto. 5. Testes unitários e e2e; `docs/screens.md`.
