-- F06: limite mensal por categoria e limite geral do mês.
--
-- A linha representa a escolha do titular para um alvo (geral quando category_id é nulo ou uma
-- categoria própria) em um único mês civil. O valor é cifrado pela aplicação com o UUID estável no
-- AAD; nenhum valor financeiro, nome ou agregado é persistido em claro.
create table monthly_budget_limit (
    id uuid not null,
    user_id uuid not null,
    month_start date not null,
    category_id uuid,
    currency varchar(3) not null,
    limit_amount_enc bytea not null,
    version bigint not null default 0,
    created_at timestamptz not null,
    updated_at timestamptz not null,
    constraint monthly_budget_limit_pk primary key (id),
    constraint monthly_budget_limit_user_fk
        foreign key (user_id) references app_user (id) on delete cascade,
    constraint monthly_budget_limit_category_fk
        foreign key (user_id, category_id) references category (user_id, id) on delete restrict,
    constraint monthly_budget_limit_month_ck check (extract(day from month_start) = 1),
    constraint monthly_budget_limit_currency_ck check (currency = 'BRL'),
    constraint monthly_budget_limit_version_ck check (version >= 0)
);

-- Um geral por titular/mês. O índice parcial evita que NULLs distintos admitam duplicatas.
create unique index monthly_budget_limit_general_uk
    on monthly_budget_limit (user_id, month_start)
    where category_id is null;

create unique index monthly_budget_limit_category_uk
    on monthly_budget_limit (user_id, month_start, category_id)
    where category_id is not null;

create index monthly_budget_limit_user_month_ix
    on monthly_budget_limit (user_id, month_start);

comment on table monthly_budget_limit is
    'Limite mensal escolhido pelo titular; valor cifrado com UUID estável.';
comment on column monthly_budget_limit.month_start is
    'Primeiro dia do mês civil em America/Sao_Paulo.';
comment on column monthly_budget_limit.category_id is
    'Nulo para o limite geral; senão categoria própria do mesmo titular.';

-- Vínculo permanente entre a intenção de criação (UUID gerado antes do PUT) e a configuração que a
-- atendeu. Sobrevive à remoção física do limite para rejeitar replays antigos após recriação.
create table monthly_budget_creation_intent (
    user_id uuid not null,
    intent_id uuid not null,
    limit_id uuid not null,
    created_at timestamptz not null,
    constraint monthly_budget_creation_intent_pk primary key (user_id, intent_id),
    constraint monthly_budget_creation_intent_user_fk
        foreign key (user_id) references app_user (id) on delete cascade
);

create index monthly_budget_creation_intent_limit_ix
    on monthly_budget_creation_intent (user_id, limit_id);

comment on table monthly_budget_creation_intent is
    'UUID de intenção de criação já confirmado; preservado após a remoção do limite.';
