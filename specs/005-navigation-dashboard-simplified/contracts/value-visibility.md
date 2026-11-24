# Contrato — Ocultação de valores

**Feature**: `005-navigation-dashboard-simplified`
**Componentes**: `ValueVisibilityProvider`, `MoneyText`, `useValueVisibility`, `DashboardPage`
**Guardrails**: G5 (isolamento), G6 (dados), G10 (fixtures)

## Escopo

A ocultação é uma preferência do **Dashboard** da F03. Outras páginas autenticadas mantêm o
comportamento atual; a extensão global é escopo futuro.

## Estado

| Campo | Tipo | Regra |
| --- | --- | --- |
| `hidden` | boolean | Default `false`; alternável; não vai para a URL nem para o servidor |
| `toggle` | function | Alterna sem refetch, sem mudar filtros e sem fechar drawers |
| `formatMoney` | function | Retorna o valor formatado ou “Valor oculto” |
| `formatCompact` | function | Rótulo compacto de eixo ou máscara |
| `ariaLabel` | string | “Valor oculto” quando `hidden` |

**Persistência**: `localStorage`, chave namespaced por usuário (mesmo padrão de
`namespaceForUser`). Somente o booleano; nenhum valor, PII, token ou dado financeiro.

## Controle

- `IconButton` Eye/EyeOff no `PageHeader.actions`.
- `aria-pressed` reflete o estado; label “Ocultar valores”/“Mostrar valores”; 44 px.
- Não é CTA primária; não compete com “Atualizar dados”.
- Teclado e leitor de tela; estado anunciado.

## Superfícies mascaradas

| Superfície | Comportamento |
| --- | --- |
| Hero, composição do resultado, dívida de cartões | Máscara consistente; nenhum montante visível |
| Atenção (pendentes, fatura, conciliação) | Valores e labels monetários mascarados |
| Chips de valor mínimo/máximo | Máscara no texto e no nome acessível de remoção |
| Eixos do gráfico | Rótulos compactos mascarados; geometria interna permanece |
| Tooltip e botões de ponto | Texto visível e `aria-label` mascarados |
| Tabela da série e tabela de categorias | Células monetárias mascaradas |
| Categorias/donut | Valores da lista/tabela e centro do donut mascarados |
| Movimentações | Valores mascarados |
| Drawers de categoria/drill-down | Descrição, valores, tabelas e nomes acessíveis mascarados |
| Região viva | “Dashboard atualizado. Valores ocultos.”, sem montantes |
| `title`, `aria-label`, texto alternativo e dicas | “Valor oculto”, sem montante |

## Pode permanecer

Datas, contagens, percentuais, rótulos de categoria, estados de cobertura/frescor e textos
informativos que não permitam reconstruir um montante.

## Proibições

- Não usar apenas blur/CSS/`aria-hidden` visual: o valor não pode permanecer no DOM acessível.
- Não manter valores em `title`, `aria-label`, tabela oculta, SVG `<text>` ou região viva.
- Não esconder o aviso de cobertura/frescor; ele protege a confiança e não revela montante.
- Não refazer consultas, alterar URL, filtros ou dados ao alternar.
- Não persistir valores financeiros no navegador.

## Testes obrigatórios

1. Ativar ocultação com dados, atenção, gráfico, tabela e drawer aberto.
2. Verificar que os valores do fixture não aparecem em texto visível, `aria-label`, `title`,
   tabela, SVG `<text>`, tooltip ou região viva.
3. Verificar que “Valor oculto” é anunciado e que percentuais/contagens permitidos permanecem.
4. Recarregar e voltar ao Dashboard: preferência restaurada por usuário.
5. Desativar: valores retornam sem refetch.
6. Teclado: `aria-pressed`, foco visível, alvo ≥ 44 px.
7. Estado de cobertura/frescor continua visível com valores ocultos.
