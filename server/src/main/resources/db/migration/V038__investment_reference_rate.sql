-- F17: referência pessoal mensal de comparação do rendimento.
--
-- Uma linha por titular. Rótulo e taxa são cifrados com o ID da linha no AAD, como os demais
-- campos financeiros. A migração é aditiva: instalações existentes começam sem referência.

create table investment_preference (
    id uuid not null,
    user_id uuid not null,
    reference_label_enc bytea not null,
    reference_monthly_rate_enc bytea not null,
    version bigint not null default 0,
    created_at timestamptz not null,
    updated_at timestamptz not null,
    constraint investment_preference_pk primary key (id),
    constraint investment_preference_user_uk unique (user_id),
    constraint investment_preference_user_fk
        foreign key (user_id) references app_user (id) on delete cascade
);
