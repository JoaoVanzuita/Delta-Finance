-- F07: compromissos recorrentes, ocorrências previstas e decisões de correspondência.
--
-- (a) Relações, unicidades e índices.
-- Conta bancária, categoria e lançamento são referências lógicas validadas pelo módulo
-- proprietário: uma FK ao extrato bloquearia a exclusão manual ou apagaria a decisão.

create table recurring_preference (
    id uuid not null,
    user_id uuid not null,
    horizon_days integer not null default 90,
    version bigint not null default 0,
    -- Última janela completada e último intervalo passado sem geração.
    maintained_on date,
    maintained_through date,
    gap_from date,
    gap_to date,
    created_at timestamptz not null,
    updated_at timestamptz not null,
    constraint recurring_preference_pk primary key (id),
    constraint recurring_preference_user_uk unique (user_id),
    constraint recurring_preference_user_fk
        foreign key (user_id) references app_user (id) on delete cascade,
    constraint recurring_preference_horizon_ck check (horizon_days between 1 and 90)
);

create table recurring_rule (
    id uuid not null,
    user_id uuid not null,
    version bigint not null default 1,
    state varchar(8) not null,
    effective_on date not null,
    first_expected_on date not null,
    frequency varchar(8) not null,
    account_id uuid not null,
    category_id uuid,
    currency varchar(3) not null,
    direction varchar(8) not null,
    name_enc bytea not null,
    amount_mode varchar(8) not null,
    amount_enc bytea,
    intent_hash bytea not null,
    created_at timestamptz not null,
    updated_at timestamptz not null,
    constraint recurring_rule_pk primary key (id),
    constraint recurring_rule_user_id_uk unique (user_id, id),
    constraint recurring_rule_user_fk
        foreign key (user_id) references app_user (id) on delete cascade,
    constraint recurring_rule_state_ck check (state in ('ACTIVE', 'PAUSED', 'ENDED')),
    constraint recurring_rule_frequency_ck check (frequency in ('WEEKLY', 'MONTHLY', 'YEARLY')),
    constraint recurring_rule_direction_ck check (direction in ('INCOME', 'EXPENSE')),
    constraint recurring_rule_amount_mode_ck check (amount_mode in ('FIXED', 'VARIABLE')),
    constraint recurring_rule_fixed_amount_ck check (amount_mode = 'VARIABLE' or amount_enc is not null)
);

create index recurring_rule_user_state_ix on recurring_rule (user_id, state, created_at, id);
create index recurring_rule_user_account_ix on recurring_rule (user_id, account_id);
create index recurring_rule_user_category_ix on recurring_rule (user_id, category_id);

create table recurring_occurrence (
    id uuid not null,
    user_id uuid not null,
    rule_id uuid not null,
    expected_on date not null,
    rule_version bigint not null,
    name_enc bytea not null,
    amount_mode varchar(8) not null,
    amount_enc bytea,
    currency varchar(3) not null,
    direction varchar(8) not null,
    account_id uuid not null,
    category_id uuid,
    availability varchar(16) not null,
    skipped_at timestamptz,
    version bigint not null default 1,
    created_at timestamptz not null,
    updated_at timestamptz not null,
    constraint recurring_occurrence_pk primary key (id),
    constraint recurring_occurrence_user_id_uk unique (user_id, id),
    constraint recurring_occurrence_rule_date_uk unique (rule_id, expected_on),
    constraint recurring_occurrence_rule_fk
        foreign key (user_id, rule_id) references recurring_rule (user_id, id) on delete cascade,
    constraint recurring_occurrence_availability_ck
        check (availability in ('ACTIVE', 'OFF_CADENCE', 'OUT_OF_HORIZON')),
    constraint recurring_occurrence_direction_ck check (direction in ('INCOME', 'EXPENSE')),
    constraint recurring_occurrence_amount_mode_ck check (amount_mode in ('FIXED', 'VARIABLE'))
);

create index recurring_occurrence_user_date_ix on recurring_occurrence (user_id, expected_on, id);
create index recurring_occurrence_user_account_ix
    on recurring_occurrence (user_id, account_id, expected_on, id);
create index recurring_occurrence_user_category_ix
    on recurring_occurrence (user_id, category_id, expected_on, id);

