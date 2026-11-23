# Evidência — Inventário das fontes da especificação base

**Commit**: `a6eef76310483596b8be504a909191811ec31b50`
**Data**: `2026-11-22T21:13:55-03:00`
**Classe**: estática (leitura)

## `specs/001-finance/` — especificação base

| Artefato | Estado | Tamanho | Observação |
| --- | --- | --- | --- |
| `specs/001-finance/spec.md` | presente | 93 766 bytes | Especificação base do produto (MVP) |
| `specs/001-finance/plan.md` | presente | 49 472 bytes | Plano técnico da especificação base |
| `specs/001-finance/tasks.md` | presente | 68 222 bytes | Plano de tarefas da especificação base |
| `specs/001-finance/data-model.md` | presente | 48 313 bytes | Modelo de dados do produto |
| `specs/001-finance/research.md` | presente | 28 908 bytes | Decisões de pesquisa |
| `specs/001-finance/quickstart.md` | presente | 19 463 bytes | Roteiro de validação |
| `specs/001-finance/contracts/openapi.yaml` | presente | 147 837 bytes | OpenAPI 3.1.0 — 64 paths / 87 operações |

Todos os sete artefatos existem no commit registrado. Nenhum foi reescrito,
movido ou editado pela F00. Eles são referenciados como especificação base
(FR-002; US1 AC4).

## Documentos complementares consultados

| Fonte | Uso |
| --- | --- |
| `docs/roadmap/plano-implementacao-delta-finance.md` | Snapshot do roadmap (pode divergir do código) |
| `docs/roadmap/guia-speckit-delta-finance.md` | Seção F00 e definição dos entregáveis |
| `docs/arquitetura-distribuicao-delta-finance-simplificada.md` | Arquitetura vigente |
| `docs/operations.md`, `docs/security.md`, `docs/accessibility.md` | Operação, segurança e acessibilidade |
| `docs/features.md`, `docs/screens.md`, `docs/review-checklist.md` | Capacidades, telas e critérios de revisão |
| `client/docs/design-direction.md` | Direção visual e harness de screenshots |

## Divergências de fonte registradas

1. O roadmap estratégico é um snapshot parcial; o guia operacional complementa a
   F00. Onde documentos e código divergem, o código no commit registrado
   prevalece (research, Decisão 2).
2. Referências a `ADR-0004` e `ADR-0005` aparecem em documentos, mas não foi
   localizado diretório `docs/adr/` com os arquivos correspondentes — lacuna
   documental registrada, sem inventar a decisão original.
3. O documento de arquitetura contém recomendações conflitantes sobre TLS frente
   ao modo `lan-http`; a F00 registra a contradição e não reescreve a
   arquitetura. Detalhamento em [`inventory/ci-docs-adr.md`](./inventory/ci-docs-adr.md).
