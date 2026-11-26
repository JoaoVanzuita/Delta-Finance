-- F04 convergência: versão da regra no lote, versão anterior no item e motivo auditável.
--
-- Aditivo. Não altera dados financeiros nem migrations aplicadas. A versão da regra é usada
-- para detectar preview obsoleto e para restaurar a proveniência exata no undo/revert.

alter table categorization_batch add column rule_definition_version integer;
alter table categorization_batch_item add column previous_rule_version integer;
alter table transaction_correction add column reason_enc bytea;

alter table categorization_batch
    add constraint categorization_batch_rule_version_ck
    check (rule_definition_version is null or rule_definition_version >= 1);

alter table categorization_batch_item
    add constraint categorization_batch_item_previous_rule_version_ck
    check (previous_rule_version is null or previous_rule_version >= 1);

comment on column categorization_batch.rule_definition_version is
    'Versão da regra exibida no preview; usada para stale detection e USER_RULE.';
comment on column categorization_batch_item.previous_rule_version is
    'Versão da regra antes do lote, para restaurar USER_RULE no undo.';
comment on column transaction_correction.reason_enc is
    'Motivo opcional cifrado da correção de categoria.';
