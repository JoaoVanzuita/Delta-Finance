-- F15: preferência pessoal de participação nas análises.
--
-- A escolha é um metadado operacional em claro, por transação, e não altera o fato financeiro:
-- extrato, saldo, fatura e histórico continuam intactos. A coluna nasce false para todos os
-- registros existentes, sem backfill por lançamento.

alter table transaction
    add column excluded_from_analysis boolean not null default false;

comment on column transaction.excluded_from_analysis is
    'Preferência local do titular: true retira a transação e seus espelhos das análises.';

-- O índice cobre o filtro "Ignoradas" e a contagem do recorte sem varrer o histórico completo.
create index transaction_user_excluded_ix
    on transaction (user_id)
    where excluded_from_analysis;

-- A correção individual passa a registrar a mudança da marca com valores cifrados.
alter table transaction_correction drop constraint transaction_correction_field_ck;
alter table transaction_correction
    add constraint transaction_correction_field_ck
    check (field_name = any (array[
        'description'::text,
        'postedOn'::text,
        'amount'::text,
        'category'::text,
        'notes'::text,
        'relatedTransactionId'::text,
        'excludedFromAnalysis'::text]));

-- Lote de exclusão das análises: aceita SET_EXCLUDED, um alvo booleano e nenhuma categoria.
alter table categorization_batch alter column category_id drop not null;
alter table categorization_batch
    add column target_excluded_from_analysis boolean;

alter table categorization_batch drop constraint categorization_batch_mode_ck;
alter table categorization_batch
    add constraint categorization_batch_mode_ck
    check (mode in ('SIMILAR', 'SELECTION', 'ALL_FILTER', 'RULE', 'SET_EXCLUDED'));

alter table categorization_batch
    add constraint categorization_batch_set_excluded_ck
    check (
        (mode = 'SET_EXCLUDED'
            and target_excluded_from_analysis is not null
            and category_id is null
            and rule_id is null)
        or (mode <> 'SET_EXCLUDED'
            and category_id is not null
            and target_excluded_from_analysis is null));

-- Estado anterior de cada candidato do novo modo; nulo nos itens dos lotes legados.
alter table categorization_batch_item
    add column previous_excluded_from_analysis boolean;

comment on column categorization_batch.target_excluded_from_analysis is
    'Alvo imutável do lote SET_EXCLUDED; nulo nos modos de categoria.';
comment on column categorization_batch_item.previous_excluded_from_analysis is
    'Estado da marca antes do lote SET_EXCLUDED, para desfazer seletivamente.';
