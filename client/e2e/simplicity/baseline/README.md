# Linha de base de simplicidade

Medição da interface **antes do redesign**, para comparar depois. Viewport 390×844, tema claro, dados fictícios das capturas (`client/screenshots/db.ts`, via `installMockApi` + `seedDb`), sem backend real. Resultado bruto: [`baseline-2026-12-08.json`](baseline-2026-12-08.json).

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
npm run simplicity:measure                      # sobrescreve baseline-2026-12-08.json
SIMPLICITY_OUT=depois-redesign.json npm run simplicity:measure   # grava em outro arquivo
```

Usa `playwright.simplicity.config.ts` (build + preview na porta 4173) e fica fora de `npm run test:e2e`.
