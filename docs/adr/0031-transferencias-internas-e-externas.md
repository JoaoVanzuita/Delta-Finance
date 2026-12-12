# ADR-0031 — Transferências internas e externas

**Status:** Aceita · **Data:** 12/12/2026 · **Contexto:** ADR-0026 (R8)

## Contexto

"Transferências" (movimento do titular entre as próprias contas, corretora e cofrinho) e "Pix e transferências" (Pix/TED com terceiros) pareciam redundantes, e o extrato não dizia de onde o dinheiro saiu nem para onde foi. Além disso, o espelho sem nome do cofrinho ("Dinheiro retirado"/"Dinheiro reservado"), quando a linha real não vinha no lote, entrava como receita.

## Decisão

1. **Nomes.** A categoria `transferencias` (`TRANSFER`, fora das somas) passa a se chamar **Transferências internas**; a `transferencias_externas` (despesa/receita de terceiros) passa a se chamar **Transferências**. As chaves não mudam. Não há migração: os nomes valem para categorias criadas em dados novos (reimportação). O grupo `TRANSFER` na tela de categorias vira "Movimentos internos".
2. **Extrato.** `TransactionView.transfer` (`direction`, `counterpartKind` = `ACCOUNT | RESERVE | UNCONNECTED`, `counterpartAccountId`) é derivado na leitura, nunca persistido. Cada perna continua sendo uma linha; a linha usa o tom `sky`, o ícone de setas, valor neutro e o subtítulo "Origem → Destino". Só pares **confirmados** nomeiam a conta; pagamento de fatura fica de fora.
3. **Cofrinho.** `CategoryTaxonomy.isReserveMovementDescription` reconhece a linha real e o espelho; ambos são transferência interna.

## Consequências

- Mudou o nome de exibição de duas categorias; o texto "Pix e transferências" só sobrevive como apelido reconhecido na taxonomia.
- Bancos de dados antigos mantêm os nomes antigos até serem recriados (decisão do titular: zerar e reimportar).

## Revisão (12/12/2026)

- **Nome da interna.** `transferencias` passa a se chamar **Entre minhas contas**, para não ser confundida com **Transferências** (Pix/TED com terceiros, despesa). A chave e o tipo não mudam. Diferente da decisão original, bancos que já tinham a categoria a recebem renomeada na próxima leitura (`CategoryService.syncPredefinedName`), sem migração em lote; se o nome novo já existir como categoria do titular, o nome antigo é mantido. O nome antigo continua reconhecido na taxonomia e na identidade visual.
- **Planejar.** A lista "Por categoria" só traz categorias de despesa. Exclusões do gasto (entradas, transferências próprias, aportes, pagamentos de fatura) deixam de criar linhas de Rendimentos, Entre minhas contas, Investimentos ou Sem categoria.
