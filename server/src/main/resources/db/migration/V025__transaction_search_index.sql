-- F04: projeção cega de busca e estado do backfill (schema aditivo).
--
-- Nenhuma coluna de texto, merchant, valor, descrição, prefixo legível ou comprimento de termo.
-- O HMAC inclui user_id + 0x1F + token normalizado sob o domínio "transaction-search".
-- O backfill NÃO roda nesta migration.

create table transaction_search_token (
    id uuid not null,
    user_id uuid not null,
    transaction_id uuid not null,
    field_source varchar(16) not null,
    token_kind varchar(8) not null,
    token_hmac bytea not null,
    key_version integer not null,
    created_at timestamptz not null,
    constraint transaction_search_token_pk primary key (id),
    constraint transaction_search_token_user_fk
        foreign key (user_id) references app_user (id) on delete cascade,
    constraint transaction_search_token_transaction_fk
        foreign key (user_id, transaction_id) references transaction (user_id, id)
        on delete cascade,
    constraint transaction_search_token_unique_uk unique
        (user_id, transaction_id, field_source, token_kind, token_hmac, key_version),
    constraint transaction_search_token_field_ck
        check (field_source in ('EFFECTIVE', 'SOURCE')),
    constraint transaction_search_token_kind_ck
        check (token_kind in ('EXACT', 'PREFIX')),
    constraint transaction_search_token_key_version_ck check (key_version >= 1),
    constraint transaction_search_token_hmac_length_ck check (octet_length(token_hmac) = 32)
);

create index transaction_search_token_lookup_ix
    on transaction_search_token (user_id, key_version, token_kind, token_hmac, transaction_id);
create index transaction_search_token_maintenance_ix
    on transaction_search_token (user_id, transaction_id);

create table transaction_search_index_state (
    user_id uuid not null,
    status varchar(16) not null,
    key_version integer not null,
    cursor_created_at timestamptz,
    cursor_id uuid,
    processed_count bigint not null default 0,
    total_count bigint not null default 0,
    lease_owner varchar(64),
    lease_until timestamptz,
    last_error_code varchar(64),
    started_at timestamptz,
    completed_at timestamptz,
    updated_at timestamptz not null,
    version bigint not null default 0,
    constraint transaction_search_index_state_pk primary key (user_id),
    constraint transaction_search_index_state_user_fk
        foreign key (user_id) references app_user (id) on delete cascade,
    constraint transaction_search_index_state_status_ck
        check (status in ('PENDING', 'RUNNING', 'PAUSED', 'COMPLETED', 'REBUILDING', 'DEGRADED', 'FAILED')),
    constraint transaction_search_index_state_counts_ck
        check (processed_count >= 0 and total_count >= 0),
    constraint transaction_search_index_state_key_version_ck check (key_version >= 1),
    constraint transaction_search_index_state_completed_ck
        check (completed_at is null or status = 'COMPLETED')
);

comment on table transaction_search_token is
    'Projeção HMAC por usuário para busca; sem texto puro e sem retenção própria.';
comment on table transaction_search_index_state is
    'Estado/checkpoint do backfill de busca; contém apenas IDs, status e contadores.';
comment on column transaction_search_token.token_hmac is
    'HMAC-SHA-256 de user_id + 0x1F + token normalizado; 32 bytes, não reidentificável sem a chave.';
