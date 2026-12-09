-- F28: histórico das mudanças de dados da taxonomia de categorias (R2, R7, R8).
--
-- A migração de dados roda em Java (nomes de categoria e a categoria do provedor são cifrados, com
-- blind index por HMAC), mas cada alteração é registrada aqui para auditoria e reversão. A tabela
-- não guarda valores monetários, descrições nem nomes: a renomeação é revertida pelos nomes
-- antigos conhecidos da chave predefinida.
create table category_history (
    id uuid not null,
    user_id uuid not null,
    migration text not null,
    reason text not null,
    entity_type text not null,
    entity_id uuid not null,
    from_category_id uuid,
    to_category_id uuid,
    from_source text,
    from_kind text,
    to_kind text,
    from_active boolean,
    to_active boolean,
    created_at timestamptz not null default now(),
    reverted_at timestamptz,
    constraint category_history_pk primary key (id),
    constraint category_history_user_fk
        foreign key (user_id) references app_user (id) on delete cascade,
    constraint category_history_entity_type_ck
        check (entity_type in ('TRANSACTION', 'RULE', 'CATEGORY', 'USER')),
    constraint category_history_reason_ck
        check (reason in ('R7_MERGE', 'R7_RENAME', 'R8_KIND', 'R7_KIND', 'R2_CREDIT_RESTORE', 'DONE'))
);

-- A linha DONE (entity_type USER) marca o usuário como migrado e evita refazer a varredura a cada
-- inicialização.
-- Idempotência: a mesma alteração não é registrada duas vezes enquanto estiver em vigor.
create unique index category_history_applied_uk
    on category_history (user_id, migration, reason, entity_type, entity_id)
    where reverted_at is null;
create index category_history_user_migration_ix on category_history (user_id, migration);

comment on table category_history is
    'Registro reversível das migrações de dados de categorias; sem valores, descrições ou nomes em claro.';
