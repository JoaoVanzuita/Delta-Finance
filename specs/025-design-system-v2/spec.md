# Especificação F25 — Design system v2

**Feature** `025-design-system-v2` · **Data** 09/12/2026 · **Estado** Implementada (metas calibradas por estimativa a partir do canvas) · **Dependência** nenhuma (primeira da refatoração de produto e UI; destrava 026 e 029–034). [Plano técnico, 025](../../docs/plans/Delta%20Finance%20%E2%80%94%20Refatora%C3%A7%C3%A3o%20de%20produto%20e%20UI%20%28plano%20t%C3%A9cnico%29.md#025--design-system-v2)

O titular quer um produto que diga menos e mostre mais: um número principal por tela, ícone e cor antes de rótulo, listas planas e uma identidade calma e neutra. Esta entrega cria a linguagem visual aprovada no canvas "Delta Finance — Proposta de redesign" (Q7 e Q9): tokens de cor, tipografia e raio nos temas claro e escuro, fonte Inter auto-hospedada e uma biblioteca de componentes (`components/ui/v2/`) que as features 029–034 usam para refazer as telas. **Nenhuma tela existente é migrada aqui**; elas só continuam funcionando.

## Cenários de uso e aceitação

### US1 — Uma identidade visual calma e neutra, em dois temas (P1, MVP)

Quem abre o Delta vê uma cor de marca só, valores de entrada em verde, gasto em tinta neutra, vermelho apenas quando algo estourou ou atrasou e âmbar apenas quando algo precisa dele. Os temas claro e escuro são de primeira classe, com contraste AA. **Teste independente:** abrir a `/_ds` nos dois temas e conferir os papéis de cor; rodar o teste de contraste, que lê `tokens.css`.

1. Os papéis do canvas existem nos dois temas: fundo/superfície, tinta/secundário, divisória, marca (ação), entrada, estouro/atraso e "precisa de você" (texto sobre fundo âmbar suave), com os valores da tabela "Referência visual aprovada" do plano.
2. Existe uma única cor de marca. `data-accent`, as paletas green/purple/amber e a escolha de cor em Preferências e no menu de aparência deixam de existir; "Aparência" fica só com o tema. Preferência antiga gravada no navegador é ignorada sem erro.
3. A escala tipográfica v2 está publicada: herói 48 px no celular e 56 px a partir de 1024 px, título 20, texto 15, secundário 13, micro 11.
4. Raios: listas sem arredondamento, card só no bloco herói e nas folhas.
5. Os tokens antigos (`expense`, `warning`, `--text-body`, `--text-metric-*`, `--radius-*`) continuam resolvendo, para as telas atuais não quebrarem; saem na 035.
6. Todos os pares texto/fundo dos papéis de cor passam em AA (4,5:1; 3:1 para ícone e foco) nos dois temas.

### US2 — Fonte própria, rápida e privada (P1)

A interface usa Inter com algarismos tabulares, sem pedir nada a servidor de terceiros. **Teste independente:** build de produção e verificação da CSP.

1. A fonte variável Inter (subset latino, woff2, `font-display: swap`, licença OFL junto) é servida de `/fonts`, compatível com `font-src 'self'`; nenhuma requisição externa de fonte.
2. Valores usam `font-feature-settings: "tnum"` (classe `numeric` e os componentes v2).
3. O service worker continua precacheando a lista de recursos do build, que inclui a fonte.

### US3 — Componentes para refazer as telas (P1)

Quem constrói as features 029–034 monta cada tela com componentes prontos, acessíveis e iguais ao canvas. **Teste independente:** teste de unidade por componente e a `/_ds`.

1. Existem `Money`, `HeroFigure`, `MonthHeader`, `ListRow`, `ListSection`, `MeterBar`, `Sheet`, `AttentionRow`, `SyncPill`, `Sparkbars`, `SegmentedControl`, `GoalRing`, `Switch` e `NumericKeypad`, em `client/src/components/ui/v2/`, com índice único.
2. A máscara de privacidade ("ocultar valores") vale em `Money`, `HeroFigure` (inclusive entradas e saídas), `Sparkbars` (nome acessível das barras) e nas linhas que usam `Money`: o texto visível e o nome acessível nunca trazem o valor real quando oculto.
3. `Money` mostra `R$` e centavos atenuados, sinal explícito (entrada com `+`, saída com `−`) e anuncia o valor completo uma só vez ao leitor de tela.
4. `Sheet` é folha inferior no celular e painel lateral no desktop, com foco preso, Escape, retorno de foco e fundo inerte (mesma base de `Dialog` e `Drawer`).
5. `MonthHeader`, `Sparkbars`, `SegmentedControl`, `Switch`, `NumericKeypad` e `ListRow` (toque longo) funcionam por teclado e por toque, com papéis ARIA corretos (`tablist`, `switch`, `progressbar`, `img`, `group`).
6. Nenhuma biblioteca nova de UI: os componentes reaproveitam `OverlayPanel`, `cn`, Lucide e as primitivas existentes.

### US4 — Galeria de desenvolvimento `/_ds` (P2)

Quem desenvolve vê todos os componentes, nos dois temas, em uma página só. **Teste independente:** abrir `/_ds` com `npm run dev`; confirmar que o build de produção não inclui a rota.

1. `/_ds` existe só quando `import.meta.env.DEV` é verdadeiro; no build de produção a rota e o chunk não existem (cai no 404).
2. A página mostra todos os componentes e seus estados (inclusive oculto, estouro, vazio) e alterna claro/escuro.
3. axe sem violações WCAG 2.1 A/AA na página, nos dois temas.

### US5 — Metas de simplicidade recalibradas (P2)

A tabela de metas do relatório §1 foi escrita antes da régua de medição existir. Esta entrega a traduz para as mesmas métricas da medição (`client/e2e/simplicity`), por destino novo. **Teste independente:** conferir `client/e2e/simplicity/baseline/README.md` e `targets.json`.

1. O README da medição traz uma tabela de metas por destino (Início, Extrato, Planejar, Patrimônio, Configurações) em números na dobra, palavras na dobra, palavras totais, controles, Y do primeiro valor e rótulos em caixa alta, com a linha de base ao lado e a justificativa a partir do canvas.
2. `targets.json` guarda as mesmas metas em formato de máquina para comparação posterior; nenhum teste falha por causa dele nesta entrega.

## Decisões desta especificação

Nenhuma pergunta foi feita ao titular: as decisões vêm do plano (Q7, Q9) e do canvas. Onde havia dúvida menor, decidiu-se assim (registrado também em [ADR-0029](../../docs/adr/0029-design-system-v2-e-regra-de-cor.md)):

| Dúvida | Decisão |
| --- | --- |
| `--text-body` do plano (15 px) conflita com o `--text-body` atual (1 rem, 378 usos) | A escala v2 usa `--text-copy` (15 px) e mantém `--text-body` como alias até a 035; `text-hero`, `text-title`, `text-secondary` e `text-micro` são novos |
| Cor de despesa | `expense` vira alias de `danger` (vermelho de estouro). Componentes v2 nunca usam vermelho para gasto comum; as telas atuais só mudam de tom |
| `R$` e centavos atenuados: contraste | A atenuação usa `ink-faint` em AA (4,5:1) e se apoia também em tamanho e peso, não só em cor |
| Valor em um único nó de texto para o leitor de tela | `Money` renderiza o valor completo em um nó visualmente oculto e as partes visuais em `aria-hidden`; o leitor lê uma vez e a régua de simplicidade conta cada valor uma vez |
| Fonte | Inter variável de `@fontsource-variable/inter` 5.3.1 (OFL), apenas o arquivo `latin` copiado para `public/fonts`, sem dependência npm nova |
| Rótulos de categoria no canvas | Seis tons de ícone mais neutro (`tone-*` e `tone-*-soft`) em vez dos 12 slots antigos, que permanecem para as telas atuais |
| `/_ds` na matriz de capturas | A matriz usa o build de produção (`preview`), que não contém a `/_ds`; a galeria é verificada por axe em teste de unidade e por abertura manual em `npm run dev` |
| Persistência do "ocultar valores" | Reutiliza `ValueVisibilityContext` (por usuário); os componentes v2 o consomem e a máscara continua sendo `R$ ••••` |

## Fora de escopo

Migrar qualquer tela (029–034), shell e navegação de quatro destinos (026), limpeza dos tokens e componentes antigos (035), gestos de arrastar entre meses além do suporte no `MonthHeader` e animações de troca de número.

## Critérios de sucesso

- **SC-001** `npm run verify` verde em `client/`, com testes novos por componente e por token.
- **SC-002** Nenhuma tela existente muda de comportamento ou perde teste; só tom de cor e fonte mudam.
- **SC-003** `/_ds` sem violações axe nos dois temas e ausente do build de produção.
- **SC-004** Pares de contraste dos papéis de cor ≥ 4,5:1 (texto) e ≥ 3:1 (ícone/foco), lidos de `tokens.css`.
- **SC-005** Metas por destino publicadas em README e `targets.json`, na mesma régua da linha de base.
