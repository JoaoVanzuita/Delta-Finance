# Linha de base de simplicidade

Medição da interface **antes do redesign**, para comparar depois. Viewport 390×844, tema claro, dados fictícios dos testes e2e (`client/e2e/mocks/db.ts`, antes em `client/screenshots/`, via `installMockApi` + `seedDb`), sem backend real. Resultado bruto: [`baseline-2026-12-08.json`](baseline-2026-12-08.json).

Fica em `client/e2e/simplicity/baseline/` porque `qa/` está no `.gitignore`.

## Resultado

| Destino           | Rota                                               | Números na dobra | Palavras na dobra | Palavras na página | Controles | Y do 1º valor (px) | Rótulos em caixa-alta |
| ----------------- | -------------------------------------------------- | ---------------: | ----------------: | -----------------: | --------: | -----------------: | --------------------: |
| Início            | `/dashboard`                                       |               10 |                77 |                198 |        32 |                386 |                     0 |
| Transações        | `/transactions`                                    |                8 |                55 |                225 |        59 |                751 |                     0 |
| Contas e cartões  | `/accounts`                                        |                2 |                92 |                365 |        31 |                452 |                     2 |
| Detalhe do cartão | `/cards/acc-card?month=2026-11&invoiceId=inv-open` |                7 |                67 |                326 |        24 |                396 |                     5 |
| Orçamento         | `/budgets`                                         |               10 |                77 |                120 |        23 |                390 |                     0 |
| Contas fixas      | `/recurring`                                       |                4 |                61 |                 72 |        24 |                681 |                     0 |
| Metas             | `/goals`                                           |               10 |                87 |                 91 |        15 |                365 |                     0 |
| Investimentos     | `/investments`                                     |                4 |                72 |                275 |        23 |                635 |                     5 |
| Patrimônio        | `/wealth`                                          |                3 |                68 |                362 |        20 |                371 |                     3 |
| Configurações     | `/settings`                                        |                0 |                65 |                655 |        61 |               6419 |                     3 |

## Metas por destino (feature 025, design system v2)

A tabela de metas do relatório §1 foi escrita antes desta régua. As metas abaixo usam **as mesmas métricas e as mesmas regras de contagem** deste documento (390×844, tema claro, mesma fixture) e partem do canvas aprovado (Q9) e dos esboços do relatório §6.4. Valores em formato de máquina: [`targets.json`](targets.json) (usado depois para comparar; nenhum teste falha por causa dele). A coluna "Hoje" é a linha de base acima; destinos novos que absorvem telas atuais mostram a soma ou o maior valor delas.

| Destino                      | Absorve                                       |                                         Números na dobra |       Palavras na dobra |                  Palavras na página |                    Controles |                                  Y do 1º valor (px) |        Caixa alta |
| ---------------------------- | --------------------------------------------- | -------------------------------------------------------: | ----------------------: | ----------------------------------: | ---------------------------: | --------------------------------------------------: | ----------------: |
| Início                       | Início                                        |                                        **≤ 9** (hoje 10) |           **≤ 55** (77) |                      **≤ 90** (198) |                **≤ 26** (32) |                                     **≤ 160** (386) |         **0** (0) |
| Extrato                      | Transações                                    | informativo (8; sobe porque a lista aparece na 1ª dobra) |           **≤ 70** (55) |                     **≤ 170** (225) |                **≤ 32** (59) |                                     **≤ 110** (751) |         **0** (0) |
| Planejar                     | Orçamento + Contas fixas + Metas              |                                   **≤ 16** (10 / 4 / 10) | **≤ 70** (77 / 61 / 87) |     **≤ 120** (120 + 72 + 91 = 283) | **≤ 24** (23 + 24 + 15 = 62) |                         **≤ 170** (390 / 681 / 365) |         **0** (0) |
| Patrimônio                   | Patrimônio + Contas e cartões + Investimentos |                                     **≤ 10** (3 / 2 / 4) | **≤ 55** (68 / 92 / 72) | **≤ 150** (362 + 365 + 275 = 1.002) | **≤ 28** (20 + 31 + 23 = 74) |                         **≤ 170** (371 / 452 / 635) | **0** (3 / 2 / 5) |
| Configurações                | Configurações                                 |                                                **0** (0) |           **≤ 40** (65) |                     **≤ 250** (655) |                **≤ 30** (61) | sem valor na 1ª dobra; se houver, **> 600** (6.419) |         **0** (3) |
| Cartão (folha, complementar) | Detalhe do cartão                             |                                             **≤ 10** (7) |           **≤ 45** (67) |                     **≤ 120** (326) |                **≤ 16** (24) |                                     **≤ 180** (396) |         **0** (5) |

