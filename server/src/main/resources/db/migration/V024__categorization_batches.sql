-- F04: lotes de categorização com preview, aplicação por item e undo (schema aditivo).
--
-- Nenhum lote altera valor, descrição, data, status, moeda, vínculo, fatura ou reconciliação.
-- O preview persiste exatamente o conjunto avaliado; itens protegidos entram como
-- IGNORED_PROTECTED sem alterar a transação.

create table categorization_batch (
    id uuid not null,
    user_id uuid not null,
    mode varchar(16) not null,
    status varchar(16) not null,
    category_id uuid not null,
    rule_id uuid,
    candidate_count integer not null,
    affected_count integer not null,
    protected_count integer not null,
    applied_count integer not null default 0,
    failed_count integer not null default 0,
    created_at timestamptz not null,
    preview_expires_at timestamptz not null,
    applied_at timestamptz,
    undo_expires_at timestamptz,
    reverted_at timestamptz,
    updated_at timestamptz not null,
    version bigint not null default 0,
    constraint categorization_batch_pk primary key (id),
    constraint categorization_batch_user_id_uk unique (user_id, id),
    constraint categorization_batch_user_fk
        foreign key (user_id) references app_user (id) on delete cascade,
    constraint categorization_batch_category_fk
        foreign key (user_id, category_id) references category (user_id, id) on delete restrict,
    constraint categorization_batch_rule_fk
        foreign key (user_id, rule_id) references categorization_rule (user_id, id)
        on delete set null (rule_id),
    constraint categorization_batch_mode_ck
        check (mode in ('SIMILAR', 'SELECTION', 'ALL_FILTER', 'RULE')),
    constraint categorization_batch_status_ck
        check (status in
            ('PREVIEW', 'APPLIED', 'PARTIAL', 'STALE', 'EXPIRED', 'REVERTED', 'PARTIAL_REVERTED')),
    constraint categorization_batch_counts_ck
        check (candidate_count >= 0 and affected_count >= 0 and protected_count >= 0
            and applied_count >= 0 and failed_count >= 0),
    constraint categorization_batch_candidate_split_ck
        check (affected_count + protected_count = candidate_count),
    constraint categorization_batch_preview_expiry_ck
        check (preview_expires_at > created_at),
    constraint categorization_batch_undo_expiry_ck
        check (undo_expires_at is null or undo_expires_at > applied_at),
    constraint categorization_batch_rule_mode_ck
        check (mode <> 'RULE' or rule_id is not null)
);

create index categorization_batch_user_status_ix
    on categorization_batch (user_id, status, created_at desc);
create index categorization_batch_user_rule_ix
    on categorization_batch (user_id, rule_id, created_at desc);

create table categorization_batch_item (
    id uuid not null,
    batch_id uuid not null,
    user_id uuid not null,
    transaction_id uuid not null,
    previous_category_id uuid,
    previous_category_source varchar(24),
    previous_rule_id uuid,
    expected_version bigint not null,
    applied_category_id uuid,
    result varchar(24) not null,
    error_code varchar(64),
    created_at timestamptz not null,
    updated_at timestamptz not null,
    version bigint not null default 0,
    constraint categorization_batch_item_pk primary key (id),
    constraint categorization_batch_item_unique_uk unique (batch_id, transaction_id),
    constraint categorization_batch_item_batch_fk
        foreign key (user_id, batch_id) references categorization_batch (user_id, id)
        on delete cascade,
    constraint categorization_batch_item_transaction_fk
        foreign key (user_id, transaction_id) references transaction (user_id, id)
        on delete cascade,
    constraint categorization_batch_item_result_ck
        check (result in
            ('PENDING', 'APPLIED', 'IGNORED_PROTECTED', 'FAILED', 'REVERTED', 'UNDO_SKIPPED')),
    constraint categorization_batch_item_error_ck
        check (result not in ('FAILED', 'UNDO_SKIPPED') or error_code is not null)
);

create index categorization_batch_item_result_ix
    on categorization_batch_item (batch_id, result);
create index categorization_batch_item_user_transaction_ix
    on categorization_batch_item (user_id, transaction_id);

-- Extensão da auditoria de correções com origem e categorias antes/depois.
alter table transaction_correction add column origin varchar(24);
alter table transaction_correction add column old_category_id uuid;
alter table transaction_correction add column new_category_id uuid;
alter table transaction_correction add column category_source_before varchar(24);
alter table transaction_correction add column category_source_after varchar(24);
alter table transaction_correction add column category_rule_id uuid;
alter table transaction_correction add column categorization_batch_id uuid;
alter table transaction_correction alter column new_value_enc drop not null;

alter table transaction_correction
    add constraint transaction_correction_origin_ck
    check (origin is null or origin in
        ('USER_OVERRIDE', 'USER_RULE', 'BATCH', 'BATCH_UNDO', 'RULE_REVERT', 'SYSTEM_BACKFILL'));

alter table transaction_correction
    add constraint transaction_correction_category_source_before_ck
    check (category_source_before is null or category_source_before in
        ('PROVIDER', 'DEFAULT_TAXONOMY', 'USER_RULE', 'USER_OVERRIDE'));

alter table transaction_correction
    add constraint transaction_correction_category_source_after_ck
    check (category_source_after is null or category_source_after in
        ('PROVIDER', 'DEFAULT_TAXONOMY', 'USER_RULE', 'USER_OVERRIDE'));

create index transaction_correction_category_history_ix
    on transaction_correction (user_id, transaction_id, changed_at desc)
    where field_name = 'category';

comment on table categorization_batch is
    'Preview/aplicação/undo de categoria em lote; não altera valores nem status.';
comment on table categorization_batch_item is
    'Conjunto exato exibido no preview, com versão esperada e resultado por transação.';
comment on column transaction_correction.new_value_enc is
    'Opcional para correções de categoria sem valor (clear category).';
