-- F05: proveniência do limite e do ciclo do cartão. O valor do limite pode ser importado do
-- provedor ou informado localmente; sem evidência gravada a origem permanece desconhecida.
alter table card_profile add column credit_limit_source text;

comment on column card_profile.credit_limit_source is
    'Origem do limite: PROVIDER (importado), USER (informado localmente) ou nulo (desconhecida).';

create index card_profile_credit_limit_source_ix
    on card_profile (user_id, credit_limit_source)
    where credit_limit_source is not null;