-- (c) Origem anulável: o descarte do extrato apaga a referência e os valores observados.
create table recurring_match (
    id uuid not null,
    user_id uuid not null,
    occurrence_id uuid not null,
    transaction_id uuid,
    origin varchar(12) not null,
    state varchar(12) not null,
    version bigint not null default 1,
    criterion_version integer not null,
    observed_revision bigint,
    observed_posted_on date,
    observed_amount_enc bytea,
    reason varchar(32),
    decided_at timestamptz not null,
    ended_at timestamptz,
    purged_at timestamptz,
    created_at timestamptz not null,
    updated_at timestamptz not null,
    constraint recurring_match_pk primary key (id),
    constraint recurring_match_user_id_uk unique (user_id, id),
    constraint recurring_match_occurrence_fk
        foreign key (user_id, occurrence_id)
        references recurring_occurrence (user_id, id) on delete cascade,
    constraint recurring_match_origin_ck check (origin in ('SUGGESTED', 'MANUAL')),
    constraint recurring_match_state_ck
        check (state in ('ACTIVE', 'IGNORED', 'UNDONE', 'INVALIDATED')),
    constraint recurring_match_active_source_ck
        check (state <> 'ACTIVE' or (transaction_id is not null and observed_revision is not null))
);

create unique index recurring_match_active_occurrence_uk
    on recurring_match (user_id, occurrence_id) where state = 'ACTIVE';
create unique index recurring_match_active_transaction_uk
    on recurring_match (user_id, transaction_id) where state = 'ACTIVE';
create unique index recurring_match_ignored_pair_uk
    on recurring_match (user_id, occurrence_id, transaction_id) where state = 'IGNORED';
create index recurring_match_user_occurrence_ix on recurring_match (user_id, occurrence_id);
create index recurring_match_user_transaction_ix on recurring_match (user_id, transaction_id);

create table recurring_history (
    id uuid not null,
    user_id uuid not null,
    rule_id uuid not null,
    occurrence_id uuid,
    match_id uuid,
    action varchar(32) not null,
    actor varchar(8) not null,
    version bigint not null,
    effective_on date,
    reason varchar(32),
    details_enc bytea,
    -- Desempata duas decisões no mesmo instante.
    sequence bigint generated always as identity,
    occurred_at timestamptz not null,
    constraint recurring_history_pk primary key (id),
    constraint recurring_history_rule_fk
        foreign key (user_id, rule_id) references recurring_rule (user_id, id) on delete cascade,
    constraint recurring_history_actor_ck check (actor in ('OWNER', 'SYSTEM'))
);

create index recurring_history_user_rule_ix
    on recurring_history (user_id, rule_id, occurred_at desc, sequence desc);
create index recurring_history_user_occurrence_ix on recurring_history (user_id, occurrence_id);

-- (b) Revisão material por titular e lançamento, mantida pelo produtor do fato.
--
-- A revisão avança no mesmo commit que muda uma condição financeira obrigatória de
-- elegibilidade. Linha ausente equivale à revisão de base zero. Valor e descrição são cifrados;
-- o produtor compara o texto em claro e avança a revisão pela aplicação.
create table transaction_material_revision (
    user_id uuid not null,
    transaction_id uuid not null,
    revision bigint not null,
    updated_at timestamptz not null,
    constraint transaction_material_revision_pk primary key (user_id, transaction_id),
    constraint transaction_material_revision_user_fk
        foreign key (user_id) references app_user (id) on delete cascade
);

create function bump_transaction_material_revision(owner_id uuid, target_id uuid)
    returns void language sql as $$
    insert into transaction_material_revision (user_id, transaction_id, revision, updated_at)
    -- O filtro evita violar a FK durante a exclusão em cascata do próprio titular.
    select owner_id, target_id, 1, now()
     where target_id is not null and exists (select 1 from app_user where id = owner_id)
    on conflict (user_id, transaction_id)
    do update set revision = transaction_material_revision.revision + 1, updated_at = now()
$$;

create function transaction_material_revision_on_transaction()
    returns trigger language plpgsql as $$
declare
    old_kind text;
    new_kind text;
