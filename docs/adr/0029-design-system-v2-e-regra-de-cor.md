# ADR 0029 — Design system v2 e regra de cor

**Status:** Aceita · **Data:** 2026-12-09 · **Feature:** F25 (`025-design-system-v2`)

## Contexto

A interface atual fala demais: cada número vem com rótulo em caixa alta, tudo é um card com borda, quatro paletas de destaque competem entre si e o vermelho aparece em gasto comum, o que o esvazia como sinal de alerta. A refatoração de produto e UI (relatório §6, decisões Q7 e Q9) aprovou no canvas "Delta Finance — Proposta de redesign" uma linguagem calma e neutra. As features 026 e 029–034 precisam de uma base comum antes de refazer qualquer tela.

## Decisão

1. **Uma cor de marca.** `data-accent` e as paletas green/purple/amber saem; Preferências e o menu de aparência ficam só com o tema. Preferências antigas gravadas no navegador são ignoradas. Marca: `#3157D5` (texto branco) no claro, `#7B97F7` (texto escuro) no escuro.
2. **Regra de cor, com significado único.** Verde (`income`) = entrada. Gasto comum em tinta neutra (`ink`). Vermelho (`danger`) só para estouro e atraso. Âmbar (`attention`, texto sobre `attention-soft`) só para "precisa de você". Cor nunca é o único portador: sinal, ícone e texto acompanham.
3. **Tokens.** Papéis do canvas nos dois temas (fundo/superfície `#F6F6F4`/`#FFFFFF` e `#0E0E10`/`#1A1A1D`, tinta, secundário, divisória, marca, entrada, estouro, atenção) e seis tons de ícone mais neutro. `expense` e `warning` viram aliases de `danger` e `attention` até a feature 035; os 12 slots de categoria permanecem para as telas atuais.
4. **Tipografia.** Inter variável auto-hospedada (`public/fonts`, subset latino, `font-display: swap`, licença OFL; CSP `font-src 'self'`). Escala: herói 48 px (56 a partir de 1024 px), título 20, texto 15, secundário 13, micro 11, algarismos tabulares. O "body" v2 chama-se `--text-copy` porque `--text-body` (1 rem) tem 378 usos nas telas atuais e só some na 035. `R$` e centavos usam `ink-faint`, escolhido para passar AA (4,5:1): a atenuação vem também do tamanho.
5. **Forma.** Listas com linhas quadradas e divisórias finas dentro de **um** bloco de superfície (raio 16, como no canvas); sem card por linha nem card dentro de card. Card só no herói e nas folhas (raio 20).
6. **Componentes** em `components/ui/v2` (catorze, com índice único), sem biblioteca nova: reaproveitam `OverlayPanel` (portal, foco preso, Escape), Lucide e `cn`. `Money` anuncia o valor completo uma vez e deixa as partes visuais em `aria-hidden`. A máscara de privacidade reutiliza `ValueVisibilityContext` e nunca vaza o valor em texto visível nem em nome acessível.
7. **Galeria `/_ds`** só em `import.meta.env.DEV`, com os dois temas lado a lado e axe em teste de unidade.
8. **Metas de simplicidade** traduzidas para a régua da medição (`client/e2e/simplicity/baseline/README.md` e `targets.json`).

## Consequências

- As telas atuais mudam de tom (vermelho de despesa vira o vermelho de estouro, cinza-azulado vira neutro) e de fonte, sem mudar estrutura ou comportamento; a migração real é das features 029–034.
- Dois sistemas de tokens convivem até a 035; novos componentes só usam os papéis v2.
- Alterar uma cor sem conferir contraste falha em `contrast.test.ts`, que lê `tokens.css`.
- Ajustes de AA nas telas atuais (e2e com axe), sem tocar nas cores do canvas: os fundos suaves derivados `income-soft`, `danger-soft` e `info-soft` do tema claro passam de 12% para 10% de mistura com a superfície. Com 12%, `ink-muted` (`#6B6B73`) sobre eles dava 4,40 a 4,47:1 e `income` (`#0F7B55`) sobre `income-soft` dava 4,46:1; com 10% ficam em 4,55:1 ou mais e 4,60:1. O tema escuro já passava. `--text-metric-xl` passa de `clamp(2rem, 5vw, 3.5rem)` para `clamp(2rem, 4vw, 3rem)` porque Inter é mais larga que a fonte do sistema e o número estourava o cartão a 200% de zoom.

## Alternativas descartadas

- Manter as quatro paletas: contraria a identidade calma e multiplica a matriz de contraste.
- Fonte de sistema: o canvas e a leitura de números pedem Inter com `tnum`; o arquivo próprio custa 48 KB.
- Biblioteca de UI externa: duplicaria o que `OverlayPanel` e as primitivas já fazem.
