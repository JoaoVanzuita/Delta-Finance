# Evidência — comparação antes/depois (T026)

Data: 06/12/2026. Comparação com a baseline de `evidence/antes.md`. Valores
sintéticos: café de **R$ 12,50**, receita de **R$ 30,00** e transferência de
**R$ 100,00** entre contas próprias em BRL.

## Passos até registrar

| Origem | Largura | Antes | Depois |
| --- | --- | --- | --- |
| Início (`/dashboard`) | 375 px | 6 passos, com navegação até Transações e formulário completo | 1 ação para abrir o “+”, preencher conta/valor/descrição e salvar; permanece no Início |
| Início (`/dashboard`) | 1280 px | 5 passos | 1 ação em “Novo”, sem trocar de página |
| Transações (`/transactions`) | 375 px | 4 passos | 1 ação no “+” global; filtros e mês ficam intactos |
| Transações (`/transactions`) | 1280 px | 3 passos | 1 ação em “Novo”; mês e filtros preservados |

Depois do sucesso, a confirmação “Lançamento registrado.” é anunciada e o painel
fecha. A CTA “Formulário completo” em Transações continua abrindo
`/transactions/new` (acesso direto preservado); “Mais opções” abre o mesmo
formulário no painel, sem segundo diálogo.

## Verificações executadas

- `e2e/quick-entry.spec.ts` (9 testes): seis destinos em uma ação, café em
  375 px, receita e transferência com duas pernas de efeito consolidado zero,
  resposta perdida com repetição explícita do mesmo corpo/chave, última conta,
  isolamento de titular, descarte de rascunho, uma única submissão no modo
  completo e ausência de valores/descrição na URL e no `localStorage`.
- `e2e/a11y-app.spec.ts` (8 combinações de largura × tema): axe sem violações em
  320, 375, 768 e 1280 px, claro e escuro; foco contido no painel; Escape
  devolve o foco; máscara de valores ativa em 320/375 px.
- `src/components/layout/__tests__/AppShell.test.tsx`: um único acionador por
  largura, `N` abre, e é ignorado com digitação, IME, modificadores, repetição,
  sobreposição aberta ou preferência desligada.
- `src/features/transactions/__tests__/QuickEntryDrawer.test.tsx`: validação,
  data de São Paulo, conta importada, transferência elegível, sucesso, falha,
  retry com mesmo par e chave nova para compra idêntica.
- `src/features/transactions/__tests__/ManualEntryForm.test.tsx`: continuidade
  do rascunho, campos avançados, motivo ≤500, observações ≤2.000 e vínculo de
  reembolso.
- API: `ManualEntriesIT` e `IdempotencyIT` cobrem receita/despesa/transferência
  repetidas, duas pernas, 409 por corpo divergente, conta de outro titular,
  moeda incompatível e saldo importado.
- PWA: `e2e/pwa.spec.ts` confirma manifesto/ícones/worker, lista fechada,
  ausência de API no cache, shell offline, nenhum POST reenviado e limpeza em
  duas abas.

## Saldos e totais sintéticos

| Conta | Antes | Depois |
| --- | --- | --- |
| Carteira (MANUAL, BRL) | R$ 100,00 | R$ 87,50 após o café |
| Conta Casa (MANUAL, BRL) | R$ 500,00 | R$ 600,00 após receber a transferência de R$ 100,00 |
| Conta Banco (IMPORTED, BRL) | R$ 900,00 informado pelo banco | R$ 900,00; lançamento manual entra no histórico, mas não ajusta o saldo do banco |

Totais do café: receitas R$ 0,00, despesas R$ 12,50, consolidado −R$ 12,50.
Transferência: saída −R$ 100,00 e entrada +R$ 100,00; receitas e despesas
consolidadas variam R$ 0,00.

## Capturas

As capturas de tela não foram anexadas neste ambiente. Os artefatos do
Playwright (`test-results/` e `playwright-report/`) ficam disponíveis após
`npm run test:e2e`; a matriz de axe é reproduzível sem dados reais.
