# Contrato de interface e copy · E01 — Proventos de conta de investimento

Fonte das decisões: [spec FR-020 a FR-036](../spec.md). Esta matriz é fechada: a implementação não acrescenta texto visível às superfícies listadas. Na coluna **Razão**, “decisão” indica o que o texto muda para o titular.

Fatos do código que limitam a copy (verificados em 04/12/2026):
- A aba Proventos não tem filtro de período. `InvestmentsPage` chama `investmentIncome()` sem datas, e a API devolve os últimos 12 meses.
- O formulário manual só é usado dentro do drawer (`embedded`). O texto visível ali é a descrição do drawer.
- O retorno de Transações exibe “Voltar à composição”, texto de Orçamentos.

## 1. Resumo · `InvestmentSummary` (card “Proventos recebidos (12 meses)”)

| Estado | Valor | Rótulo (hint) | Ação | Razão |
| --- | --- | --- | --- | --- |
| Uma origem | `R$ x` | “Instituição” · “Manual” · “Conta de investimento” | — | Origem do número; único fato além do valor. |
| Duas ou mais origens | `R$ x` | “Mais de uma origem” | — | O detalhe por item está na aba Proventos. |
| `UNAVAILABLE` | “—” | oculto | — | O dado não se aplica; sem zero e sem “Não informado”. |

**Removidos** · “Inclui {…}.”, “Não são receita do Dashboard.” (frase incorreta para `BANK`, e não muda decisão), “Não informado”, “origem não informada”, “proventos informados pela instituição”, “proventos manuais”, “instituição e manuais”.
**Mantidos** · O rótulo do card e os demais cards. Os textos dos outros cards (resultado, posições não disponíveis, rodapé de sincronização) ficam fora desta feature.

## 2. Aba Proventos · `InvestmentIncomeSection`

### 2.1 Cabeçalho

| Elemento | Com itens | Sem itens | Razão |
| --- | --- | --- | --- |
| Sobretítulo | “Proventos recebidos” | “Proventos recebidos” | — |
| Valor | `R$ total` | oculto | Sem itens, “R$ 0,00” repetiria o vazio. |
| Legenda | “{início} a {fim}” | oculta | A origem já está em cada linha; o período aparece uma vez. |
| CTA | “Registrar provento” (única CTA primária) | idem | Próximo passo do vazio. |

**Removidos** · o parágrafo “Proventos não entram nas receitas do Dashboard; compõem o resultado estimado quando há custo conhecido.” (aviso geral do módulo), “origem não informada” e a lista de origens na legenda.

### 2.2 Estado vazio (`items.length = 0`)

| Texto (uma frase) | Ação | Razão |
| --- | --- | --- |
| “Nenhum provento entre {início} e {fim}.” | O botão “Registrar provento” do cabeçalho, sem repetir o texto dele | O vazio descreve só o período (FR-029). Não há filtro de período, então o texto não sugere ampliá-lo. |

**Removido** · “Nenhum provento no período.”. O texto não menciona conta, categoria, Dashboard nem limites do módulo.

### 2.3 Linha de provento (tabela desktop e lista mobile)

| Coluna/elemento | PROVIDER | MANUAL | BANK com posição | BANK sem posição |
| --- | --- | --- | --- | --- |
| Ativo | nome da posição (ou “Posição sem nome”) + código | idem | idem | “Posição não identificada” + código extraído, se houver |
| Tipo | rótulo atual de `incomeType` | idem | idem | idem |
| Origem | “Instituição” | “Manual” | “Conta de investimento” + tooltip “Também entra nas receitas do Dashboard.” | idem BANK |
| Selo | — | “Possível duplicidade” quando `possibleDuplicate`; tooltip “Há crédito de R$ {valor} em {DD/MM} na conta de investimento.” | — | — |
| Ações (desktop) | “—” | “Editar”, “Excluir” (fluxo de confirmação atual) | “Abrir lançamento” | “Abrir lançamento” |
| Ações (mobile) | área oculta (sai “Sem ações”) | idem desktop | idem desktop | idem desktop |

- **Por ativo** · A lista vem pronta em `byAsset` da API, com valor, contagem e participação ([api.md](api.md)). O cliente não soma valores, não ordena por valor e não calcula percentual. Grupo sem posição: “Posição não identificada” + código, se houver. A contagem usa `plural()`: “1 lançamento / 2 lançamentos”.
- **Chave de renderização** · `transactionId` para BANK, `id` para MANUAL e chave composta para PROVIDER. Dois BANK sem posição no mesmo dia não colidem.
- **Acessibilidade**
  - “Abrir lançamento” é um link com `aria-label` “Abrir lançamento de {código ou ‘posição não identificada’} de {DD/MM/AAAA}”.
  - O tooltip de origem abre também por foco de teclado, com `aria-describedby`.
  - O selo expõe o tooltip como nome acessível.
  - A lista mobile mantém `aria-label` “Proventos por lançamento”, e a linha secundária inclui a origem.
- **Destino** · `/transactions?transactionId={transactionId}&returnTo=%2Finvestments%3Ftab%3Dincome`, montado com `URLSearchParams`/`encodeURIComponent`. Em Transações, “Voltar para Investimentos” leva à aba Proventos.

## 3. Formulário manual · `InvestmentIncomeForm` no drawer de `InvestmentsPage`

