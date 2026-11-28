-- Situação da última leitura de Bills por cartão.
--
-- A importação de uma conexão pode ter sucesso em um cartão e falhar em outro. Guardar por conta
-- evita atribuir a falha de um cartão ao ciclo do outro.
create table card_bill_read_status (
    id uuid not null,
    user_id uuid not null,
    connection_id uuid,
    account_id uuid not null,
    import_status varchar(16) not null,
    import_error_code varchar(64),
    observed_at timestamptz not null,
    created_at timestamptz not null,
    updated_at timestamptz not null,
    version bigint not null default 0,
    constraint card_bill_read_status_pk primary key (id),
    constraint card_bill_read_status_user_account_uk unique (user_id, account_id)
);

create index card_bill_read_status_user_connection_ix
    on card_bill_read_status (user_id, connection_id)
    where connection_id is not null;

comment on table card_bill_read_status is
    'Última leitura oficial de Bills por cartão, inclusive falha parcial da conexão.';
