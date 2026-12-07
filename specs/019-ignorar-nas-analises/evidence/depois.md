# Evidência — fluxo depois da F15

Cenário sintético: compras de **R$ 80** e **R$ 20** na categoria `Café`, fatura
de **R$ 100** vencendo em novembro, orçamento de **R$ 150**. Duas movimentações
marcadas em páginas distintas para a contagem de ignoradas.

## Passos executados

1. Em **Transações** (`/transactions`), abrir o menu `⋯` da compra de R$ 80.
2. Escolher **Ignorar nas análises**. A linha passa a exibir **Ignorada**
   esmaecida e o botão fica ocupado durante a gravação.
3. Conferir o mesmo mês em **Início**, **Transações**, categoria, composição e
   **Orçamento**: saídas R$ 100 → R$ 20; disponível do orçamento R$ 50 → R$ 130.
4. Abrir o detalhe da compra, conferir o badge **Ignorada nas análises** e a
   explicação de que extrato/saldo/fatura não mudam; escolher **Incluir nas
   análises** e confirmar R$ 20 → R$ 100 e disponível R$ 130 → R$ 50.
5. Repetir em uma receita bancária de R$ 50 e em prévia de fatura paga; conferir
   saldo e total da fatura inalterados.
6. Abrir **Mais filtros → Ignoradas nas análises**, aplicar e reabrir a URL:
   lista e resumo mantêm o recorte; o chip é removível.
7. Selecionar duas transações em páginas distintas e conferir “2 ignoradas nas
   análises” na barra mesmo com paginação.
8. Em uma seleção mista, usar **Ignorar nas análises** / **Incluir nas análises**
   na barra de lote; conferir “Já nesse estado”, aplicar, editar um item e
   desfazer dentro de 24 h.
9. Percorrer por teclado, em 320/375/768/1280 px, temas claro e escuro, com
   máscara de valores ativa.

## Conceitos visíveis

- Rótulo textual **Ignorada** na linha e **Ignorada nas análises** no detalhe.
- Ação reversível explícita no menu e no detalhe.
- Barra: “1 ignorada”/“N ignoradas nas análises”.
- Filtro persistente **Ignoradas nas análises** e chip ativo.
- Composições: motivo **Ignorada nas análises**.
- Lote: estado pretendido, “Serão alterados”, “Protegidos”, “Já nesse estado” e
  motivo de undo pulado.

## Resultado observado

| Verificação | Antes | Depois de ignorar R$ 80 | Depois de incluir |
| --- | --- | --- | --- |
| Saídas analisadas | R$ 100,00 | R$ 20,00 | R$ 100,00 |
| Disponível do orçamento | R$ 50,00 | R$ 130,00 | R$ 50,00 |
| Fatura | R$ 100,00 | R$ 100,00 | R$ 100,00 |
| Saldo observado | inalterado | inalterado | inalterado |
| Linha no extrato | visível | visível e marcada | visível |
| Contagem | — | 1 ignorada | 0 ignoradas |

## Capturas sintéticas (estado textual)

```text
Transações · nov/2026
[ ] Café Centro      Café · 10/10/2026 · Cartão Alfa · Despesa   -R$ 80,00  [Ignorada]
[ ] Café Centro      Café · 20/10/2026 · Cartão Alfa · Despesa   -R$ 20,00

Totais do filtro · 2 ignoradas nas análises
Entradas R$ 0,00 · Saídas R$ 20,00 · Resultado -R$ 20,00
```

```text
Detalhe da transação
Café Centro  -R$ 80,00
[Ignorada nas análises] [Manual]
Participação nas análises
Esta transação está fora do resultado pessoal. O extrato, o saldo e a fatura
continuam iguais.
[ Incluir nas análises ]
```

Destinos de navegação preservados: **seis** (Início, Transações, Carteira,
Orçamento, Categorias e Configurações).

Validação por interface: `e2e/transactions-totals.spec.ts` (10 cenários),
`e2e/categorization.spec.ts` e `e2e/financial-regression.spec.ts` (16 cenários)
e `e2e/a11y-app.spec.ts` (57 cenários, incluindo axe e teclado) passaram em
06–07/12/2026.
