# Acessibilidade e matriz visual · F10

## Automação

- `e2e/a11y-dashboard.spec.ts`: axe e teclado em 360, 390, 768, 1024, 1280 e
  1440 px, temas claro e escuro, sem violações WCAG 2.1 A/AA.
- `e2e/transactions-totals.spec.ts`: barra e série em 320, 375, 768 e 1280 px;
  axe nos temas claro e escuro; máscara sem valores em texto, geometria ou nomes
  acessíveis.
- `e2e/dashboard.spec.ts`: primeira dobra em 390 px, Ver análise por teclado,
  foco, Escape, retorno de foco, mês vazio e máscara.
- `e2e/month-navigation.spec.ts`: cinco destinos mensais em 320, 375, 768 e
  1280 px, temas claro e escuro, com máscara.
- `e2e/financial-regression.spec.ts`: categoria → Transações → Início → Orçamento
  no mesmo recorte; o modal de análise é fechado antes da navegação.

## Verificação manual

O roteiro de `quickstart.md` foi seguido nos testes automatizados. Leitor de tela
manual e captura da matriz completa em todos os breakpoints devem ser repetidos
no ambiente de homologação; a estrutura semântica usa um `h1`, seções com `h2`,
botões de 44 px nas barras, `aria-current` no mês ativo e nomes acessíveis que
não expõem montantes com a máscara.