| Elemento | Decisão | Texto final | Razão |
| --- | --- | --- | --- |
| Título do drawer | Manter | “Registrar provento manual” / “Editar provento manual” | — |
| Descrição do drawer | **Remover** | — (sai “Proventos do período.”) | Repete o título e não descreve um registro. |
| Descrição do modo não embutido | **Remover** | — (sai “Use quando a instituição não informar…”) | Aviso geral; não muda decisão. |
| Aviso contextual (`role="status"`) | Novo, só quando houver item `BANK` da mesma posição a até 5 dias da data | “Já há crédito de R$ {valor} em {DD/MM} na conta de investimento para esta posição. Se for o mesmo provento, não é preciso registrá-lo.” + link “Abrir lançamento” | Origem no ponto da decisão de registrar. O ticker já está no campo “Posição”. |
| Erros | Manter | “Selecione a posição do provento.”, “Não foi possível salvar o provento.” | — |

O aviso não bloqueia o envio. Ele some quando a posição ou a data mudam e deixa de haver crédito na janela. A consulta da janela usa chave própria (`['investments', 'income', from, to]`) e não sobrescreve o cache da aba.

## 4. Detalhe da posição · `InvestmentHoldingDrawer`

Sem mudança de texto. “Proventos considerados” passa a incluir os itens `BANK` atribuídos, conforme o valor devolvido pela API.

## 5. Transações · `TransactionsPage`

| `returnTo` | Rótulo do retorno | Destino |
| --- | --- | --- |
| começa com `/budgets` | “Voltar à composição” (mantido) | o próprio `returnTo` |
| `/investments` ou começa com `/investments?` | “Voltar para Investimentos” (novo) | o próprio `returnTo` |
| qualquer outro valor (`https://…`, `//…`, `/outra`) | ignorado; “Voltar para transações” | `/transactions` |

## 6. Fixture de tela preenchida (testes de componente e E2E)

Os stubs (`client/src/test/investmentsApiStub.ts` e `installStub` em `client/e2e/investments.spec.ts`) devem:
- calcular `source` com `BANK` (uma origem → a própria; duas ou mais → `MIXED`; nenhuma → `UNAVAILABLE`) e separar itens por `source`, não por `editable`;
- filtrar `/investments/income` por `from` e `to` quando enviados;
- devolver `transactionId`, `possibleDuplicate` e `byAsset` conforme [api.md](api.md). No stub, `byAsset` é dado de teste; a regra de produção fica no servidor.

Conjunto mínimo para renderizar a aba preenchida:
- um item PROVIDER;
- um MANUAL com `possibleDuplicate`;
- um MANUAL sem `possibleDuplicate`;
- um BANK atribuído;
- um BANK sem posição com código e outro sem código, ambos na mesma data;
- itens em dois meses;
- uma posição com dois lançamentos (plural);
- um nome de posição com cerca de 60 caracteres, para truncamento em 375 px;
- o resumo com `incomeSource = MIXED`.

## 7. Mapa de asserts de copy

| Teste | Presença | Ausência |
| --- | --- | --- |
| `client/src/features/investments/__tests__/InvestmentIncome.test.tsx` | “Conta de investimento”; tooltip “Também entra nas receitas do Dashboard.” só em BANK; “Abrir lançamento” com `href` codificado e `aria-label`; “Posição não identificada” + código; “Por ativo” na ordem e com os valores e percentuais de `byAsset`; “Possível duplicidade” + tooltip; aviso contextual do formulário com link; legenda só com o período; vazio “Nenhum provento entre … e ….” | “Editar”/“Excluir” em item BANK; tooltip de Dashboard em PROVIDER/MANUAL; “Sem ações”; “Proventos do período.”; “Use quando a instituição não informar”; ticker no aviso; “corrija o lançamento”; aviso sem crédito na janela; “R$ 0,00” e legenda no vazio; “amplie o período”; nomes de origem na legenda |
| `client/src/features/investments/__tests__/InvestmentsDashboard.test.tsx` | Rótulos “Instituição”, “Conta de investimento”, “Mais de uma origem” no card; “—” em `UNAVAILABLE`; vazio do período (substitui o assert atual de “Nenhum provento no período”) | “Não são receita do Dashboard”; “Inclui”; “Não informado”; “origem não informada”; “Proventos não entram nas receitas do Dashboard”; “Nenhum provento no período.”; regex de jargão `/autoritativ\|domínio\|frescor\|evidência\|snapshot\|perímetro\|índice\|atribuição\|quitação\|recorte\|fallback\|backfill\|taxonomia/i` e `/inventad\|não inventa\|não é tratada como zero/i` na aba Proventos e no resumo |
| `client/src/features/transactions/__tests__/Transactions.test.tsx` (deep link) | `returnTo=%2Finvestments%3Ftab%3Dincome` mostra “Voltar para Investimentos” com `href` `/investments?tab=income`; `/budgets` mantém “Voltar à composição” | “Voltar à composição” vindo de Investimentos; `returnTo` fora da lista branca |
| `client/e2e/investments.spec.ts` | Fluxo item BANK → “Abrir lançamento” → detalhe → “Voltar para Investimentos” → aba Proventos; vazio do período; axe e teclado na aba Proventos | “Nenhum provento no período” e “amplie o período” (o teste `explica ausência de proventos sem inventar dados` é renomeado para “mostra o período quando não há proventos”) |
