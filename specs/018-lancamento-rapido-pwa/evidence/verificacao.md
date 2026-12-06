# Evidência — gates finais e revisão (T028)

Data: 06/12/2026. Branch `feature/simplificacao-conveniencia`.

## Comandos executados

| Gate | Comando | Resultado |
| --- | --- | --- |
| Tipos, lint, testes, build e OpenAPI | `(cd client && npm run verify)` | exit 0; 109 arquivos / 686 testes; OpenAPI válido com 1 aviso de path ambíguo pré-existente |
| Formatação | `(cd client && npm run format:check)` | exit 0 — “All matched files use Prettier code style!” |
| E2E da feature | `(cd client && npx playwright test e2e/quick-entry.spec.ts e2e/pwa.spec.ts e2e/manual-reconciliation.spec.ts e2e/a11y-app.spec.ts)` | **68 testes, 68 passaram** |
| Suíte financeira da API | `(cd server && ./mvnw -Dit.test=ManualEntriesIT,IdempotencyIT verify)` | exit 0 |
| Suíte completa da API | `(cd server && ./mvnw verify)` | exit 0 |
| Caddy LAN | `docker run … caddy validate` + container com `deploy/client.Caddyfile` | configuração válida; headers reais abaixo |
| Caddy TLS | `docker run … caddy validate` + container com `deploy/client-tls.Caddyfile` | configuração válida; headers reais abaixo |

O aviso do Redocly (`/transactions/{id}/transfer-candidates` ×
`/transactions/category-batches/{id}`) é anterior à F14 e não foi alterado.

## Headers reais (build servido pelo Caddy)

| Recurso | LAN (`client.Caddyfile`) | TLS (`client-tls.Caddyfile`) |
| --- | --- | --- |
| `/manifest.webmanifest` | 200; `application/manifest+json`; `no-cache` | 200; idem + HSTS |
| `/sw.js` | 200; `text/javascript; charset=utf-8`; `no-cache` | 200; idem + HSTS |
| `/icons/*.png` | 200; `image/png`; `max-age=604800` | 200; idem + HSTS |
| `/index.html` e `/` | 200; `text/html`; `no-store` | 200; idem + HSTS |
| `/assets/<hash>` | 200; `max-age=31536000, immutable` | 200; idem + HSTS |

HTTP → HTTPS na variante TLS respondeu 308; `/api/*` permanece no proxy.

## Checklist de review (`docs/review-checklist.md`)

- [x] Nenhum endpoint novo no backend; `POST /transactions` continua com
      `AuthenticatedUser`, escopo por titular, `Money`/`BigDecimal` e
      ProblemDetail. Isolamento A/B e recurso alheio cobertos por
      `ManualEntriesIT`/`IdempotencyIT` (404).
- [x] Mutação crítica mantém `Idempotency-Key`; replay, corpo divergente, TTL e
      transferência repetida cobertos.
- [x] OpenAPI não mudou; `npm run openapi:check` passa.
- [x] Frontend usa `queryKeys` de `lib/query-keys`, `todayIsoDate`,
      `parseMoneyInput`/`normalizeMoneyInput`; o corpo envia string decimal e
      nunca calcula sinal/moeda localmente.
- [x] Painel tem carregando, erro recuperável, sem conta ativa, validação,
      conflito, confirmação e sucesso; não inventa zero.
- [x] Uma ação de criação por contexto; “+”/“Novo”/`N` convergem para o mesmo
      painel; formulário completo permanece acessível.
- [x] Nenhum dado financeiro, chave ou rascunho em URL, `localStorage` ou
      Cache Storage; preferência guarda só UUID por titular.
- [x] Axe/teclado em 320, 375, 768 e 1280 px, claro/escuro, máscara de valores;
      alvos de 44 px, foco contido e retorno ao acionador.
- [x] Service worker limitado à lista pública do build; API/POST/consultas fora;
      logout limpa caches próprios em duas abas; instalação sem worker continua
      funcionando no fluxo web.
- [x] Evidências sintéticas sanitizadas em `evidence/` (sem dados reais).

## Diferenças frente à baseline

- Baseline `evidence/antes.md`: 3–6 passos e navegação até Transações.
  Depois `evidence/depois.md`: 1 ação para abrir e salvar no contexto atual.
- Nenhuma migração, entidade de servidor, alteração de exportação/exclusão ou
  rota nova. A API existente foi suficiente.

## Limitações registradas

- Instalação em aparelho físico com CA/ACME e abertura standalone não foram
  executadas neste ambiente; ver `evidence/instalacao.md`. O diagnóstico de
  instalação do Chromium no preview retornou zero erros.
- A auditoria PWA do Lighthouse foi descontinuada; a prova usada é o diagnóstico
  do Chromium + service worker + abertura/e2e no build de distribuição.
- Capturas de tela não foram versionadas; os artefatos do Playwright são
  reproduzíveis pelos comandos acima.
