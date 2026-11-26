-- F04: proveniência da categoria na transação (schema aditivo).
--
-- Nenhuma origem é inventada para legado: apenas USER_OVERRIDE demonstrável (manual ou categoria
-- editada) é marcado. Importados não editados permanecem NULL e a UI mostra "Origem não
-- registrada (histórico)". A categoria bruta do provedor é cifrada.

alter table transaction add column category_source varchar(24);
alter table transaction add column category_rule_id uuid;
alter table transaction add column category_rule_version integer;
alter table transaction add column provider_category_enc bytea;

alter table transaction
    add constraint transaction_category_source_ck
    check (category_source is null or category_source in
        ('PROVIDER', 'DEFAULT_TAXONOMY', 'USER_RULE', 'USER_OVERRIDE'));

alter table transaction
    add constraint transaction_category_rule_version_ck
    check (category_rule_version is null or category_rule_version >= 1);

alter table transaction
    add constraint transaction_category_rule_fk
    foreign key (user_id, category_rule_id) references categorization_rule (user_id, id)
    on delete set null (category_rule_id);

alter table transaction
    add constraint transaction_user_rule_requires_rule_ck
    check (category_source is distinct from 'USER_RULE'
        or (category_rule_id is not null and category_rule_version is not null));

alter table transaction
    add constraint transaction_user_override_clears_rule_ck
    check (category_source is distinct from 'USER_OVERRIDE'
        or (category_rule_id is null and category_rule_version is null));

create index transaction_category_source_ix on transaction (user_id, category_source);

-- Legado demonstrável: criado manualmente ou com categoria marcada em edited_fields.
update transaction
   set category_source = 'USER_OVERRIDE'
 where category_id is not null
   and (source = 'MANUAL' or 'category' = any (edited_fields));

comment on column transaction.category_source is
    'PROVIDER, DEFAULT_TAXONOMY, USER_RULE ou USER_OVERRIDE; NULL = legado não registrado.';
comment on column transaction.provider_category_enc is
    'Categoria bruta do provedor cifrada (AAD por transação); preservada para auditoria.';
