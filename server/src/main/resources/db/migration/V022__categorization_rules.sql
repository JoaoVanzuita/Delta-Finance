-- F04: regras locais de categorização (schema aditivo).
--
-- Nome e condição são cifrados (AES-GCM) e nunca aparecem em log, telemetria ou exportação.
-- A regra é escopada por usuário; categoria/conta usam FK composta com (user_id, id).

create table categorization_rule (
    id uuid not null,
    user_id uuid not null,
    name_enc bytea not null,
    matcher_kind varchar(16),
    matcher_value_enc bytea,
    category_id uuid not null,
    account_id uuid,
    transaction_type varchar(16),
    priority integer not null default 500,
    definition_version integer not null default 1,
    active boolean not null default true,
    deleted_at timestamptz,
    created_at timestamptz not null,
    updated_at timestamptz not null,
    version bigint not null default 0,
    constraint categorization_rule_pk primary key (id),
    constraint categorization_rule_user_id_uk unique (user_id, id),
    constraint categorization_rule_user_fk
        foreign key (user_id) references app_user (id) on delete cascade,
    constraint categorization_rule_category_fk
        foreign key (user_id, category_id) references category (user_id, id) on delete restrict,
    constraint categorization_rule_account_fk
        foreign key (user_id, account_id) references financial_account (user_id, id)
        on delete cascade,
    constraint categorization_rule_matcher_ck
        check (matcher_kind is null or matcher_kind in ('MERCHANT', 'TOKEN', 'PHRASE')),
    constraint categorization_rule_transaction_type_ck
        check (transaction_type is null or transaction_type in
            ('DEBIT', 'CREDIT', 'TRANSFER', 'REFUND', 'CHARGEBACK', 'ADJUSTMENT')),
    constraint categorization_rule_priority_ck check (priority between 0 and 1000),
    constraint categorization_rule_definition_version_ck check (definition_version >= 1),
    constraint categorization_rule_condition_ck
        check (matcher_kind is not null or account_id is not null or transaction_type is not null),
    constraint categorization_rule_matcher_value_ck
        check ((matcher_kind is null) = (matcher_value_enc is null)),
    constraint categorization_rule_deleted_ck check (deleted_at is null or active = false)
);

create index categorization_rule_evaluation_ix
    on categorization_rule (user_id, active, deleted_at, priority desc, created_at asc);
create index categorization_rule_category_ix on categorization_rule (user_id, category_id);
create index categorization_rule_account_ix on categorization_rule (user_id, account_id);

comment on table categorization_rule is
    'Regras locais determinísticas (F04); nome e condição cifrados, sem regex nem IA.';
comment on column categorization_rule.matcher_kind is
    'MERCHANT, TOKEN ou PHRASE; nulo quando a regra usa apenas conta/tipo.';
comment on column categorization_rule.definition_version is
    'Versão semântica; incrementa em edição de matcher/categoria/conta/tipo.';