begin
    if tg_op = 'DELETE' then
        perform bump_transaction_material_revision(old.user_id, old.id);
        return old;
    end if;
    if old.category_id is distinct from new.category_id then
        select kind into old_kind from category where id = old.category_id and user_id = old.user_id;
        select kind into new_kind from category where id = new.category_id and user_id = new.user_id;
    end if;
    if old.posted_on is distinct from new.posted_on
        or old.account_id is distinct from new.account_id
        or old.currency is distinct from new.currency
        or old.type is distinct from new.type
        or old.operation_type is distinct from new.operation_type
        or (old.status in ('POSTED', 'RECONCILED')) <> (new.status in ('POSTED', 'RECONCILED'))
        or (old.reconciliation_state in ('MATCHED', 'SOURCE_REMOVED'))
            <> (new.reconciliation_state in ('MATCHED', 'SOURCE_REMOVED'))
        or coalesce(old_kind = 'TRANSFER', false) <> coalesce(new_kind = 'TRANSFER', false)
        -- Em conta de investimento, a natureza INCOME separa provento de aporte.
        or (coalesce(old_kind = 'INCOME', false) <> coalesce(new_kind = 'INCOME', false)
            and exists (select 1 from financial_account a
                         where a.id = new.account_id and a.user_id = new.user_id
                           and a.investment_account))
    then
        perform bump_transaction_material_revision(new.user_id, new.id);
    end if;
    return new;
end
$$;

create trigger transaction_material_revision_trg
    after update or delete on transaction
    for each row execute function transaction_material_revision_on_transaction();

create function transaction_material_revision_on_payment()
    returns trigger language plpgsql as $$
begin
    if tg_op = 'UPDATE'
        and old.source_transaction_id is not distinct from new.source_transaction_id
        and (old.status = 'CONFIRMED') = (new.status = 'CONFIRMED')
    then
        return new;
    end if;
    if tg_op in ('UPDATE', 'DELETE') then
        perform bump_transaction_material_revision(old.user_id, old.source_transaction_id);
    end if;
    if tg_op in ('INSERT', 'UPDATE') then
        perform bump_transaction_material_revision(new.user_id, new.source_transaction_id);
        return new;
    end if;
    return old;
end
$$;

create trigger transaction_material_revision_payment_trg
    after insert or update or delete on invoice_payment
    for each row execute function transaction_material_revision_on_payment();

-- Uma compra que passa a originar duas ou mais parcelas deixa de ser um lançamento selecionável.
create function transaction_material_revision_on_invoice_item()
    returns trigger language plpgsql as $$
begin
    if new.transaction_id is not null and new.removed_at is null and new.total_installments > 1
        and (tg_op = 'INSERT'
             or old.transaction_id is distinct from new.transaction_id
             or old.removed_at is distinct from new.removed_at
             or old.total_installments is distinct from new.total_installments)
        and (select count(*) from invoice_item i
              where i.user_id = new.user_id and i.transaction_id = new.transaction_id
                and i.removed_at is null and i.total_installments > 1) >= 2
    then
        perform bump_transaction_material_revision(new.user_id, new.transaction_id);
    end if;
    return new;
end
$$;

create trigger transaction_material_revision_item_trg
    after insert or update on invoice_item
    for each row execute function transaction_material_revision_on_invoice_item();

create function transaction_material_revision_on_account()
    returns trigger language plpgsql as $$
begin
    if old.investment_account is distinct from new.investment_account
        or old.type is distinct from new.type
    then
        perform bump_transaction_material_revision(t.user_id, t.id)
           from transaction t where t.user_id = new.user_id and t.account_id = new.id;
    end if;
    return new;
end
$$;

create trigger transaction_material_revision_account_trg
    after update on financial_account
    for each row execute function transaction_material_revision_on_account();

create function transaction_material_revision_on_category()
    returns trigger language plpgsql as $$
begin
    if (old.kind = 'TRANSFER') <> (new.kind = 'TRANSFER')
        or (old.kind = 'INCOME') <> (new.kind = 'INCOME')
    then
        perform bump_transaction_material_revision(t.user_id, t.id)
           from transaction t where t.user_id = new.user_id and t.category_id = new.id;
    end if;
    return new;
end
$$;

create trigger transaction_material_revision_category_trg
    after update on category
    for each row execute function transaction_material_revision_on_category();

-- Geração de privacidade dos comprovantes de replay: o expurgo do extrato a avança.
create table idempotency_privacy_generation (
    user_id uuid not null,
    generation bigint not null,
    constraint idempotency_privacy_generation_pk primary key (user_id),
    constraint idempotency_privacy_generation_user_fk
        foreign key (user_id) references app_user (id) on delete cascade
);

alter table idempotency_key add column privacy_generation bigint;

comment on table recurring_rule is
    'Compromisso recorrente do titular; nome e quantia cifrados com UUID estável.';
comment on table recurring_occurrence is
    'Expectativa individual por regra e data; nunca é um lançamento do extrato.';
comment on table recurring_match is
    'Decisão do titular sobre o par ocorrência e lançamento.';
comment on column idempotency_key.privacy_generation is
    'Preenchida somente nas escritas F07; geração divergente revoga o comprovante.';
