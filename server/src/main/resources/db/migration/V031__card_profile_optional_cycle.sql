-- Perfil de cartão pode existir apenas com metadados declarados pela instituição.
-- Sem fechamento e vencimento válidos, o cartão continua sem ciclo e não gera faturas.
alter table card_profile alter column closing_day drop not null;
alter table card_profile alter column due_day drop not null;

comment on column card_profile.closing_day is
    'Dia de fechamento; nulo quando a origem informa limites/bandeira mas não o ciclo.';
comment on column card_profile.due_day is
    'Dia de vencimento; nulo quando a origem informa limites/bandeira mas não o ciclo.';
