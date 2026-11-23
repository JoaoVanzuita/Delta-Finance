-- F01: metadados de sincronização do provedor, consulta do Delta e cobertura por produto.
-- Migration aditiva: nenhum dado existente é removido ou reescrito.

alter table pluggy_connection
    add column provider_last_updated_at timestamptz,
    add column metadata_checked_at timestamptz,
    add column provider_resources_collected_at timestamptz,
    add column resources_checked_at timestamptz,
    add column resources_check_error_code varchar(64),
    add column has_resources_pending_authorization boolean,
    add column last_import_attempt_at timestamptz,
    add column last_import_attempt_status varchar(16),
    add column last_import_error_code varchar(64),
    add column last_import_completed_at timestamptz,
    add column last_import_completed_status varchar(16);

alter table pluggy_connection
    add constraint pluggy_connection_last_import_attempt_status_ck check (
        last_import_attempt_status is null
        or last_import_attempt_status in (
            'SUCCESS', 'PARTIAL', 'EMPTY', 'AUTH_ERROR', 'RATE_LIMITED', 'TIMEOUT', 'FAILED'
        )
    ),
    add constraint pluggy_connection_last_import_completed_status_ck check (
        last_import_completed_status is null
        or last_import_completed_status in ('SUCCESS', 'PARTIAL', 'EMPTY')
    ),
    add constraint pluggy_connection_import_completed_ck check (
        last_import_completed_at is null or last_import_completed_status is not null
    );

comment on column pluggy_connection.provider_last_updated_at is
    'lastUpdatedAt do Item proxy: sincronização no provedor, nunca atualização da instituição bancária.';
comment on column pluggy_connection.metadata_checked_at is
    'Quando o Delta leu com sucesso os metadados do Item (GET /items/{id}).';
comment on column pluggy_connection.provider_resources_collected_at is
    'resourcesCollectedAt do Item: quando o provedor coletou a lista de recursos.';
comment on column pluggy_connection.resources_checked_at is
    'Quando o Delta tentou ler a lista de recursos, com sucesso ou falha.';
comment on column pluggy_connection.last_import_attempt_at is
    'Fim da última tentativa de importação local, com sucesso ou falha.';
comment on column pluggy_connection.last_import_completed_at is
    'Fim da última importação concluída (SUCCESS, EMPTY ou PARTIAL). Não avança em falha.';

create table connection_product_status (
    id uuid not null,
    user_id uuid not null,
    connection_id uuid not null,
    product varchar(32) not null,
    origin_availability varchar(32) not null,
    resource_count integer not null default 0,
    available_resource_count integer not null default 0,
    pending_resource_count integer not null default 0,
    unavailable_resource_count integer not null default 0,
    import_status varchar(16) not null,
    import_error_code varchar(64),
    observed_at timestamptz,
    checked_at timestamptz,
    created_at timestamptz not null,
    updated_at timestamptz not null,
    version bigint not null default 0,
    constraint connection_product_status_pk primary key (id),
    constraint connection_product_status_user_product_uk unique (user_id, connection_id, product),
    constraint connection_product_status_connection_fk
        foreign key (user_id, connection_id)
        references pluggy_connection (user_id, id) on delete cascade,
    constraint connection_product_status_product_ck check (
        product in ('ACCOUNTS', 'CREDIT_CARDS', 'TRANSACTIONS')
    ),
    constraint connection_product_status_origin_ck check (
        origin_availability in (
            'AVAILABLE', 'PARTIAL', 'PENDING_AUTHORIZATION', 'UNAVAILABLE',
            'TEMPORARILY_UNAVAILABLE', 'NOT_SHARED', 'UNKNOWN', 'ERROR', 'NOT_APPLICABLE'
        )
    ),
    constraint connection_product_status_import_ck check (
        import_status in ('IMPORTED', 'PENDING', 'PARTIAL', 'FAILED', 'EMPTY', 'NOT_STARTED', 'UNKNOWN')
    ),
    constraint connection_product_status_counts_ck check (
        resource_count >= 0
        and available_resource_count >= 0
        and pending_resource_count >= 0
        and unavailable_resource_count >= 0
    )
);

create index connection_product_status_connection_ix
    on connection_product_status (user_id, connection_id);

comment on table connection_product_status is
    'Cobertura por produto da conexão; investimentos continuam em provider_investment_sync.';
comment on column connection_product_status.observed_at is
    'resourcesCollectedAt do provedor para a linha de cobertura; transações não têm recurso próprio.';
comment on column connection_product_status.checked_at is
    'Quando o Delta verificou a cobertura ou concluiu a importação do produto.';
