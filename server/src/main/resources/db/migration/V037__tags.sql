-- F16: catálogo privado de tags e vínculos com transações.
--
-- O nome é cifrado com AAD individual e indexado por HMAC escopado ao titular. A unicidade
-- cobre ativas e arquivadas; excluir fisicamente libera o nome. Nenhum backfill é feito para
-- lançamentos históricos.

create table tag (
    id uuid not null,
    user_id uuid not null,
    name_enc bytea not null,
    name_hmac bytea not null,
    color varchar(7) not null,
    archived_at timestamptz,
    created_at timestamptz not null,
    updated_at timestamptz not null,
    version bigint not null default 0,
    constraint tag_pk primary key (id),
    constraint tag_user_id_uk unique (user_id, id),
    constraint tag_user_name_uk unique (user_id, name_hmac),
    constraint tag_user_fk
        foreign key (user_id) references app_user (id) on delete cascade,
    constraint tag_color_ck check (color ~ '^#[0-9A-F]{6}$')
);

create index tag_user_created_ix on tag (user_id, created_at, id);
create index tag_user_archived_ix on tag (user_id, archived_at)
    where archived_at is not null;

comment on table tag is
    'Catálogo privado de rótulos do titular; nome cifrado e igualdade por HMAC.';
comment on column tag.name_enc is
    'Nome de exibição cifrado com AAD do titular, tabela, coluna e UUID da tag.';
comment on column tag.name_hmac is
    'HMAC de igualdade do nome normalizado, escopado ao titular.';
comment on column tag.archived_at is
    'Instante de arquivamento; nulo quando ativa. Arquivar preserva vínculos e identidade.';

create table transaction_tag (
    transaction_id uuid not null,
    tag_id uuid not null,
    user_id uuid not null,
    created_at timestamptz not null,
    constraint transaction_tag_pk primary key (transaction_id, tag_id),
    constraint transaction_tag_transaction_fk
        foreign key (user_id, transaction_id) references transaction (user_id, id)
        on delete cascade,
    constraint transaction_tag_tag_fk
        foreign key (user_id, tag_id) references tag (user_id, id)
        on delete cascade
);

create index transaction_tag_user_tag_ix
    on transaction_tag (user_id, tag_id, transaction_id);

comment on table transaction_tag is
    'Associação entre tags e transações, com FK composta por titular e cascata.';
comment on column transaction_tag.user_id is
    'Titular da associação; impede vínculo cruzado entre titulares no banco.';

-- Lotes de marcação/desmarcação em massa.
alter table categorization_batch add column target_tag_id uuid;

alter table categorization_batch drop constraint categorization_batch_mode_ck;
alter table categorization_batch
    add constraint categorization_batch_mode_ck
    check (mode in ('SIMILAR', 'SELECTION', 'ALL_FILTER', 'RULE', 'SET_EXCLUDED',
                    'ADD_TAG', 'REMOVE_TAG'));

alter table categorization_batch drop constraint categorization_batch_set_excluded_ck;
alter table categorization_batch
    add constraint categorization_batch_set_excluded_ck
    check (
        (mode in ('ADD_TAG', 'REMOVE_TAG')
            and target_tag_id is not null
            and category_id is null
            and rule_id is null
            and target_excluded_from_analysis is null)
        or (mode = 'SET_EXCLUDED'
            and target_tag_id is null
            and target_excluded_from_analysis is not null
            and category_id is null
            and rule_id is null)
        or (mode not in ('ADD_TAG', 'REMOVE_TAG', 'SET_EXCLUDED')
            and target_tag_id is null
            and category_id is not null
            and target_excluded_from_analysis is null)
    );

-- A referência histórica permanece mesmo após a exclusão física da tag; por isso não há FK.
comment on column categorization_batch.target_tag_id is
    'Alvo imutável dos lotes ADD_TAG/REMOVE_TAG; referência histórica sem FK.';

alter table categorization_batch_item
    add column previous_tag_present boolean;

comment on column categorization_batch_item.previous_tag_present is
    'Presença do vínculo-alvo antes do lote de tag, para desfazer seletivamente.';
