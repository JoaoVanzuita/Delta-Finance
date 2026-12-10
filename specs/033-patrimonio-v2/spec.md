# Feature 033 — Patrimônio v2

`/wealth` como destino único de "quanto eu tenho" (R19–R22 do relatório de refatoração), com Investimentos numa tela sem abas.

## Requisitos

- **R22** Herói "Patrimônio líquido" + `Sparkbars` de 12 meses; seções Contas, Investimentos (rendimento do mês na cabeça), Cartões (passivo) e Outros bens; sem abas. `/accounts` e `/cards` redirecionam para a seção; `/accounts/:id`, `/cards/:accountId` e os formulários de conta manual continuam.
- Conta e cartão abrem em `Sheet` (conta: saldo, reserva, últimos lançamentos; cartão: fatura do mês com ‹ ›, itens, disponível; sem pagar no cartão importado).
- **R21 / Q8** Investimentos: rendimento do mês (R$ e %), posições por classe em lista, proventos em uma linha que abre a lista; resultado da instituição só no detalhe da posição; cobertura técnica fora da tela. Taxa de referência removida da UI e do contrato (`deprecated`, sai na 035); V042 apaga os valores; exportação não os inclui.
- **R19 / Q6** Padrão `SEPARATE_ASSET` nas conexões novas; V042 converte `UNKNOWN`; overrides de conta preservados; snapshots antigos não são reescritos. ADR-0030.
- **R20** `InvestmentPerimeterSuggestions` confirma sozinha com uma candidata; senão, pergunta em linha.

## Decisões

- "Proventos do ano" usa a janela padrão do servidor (últimos 12 meses), a mesma de `incomeLast12Months`.
- `/investments` fica como detalhe da seção Investimentos (com "Voltar para Patrimônio"); `?tab=income` abre a lista de proventos.
- A cobertura técnica (`InvestmentCoverage`) sai da tela e fica como componente reaproveitável para Configurações (F34); registrar lá.
- `PUT /investments/preferences` continua funcional (deprecated) para não quebrar clientes antigos; nada na interface o chama.
- `AccountsPage` e `CardsPage` deixam de ser roteadas; os arquivos saem na 035.
- Migração única V042 (tratamento + taxa), idempotente; tabela de apoio `pluggy_connection_treatment_v042` guarda as conexões convertidas.

## Testes

P0 unitários e front; P1 `MigrationIT` (v042), `ReservedBalanceIT` e `ReservedBalanceFallbackIT` (antes/depois da soma da reserva), `ExportIT`, `WealthIT`, `WealthSnapshotIT`, `InvestmentPreferenceIT`, `KeyRotationIT`, `InvestmentPerimeterSuggestionIT`, `AccountLifecycleIT`; P2 specs e2e de patrimônio, investimentos, navegação, a11y e regressão financeira.

## Medição de simplicidade (390 px, claro; `033-patrimonio.json` vs `targets.json`)

| Métrica | Meta Patrimônio | Linha de base (patrimônio / contas / investimentos) | Medido (`/wealth`) |
| --- | --- | --- | --- |
| Números na 1ª dobra | ≤ 10 | 3 / 2 / 4 | 9 |
| Palavras na 1ª dobra | ≤ 55 | 68 / 92 / 72 | 55 |
| Palavras totais | ≤ 150 | 362 / 365 / 275 | 70 |
| Controles | ≤ 28 | 20 / 31 / 23 | 17 |
| Altura até o 1º dado | ≤ 170 px | 371 / 452 / 635 | 134 |
| Rótulos em caixa alta | 0 | 3 / 2 / 5 | 0 |

`/investments` medido à parte: 54 palavras na dobra, 58 no total, 15 controles, 258 px até o 1º dado.