### Como as metas foram calibradas

- **Cada valor conta uma vez.** `Money` lê o valor completo em um nó de texto só (`R$ 12.627,90`, para leitor de tela) e deixa as partes atenuadas (`R$`, centavos) em `aria-hidden`; a régua ignora `aria-hidden`, então não há contagem dupla nem valor "partido" em três nós.
- **Início (canvas `Main`).** Na 1ª dobra cabem: resultado (1), entrou e saiu (2), fatura em "Precisa de você" (1) e os valores das primeiras categorias (até 5): **9**. A meta "3 números" do relatório vale para os números de destaque (resultado, entrou, saiu), não para a lista de gastos logo abaixo; a régua não separa os dois. As palavras caem porque somem rótulos em caixa alta, explicações e o "Tudo em dia". O resultado aparece a ~130 px do topo (hoje 386).
- **Extrato (`Extrato`, `DesktopExtrato`).** Os totais do mês ficam acima da lista; a 1ª dobra passa a mostrar lançamentos (hoje só filtros). Por isso "números na dobra" é informativo: subir aqui é o objetivo. Os limites que valem são palavras, controles (uma linha = um controle, sem botões por linha) e Y do 1º valor.
- **Planejar (`Planejar`).** Uma tela com três seções em vez de três telas; o herói "Ainda pode gastar" fica no topo e os limites mostram `gasto / limite` (2 números por linha). Por isso o teto de números é maior que o do Início.
- **Patrimônio (`Patrimonio`).** Herói com o patrimônio líquido, barras de 12 meses e seções planas (contas, investimentos, cartões, outros bens); sem abas e sem caixa alta.
- **Configurações.** Lista curta de ajustes no menu do avatar, sem valores monetários e sem a página de 6.400 px de hoje.
- **Metas qualitativas do relatório §1** mantidas: 4 destinos + "+", cartão com 4 números principais (resultado da fatura, vencimento, disponível e limite), 1 ação para tirar lançamento das somas.

As metas são **estimativas pelo desenho** (o canvas não é medível pela régua). Cada feature 029–034 deve rodar `npm run simplicity:measure` com `SIMPLICITY_OUT` próprio, comparar com `targets.json` e registrar a diferença na sua própria evidência; ajustar uma meta exige justificar aqui.

## Métricas e regras de contagem

Só conta texto renderizado e visível: ignora `aria-hidden="true"`, `hidden`, `display:none`, `visibility:hidden`, `opacity:0` (no elemento ou em qualquer ancestral) e caixas sem área. A dobra é a primeira altura de viewport (0 a 844 px, sem rolar); um trecho de texto conta como "na dobra" se alguma parte dele cruza essa faixa.

