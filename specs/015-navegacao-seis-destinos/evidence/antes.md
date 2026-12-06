# Linha de base — antes da F11

Data: 2026-12-05 · Commit de partida: `940ad88` · Cliente: SPA em pt-BR, dados sintéticos do banco fictício de `client/screenshots/`.

## Destinos e passos

| Área             | Itens no menu anterior                                         | Passos até a área | Passos até uma ação da área |
| ---------------- | -------------------------------------------------------------- | ----------------- | --------------------------- |
| Início           | 1                                                              | 1 (Início)        | 1                           |
| Movimentações    | 2 (Transações, Reconciliação)                                  | 1                 | 1                           |
| Contas e cartões | 2 (Contas, Cartões)                                            | 1                 | 2 (Cartões → cartão)        |
| Planejamento     | 5 (Metas, Orçamento, Previsões, Investimentos, Patrimônio)     | 1                 | 2–3                         |
| Configurações    | 5 (Instituições, Categorias, Preferências, Privacidade, Conta) | 1                 | 2–4                         |

Total anterior: **15 destinos em 5 grupos**. No celular, a navegação exigia abrir uma gaveta e expandir o grupo da rota.

## Termos técnicos na primeira dobra

| Contexto                       | Texto anterior                                         |
| ------------------------------ | ------------------------------------------------------ |
| Fila de transferências         | Reconciliação                                          |
| Recorrências                   | Previsões                                              |
| Fatura da instituição          | Bill / Bill oficial                                    |
| Origem e abrangência dos dados | Cobertura                                              |
| Conta usada por aportes        | Perímetro de investimento / Conta para investimentos   |
| Saldos reservados              | Saldo reservado: tratamento / Tratamento no patrimônio |

## Recorte sintético usado na comparação

- Início: resultado `R$ 12.627,90`, receitas `R$ 16.200,00`, despesas `R$ 3.572,10`.
- Contas: saldo consolidado `R$ 6.682,10` para 2 contas ativas em BRL.
- Cartões: saldo devedor `R$ 1.070,00`; fatura aberta `R$ 220,00`.
- Investimentos: valor atual `R$ 1.500,00`, proventos `R$ 12,50`, aportes `R$ 50,00`.
- Patrimônio: ativos `R$ 266.682,10`, passivos `R$ 13.070,00`, líquido `R$ 253.612,10`.

## Capturas

As capturas do estado anterior disponíveis no repositório são as de `client/screenshots-output/` (manifesto e telas de 360, 390, 768, 1280 e 1440 px, temas claro e escuro). As superfícies afetadas — Início, Contas, Cartões, Planejamento, Investimentos, Configurações — estão entre elas. Nenhum nome de instituição, saldo ou credencial real foi usado; o banco fictício é o mesmo de `client/screenshots/db.ts`.
