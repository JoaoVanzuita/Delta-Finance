# Especificação F29 — Início v2

**Feature** `029-inicio-v2` · **Data** 09/12/2026 · **Estado** Implementada · **Dependência** F25, F26, F27, F30 · **Plano** `docs/plans/Delta Finance — Refatoração de produto e UI (plano técnico).md`, seção 029 (R24, R25) · **Referência visual** canvas aprovado (Q9): `Main`, `DesktopInicio`, `InicioEscuro`, `DesktopInicioEscuro`

O Início atual empilha resultado, filtros, análise, posições e atenção. Esta entrega o reduz a uma tela por mês, montada só com os componentes do design system v2.

## Cenários de uso e aceitação

### US1 — Ver o mês de relance (P1, MVP)

1. `MonthHeader` troca o mês; `HeroFigure` mostra “Sobrou” (ou “Faltou” com o valor absoluto) com entrou e saiu; `Sparkbars` mostra seis meses e cada barra seleciona o mês.
2. Top 5 categorias do mês com `MeterBar` relativa à maior; cada linha e “Ver todas” abrem o Extrato do mesmo mês (e categoria).
3. Cartões: fatura do mês, limite disponível e atraso vêm de `/cards/overview` (F30).
4. Desktop: grade de 3 colunas como no canvas.
5. Despesas desconhecidas mostram “Resultado” sem valor e link para as conexões; cobertura parcial mostra “Dados parciais”.

### US2 — Saber o que precisa de ação (P1)

“Precisa de você” (R25) lista só fatura vencendo/vencida, itens “A confirmar” e conexão que precisa de nova autorização; cada um é uma linha com uma ação. Falha temporária e estado de sincronização ficam no selo do casco. Sem itens o bloco não existe (sem “Tudo em dia”). “Ainda pode gastar” (limite geral do mês) aparece só com limite.

### US3 — Início sem excesso (P1)

Saem: “Mais filtros”, “Ver análise” (donut e evolução), chip de período, “Atualizar dados”, “Tudo em dia” e o botão “Ocultar valores” (agora no menu do avatar, F26). Saldo e dívida consolidados saem do Início (Patrimônio, F33).

### US4 — Mês único (P1, correção)

**Investigação do desencontro** chip “01/10 a 31/10” × seletor em dezembro × barras (`10-dashboard--390-light.png`): o código lia o período de `summary.periodStart/End` para o chip, mas pedia o resumo com `from/to` do mês escolhido; o servidor ecoa o período pedido (`ReportingService.summaryWithRevision`). A divergência vinha do mock de e2e (`e2e/mocks/mockApi.ts`), que responde sempre 2026-10-01..31. Não era bug de produção; a página nova não exibe período do servidor e deriva título, resumo, categorias e barras do mesmo `month`. `from/to/period` na URL são ignorados. Regressão: `HomePage.test.tsx` e `dashboard.spec.ts` verificam as consultas.

## Decisões

- Só o mês civil manda; sem modos semana/ano/intervalo no Início.
- Sem rota paralela (Q10): `/dashboard` aponta para `HomePage` e os componentes sem uso foram removidos.
- Tom neutro nos ícones e barras de categoria (Q7); vermelho só para “Faltou”, atraso e estouro.
- `h1` “Início” oculto visualmente; o mês é `h2`.
- A prova de vazio (`/reports/entries?limit=1`) permanece para distinguir mês sem movimento de resultado zero.
- Selo de frescor/cobertura saiu do Início; vale o do casco.

## Medição de simplicidade (390×844, claro, fixture e2e; `e2e/simplicity/baseline/029-inicio.json`)

| Métrica | Meta | Antes | Depois | Meta |
| --- | ---: | ---: | ---: | :-: |
| Números na dobra | ≤ 9 | 10 | 13 | não |
| Palavras na dobra | ≤ 55 | 77 | 66 | não |
| Palavras na página | ≤ 90 | 198 | 83 | sim |
| Controles | ≤ 26 | 32 | 25 | sim |
| Y do 1º valor (px) | ≤ 160 | 386 | 145 | sim |
| Caixa alta | 0 | 0 | 0 | sim |

Os números ficam acima porque a fixture traz fatura vencida (“73 dias”), limite geral (“Ainda pode gastar”) e o selo/menu do casco entram na contagem, além dos cinco gastos previstos pela meta. Fica como pendência de ajuste fino (por exemplo, recolher “Ainda pode gastar” em linha única ou reduzir textos do casco) na F35.
