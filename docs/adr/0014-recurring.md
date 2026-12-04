# ADR-0014 — Previsões recorrentes separadas do realizado

**Status** Aceito para a F07 · **Data** 03/12/2026

## Contexto

O titular quer ver compromissos futuros e reconhecer no extrato o lançamento que os cumpriu. `transaction` guarda fatos realizados; as parcelas de fatura e os agendamentos de importação tratam de outras datas (INV-046, INV-047, INV-048). [Verificação de reuso](../../specs/009-lancamentos-recorrentes/spec.md#verificação-de-reuso)

## Decisão

O módulo `recurring` tem regra, ocorrência, vínculo, histórico e preferência próprios (`V034`). Ele lê o extrato por `TransactionFactService` e a natureza de fatura por `InvoiceReportingService`; não grava transação, pagamento nem reconciliação, e `ModuleBoundaryTest` impõe essa direção.

- **Limite de geração (G1, G4).** Só `[hoje, hoje+N−1]` é materializado, com N de 1 a 90 por titular. `UNIQUE(rule_id, expected_on)` mantém o mesmo ID em reprocessamentos.
- **Recuperação da janela.** `RecurringMaintenanceJob` roda na inicialização e a cada 15 minutos, em lotes de 50 titulares; as leituras também completam uma janela vencida. Depois de uma indisponibilidade, datas passadas não são criadas: o intervalo fica registrado e a agenda mostra “Cobertura parcial”.
- **Vínculo e concorrência (G9).** Índices únicos parciais permitem um vínculo ativo por ocorrência e por lançamento. A confirmação relê os fatos em transação serializável e exige a revisão emitida na prévia.
- **Revisão material.** `transaction_material_revision` avança por gatilho nas colunas em claro e pela aplicação nos campos cifrados. Um fato que muda e volta ao original ainda invalida o vínculo.
- **Referência histórica (G4).** Conta bancária, categoria e lançamento são referências lógicas, sem FK que bloqueie exclusão. No descarte do extrato, as cópias da origem são apagadas e a decisão permanece.
- **Replay (G6).** Comprovantes de comandos F07 carregam a geração de privacidade do titular. Um descarte a avança; repetir a chave devolve `409 RECURRING_RECEIPT_REVOKED`.

## Limitação atual

A fonte de dados não oferece identidade estruturada da contraparte (G8). A tolerância de 5% fica implementada e testada na política, mas as sugestões em produção exigem valor exato. Texto derivado da descrição e ID do provedor não contam como prova de contraparte. A busca manual cobre as diferenças de valor e data.

## Alternativas consideradas

- **Gravar previsões em `transaction`.** Todos os leitores do realizado passariam a precisar excluí-las.
- **Calcular a agenda sem persistir.** Pular, ignorar e associar precisam de uma identidade estável por data.

## Consequências e verificação

A agenda e o resumo custam uma leitura e, quando a janela está vencida, uma escrita. As suítes `Recurring*IT` cobrem calendário, concorrência, importação, cartão, ciclo da regra, revisão, privacidade e invariância do realizado. Operação de chaves e backup está em [operations.md](../operations.md#previsões-recorrentes-f07).
