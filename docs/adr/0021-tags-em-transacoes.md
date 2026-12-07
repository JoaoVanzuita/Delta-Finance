# ADR-0021 — Tags em transações sem duplicar o fato econômico

**Status:** Aceita · **Data:** 07/12/2026 · **Contexto:** F16 / F08 / F15

## Contexto

O titular precisava somar compras de categorias diferentes sob um mesmo rótulo,
como “café”, e ainda cruzar o mesmo lançamento com “trabalho”. Reutilizar
categorias perderia a classificação financeira; duplicar transações duplicaria o
fato econômico; filtrar no cliente perderia totais, exclusões e paginação.

## Decisão

1. **Catálogo próprio por titular.** `tag` guarda nome cifrado, HMAC de igualdade,
   cor e arquivamento. A unicidade `(user_id, name_hmac)` cobre ativas e
   arquivadas; excluir fisicamente libera o nome. Não há backfill.
2. **Vínculo N:N com FKs compostas.** `transaction_tag` usa PK
   `(transaction_id, tag_id)` e FKs `(user_id, transaction_id)` e
   `(user_id, tag_id)`, ambas com cascata. O banco impede vínculo cruzado entre
   titulares e a exclusão de uma tag remove apenas seus vínculos.
3. **A tag pertence à origem.** Lista, resumo, série e drill-down aplicam
   `EXISTS` pelo vínculo da transação de origem antes de contar, paginar, ratear
   e limitar créditos. Parcelas consultam a associação da compra; uma linha
   sintética sem transação fica fora do recorte. Nenhuma tag é propagada por
   reembolso, transferência ou pagamento de fatura.
4. **Substituição integral e serializada.** O `PUT` valida todos os IDs antes de
   gravar, bloqueia o lançamento, calcula o delta e incrementa a versão somente
   quando o conjunto muda. Repetir o conjunto é idempotente. A mesma disciplina é
   usada por apply/undo de lotes.
5. **Ciclo de vida explícito.** Arquivar preserva identidade e vínculos; adicionar
   uma tag arquivada exige reativação, manter/remover o vínculo é permitido.
   Excluir remove o catálogo e as associações numa transação. Um lote revalida o
   alvo; tag removida torna a aplicação obsoleta e nunca é recriada pelo undo.
6. **Privacidade pela mesma fronteira.** Nome em AES-GCM com AAD individual e
   HMAC escopado; exportação relational, tombstone de conta e rotação de chaves
   seguem os mecanismos existentes. A troca da chave HMAC exige reindexar
   `name_hmac` com as escritas de nome bloqueadas.

## Consequências

- O mesmo lançamento pode ser somado uma vez em cada recorte de tag, sem
  duplicação econômica nem alteração de categoria.
- A projeção analítica ganha um predicado de existência; filtros existentes,
  busca, `toConfirm`, F15 e cursores continuam combináveis.
- A UI precisa carregar chips em conjunto e distinguir ausência de dados, erro e
  cobertura parcial; a API precisa de 404 indistinguível para tag alheia.
- Lotes herdam prévia, retry e undo, mas exigem `target_tag_id` histórico,
  `previous_tag_present` por item e validação do alvo em apply/undo.
