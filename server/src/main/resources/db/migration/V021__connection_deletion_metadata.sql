-- F02: metadados históricos de exclusão de conexão.
-- Migration aditiva: nenhuma tabela, coluna ou migration anterior é alterada.
--
-- Ao excluir definitivamente uma conexão, as transações importadas são apagadas, mas as notas e
-- a categorização feitas nelas permanecem como metadados históricos, cifrados e escopados por
-- usuário. A tabela não é exposta pelas APIs de conexão.

create table connection_deletion_metadata (
    id uuid not null,
    user_id uuid not null,
    connection_id uuid not null,
    transaction_fingerprint bytea not null,
    category_id uuid,
    category_name_enc bytea,
    notes_enc bytea,
    created_at timestamptz not null,
    constraint connection_deletion_metadata_pk primary key (id),
    constraint connection_deletion_metadata_user_fk
        foreign key (user_id) references app_user (id) on delete cascade
);

create index connection_deletion_metadata_user_connection_ix
    on connection_deletion_metadata (user_id, connection_id);

comment on table connection_deletion_metadata is
    'Notas/categorizações preservadas após a exclusão de uma conexão; nunca expostas pelas APIs de conexão.';
comment on column connection_deletion_metadata.transaction_fingerprint is
    'HMAC estável da identidade externa da transação; não exportado e não reidentificável sem a chave.';
comment on column connection_deletion_metadata.category_name_enc is
    'Snapshot cifrado do nome da categoria no momento da exclusão.';
comment on column connection_deletion_metadata.notes_enc is
    'Notas cifradas com AES-GCM; o contexto AAD usa esta tabela e o id do metadado.';
