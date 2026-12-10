# Plano — Limpeza

**F35 · 035-limpeza · 10/12/2026** · [Especificação](spec.md)

1. Cliente: remover arquivos sem uso (busca por importação e rota antes de apagar).
2. Contrato: remover operações e propriedades `deprecated`, podar schemas órfãos, regenerar `schema.d.ts`.
3. Servidor: remover controladores, serviços e DTOs; manter campos internos com `@JsonIgnore` quando o código ainda os usa.
4. Cliente: migrar chamadas e testes para o que fica (`setAnalysis`, `invoiceSummary`).
5. Manutenção: remover 9 runners e serviços exclusivos.
6. Pendências herdadas e ajuste da régua de simplicidade.
7. Documentação: `features.md`, `screens.md`, `operations.md`.

Testes: `test-compile`, `typecheck`, `lint`, `openapi:check`, vitest e ITs só dos arquivos tocados; e2e das telas tocadas.