- `numbersInFold`: em cada trecho de texto visível na dobra, soma (1) valores monetários `R\$ ?-?[\d.]+,\d{2}`, (2) percentuais (`12%`, `3,5 %`) e (3) números soltos de 2+ dígitos (anos, "13 resultados", dias). Datas `dd/mm` e `dd/mm/aaaa` são removidas antes da contagem (3); valores já contados em (1) e (2) não são recontados.
- `wordsInFold` / `wordsTotal`: palavras (separadas por espaço) com ao menos uma letra ou dígito, na dobra e na página inteira.
- `controls`: `a[href]`, `button`, `input` (exceto `hidden`), `select`, `textarea`, `[role=button]`, `[role=tab]` visíveis e não desabilitados, na página inteira. Um elemento que casa com dois seletores conta uma vez.
- `firstDataY`: distância do topo da página (não da viewport) até o primeiro valor monetário visível; `sem valor` quando a tela não mostra nenhum.
- `uppercaseLabels`: elementos visíveis com texto próprio cujo `text-transform` computado é `uppercase`.

## Observações sobre os dados

- O mock das capturas não cobre `budgets/months`, `investments/returns`, `investments/perimeter-suggestions`, `transactions/summary` e `tags` (respondem 404 e a tela mostraria erro). O teste registra complementos sintéticos para esses endpoints (ver `installSupplementalMocks`); o resto vem do mock das capturas. O teste falha se qualquer chamada `/api/` responder 4xx/5xx.
- O detalhe do cartão usa `/cards/acc-card?month=2026-11&invoiceId=inv-open`: a fixture só tem fatura em novembro/2026 e o relógio do navegador está em dezembro/2026.
- Os valores dependem da data de execução apenas pelo mês exibido; refaça a medição pós-redesign com a mesma fixture para comparar.

## Como rodar de novo

```sh
cd client
npm run simplicity:measure                      # grava em latest.json (ignorado pelo git)
SIMPLICITY_OUT=029-inicio.json npm run simplicity:measure   # grava uma medição nomeada (versionável)
```

Usa `playwright.simplicity.config.ts` (build + preview na porta 4173) e fica fora de `npm run test:e2e`.

## Medição final (035 — Limpeza)

Arquivo: `035-final.json`. Mesma régua, mesma fixture.

| Destino       | Números na dobra | Palavras na dobra      | Palavras na página | Controles | Y do 1º valor | Caixa alta |
| ------------- | ---------------- | ---------------------- | ------------------ | --------- | ------------- | ---------- |
| Início        | 9 (meta ≤9)      | 51 (≤55)               | 65                 | 26        | 158 (≤160)    | 0          |
| Extrato       | 13               | 75 (≤70, não atingida) | 143                | 25        | 110           | 0          |
| Planejar      | 11               | 56                     | 85                 | 24        | 166 (≤170)    | 0          |
| Metas         | 13               | 65                     | 85                 | 24        | 166           | 0          |
| Contas        | 9                | 55                     | 67                 | 17        | 126           | 0          |
| Cartão        | 8                | 67                     | 199                | 22        | 390           | 4          |
| Contas fixas  | 4                | 50                     | 55                 | 18        | 666           | 0          |
| Investimentos | 10               | 48                     | 52                 | 15        | 240           | 0          |
| Patrimônio    | 9                | 52                     | 67                 | 17        | 126           | 0          |
| Configurações | 0                | 44                     | 48                 | 13        | sem valor     | 1          |

Ajustes da 035: o texto só para leitor de tela do anúncio ao vivo do Início e do cabeçalho do mês passou a aparecer apenas depois de uma mudança (antes contava 4 números e 14 palavras logo na carga); o contador de ação da navegação virou `aria-label`; fatura vencida mostra a data em vez da contagem de dias; o total por dia saiu do Extrato; o cabeçalho do mês e o herói ficaram mais compactos.

**Meta não atingida: palavras na dobra do Extrato (75 contra 70).** A régua conta o texto só para leitor de tela de cada valor ("R$ 99,90" = 2 palavras), e a dobra do Extrato é ocupada por lançamentos, que são o conteúdo da tela: cada linha custa cerca de 8 palavras (descrição, conta e valor). Chegar a 70 exigiria esconder lançamentos ou tirar o valor por extenso do leitor de tela, o que piora a acessibilidade. Mantemos 75 (89 antes da 035).
