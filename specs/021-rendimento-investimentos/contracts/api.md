# Recorte de contrato — F17

Proposta para integração posterior ao [OpenAPI canônico](../../001-finance/contracts/openapi.yaml). Base `/api/v1`, sessão obrigatória, identificadores locais UUID e ProblemDetail conforme o contrato vigente. Escritas exigem o cabeçalho CSRF vigente. Valores financeiros são strings decimais com ponto. Ausência é null. O frontend apresenta números no locale pt-BR.

## GET /investments/returns

| Query | Semântica |
| --- | --- |
| to | Mês civil inclusivo YYYY-MM. Padrão é o mês corrente em America/Sao_Paulo. |
| from | Mês civil inclusivo YYYY-MM. Se omitido, começar no primeiro mês calculável dentro dos 36 meses anteriores a to. Sem base calculável, retornar a linha do mês escolhido com sua cobertura. |
| assetClass | Opcional. Valores conhecidos FII, ACAO, BDR, DERIVATIVO, RENDA_FIXA, FUNDO, ETF, TITULO, COE e OUTRO, além de classes personalizadas existentes para o titular. Omitir para a carteira inteira. Validar contra as classes do titular; se o cliente preferir o enum fechado, classes fora dele são agrupadas em OUTRO. |

Rejeitar mês inválido, mês futuro, intervalo invertido, classe inválida ou intervalo superior a 36 meses com `VALIDATION_FAILED` (422). Com limites explícitos, responder 200 com uma linha por mês solicitado, em ordem crescente, mesmo quando faltam observações. Consultar a base anterior a from sem incluí-la como rendimento da série. Sem qualquer base histórica, a UI pode consultar um mês anterior explicitamente pelo seletor.

**Exemplo de resposta 200** para um mês fechado com preferência pessoal.

```json
{
  "from": "2026-11",
  "to": "2026-11",
  "assetClass": null,
  "currency": "BRL",
  "preference": {"referenceLabel": "Cofrinho", "referenceMonthlyRate": "0.800000"},
  "months": [{
    "month": "2026-11", "startDate": "2026-10-31", "endDate": "2026-11-30",
    "throughToday": false,
    "startValue": "50000.00", "endValue": "50000.00", "netApplied": "0.00",
    "income": "400.00", "appreciation": "0.00", "gain": "400.00",
    "rate": "0.800000", "reference": "0.800000", "differencePp": "0.000000",
    "quality": "COMPLETE", "reasons": []
  }],
  "accumulated": {"from": "2026-11", "to": "2026-11", "rate": "0.800000", "quality": "COMPLETE"}
}
```

- Todas as chaves do exemplo são estáveis. preference e reference são null até o titular salvar sua referência. differencePp = rate − reference, em pontos percentuais, com seis casas; é null quando falta rate ou reference. rate null significa indisponível; rate 0.000000 significa zero conhecido. A linha mensal usa percentuais em pontos percentuais. O acumulado compõe apenas o rendimento e abrange do from efetivo até to; quando from é omitido, o from efetivo é o primeiro mês calculável dentro da janela máxima.
- startDate identifica a observação inicial efetiva, ou null. endDate identifica o corte civil solicitado, limitado a hoje. throughToday indica mês em curso. Montantes e taxas aceitam null conforme a [matriz de cobertura](../data-model.md#cobertura-e-valores-ausentes). Motivos aplicáveis podem coexistir. Usar `NO_OPENING_VALUE`, `MISSING_SNAPSHOT`, `PARTIAL_PERIOD`, `POSITION_UNAVAILABLE`, `FOREIGN_CURRENCY`, `INCOMPLETE_FLOWS`, `CLASS_UNATTRIBUTED`, `STALE_POSITION` e `INVALID_RATE_BASE`. Dados pessoais e mensagens do provedor ficam fora desses códigos. Os motivos seguem a [tabela de motivos](../data-model.md#motivos-de-cobertura); `STALE_POSITION` usa o limiar definido no ADR 0022.
- quality usa COMPLETE, PARTIAL ou UNAVAILABLE. No acumulado, rate null em qualquer mês solicitado produz rate null e PARTIAL se houver alguma taxa disponível, UNAVAILABLE se nenhuma existir; rate 0.000000 não interrompe. A razão da lacuna consta na respectiva linha. Um intervalo somente até hoje pode ter taxa calculável e cobertura temporal parcial no acumulado.
- Respostas 401 para sessão ausente. Resultados vazios e cobertura insuficiente são estados da leitura 200. Falha operacional de leitura responde 500 com INTERNAL_ERROR; validação de parâmetros responde 422 com VALIDATION_FAILED. Não aceitar userId como entrada.

### Erros estáveis

| Situação | Status | code |
| --- | --- | --- |
| Mês inválido ou futuro, intervalo invertido ou maior que 36 meses, classe inválida | 422 | VALIDATION_FAILED |
| Falha operacional de leitura | 500 | INTERNAL_ERROR |
| Sessão ausente | 401 | UNAUTHENTICATED |
| CSRF inválido | 403 | CSRF_INVALID |

## PUT /investments/preferences

Corpo completo com `referenceLabel` (obrigatório, 1–80 caracteres após trim) e `referenceMonthlyRate` (string decimal finita obrigatória em pontos percentuais, até seis casas, mínimo −100). Exemplo: `{"referenceLabel":"Cofrinho","referenceMonthlyRate":"0.80"}`. Resposta 200 com ambos os campos normalizados. Repetir a escrita mantém a mesma preferência. Aplicar validação de campos e ProblemDetail, 401 sem sessão e 403 para CSRF inválido. A leitura seguinte de /returns devolve a referência vigente, inclusive para mês sem resultado.

## GET /investments/perimeter-suggestions

Resposta 200 com `items`, uma lista de objetos `{connectionId, accounts:[{accountId, displayName}]}`. Cada conta aparece apenas em sua conexão. Devolver somente grupos com candidatas, `{"items":[]}` se não houver nenhuma e 401 sem sessão. Usar nome de exibição já disponível ao titular. O DTO usa IDs locais e dispensa número integral de conta, credencial e itemId. Só considerar conexões com `ProviderInvestmentSync.scope = AVAILABLE` e `resourceCount > 0`; `products` não é prova. Estados `UNKNOWN`, `ERROR`, `NOT_SHARED` e `PENDING_AUTHORIZATION` não geram sugestão.

## PUT /accounts/{id}/investment existente

Enviar `{"investmentAccount":true}` para a conta selecionada. O contrato existente responde 200 com Account e 404 indistinguível para ID inexistente ou alheio. Depois de confirmar, atualizar sugestões, rendimentos, proventos, aportes e dados de Contas. A tela permite refazer a leitura se a conta deixar de ser elegível durante a interação. A desmarcação continua disponível em Contas.
