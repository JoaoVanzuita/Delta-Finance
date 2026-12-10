-- F33 (Patrimônio v2).
--
-- R19/Q6: o saldo reservado (cofrinho, caixinha) passa a somar no patrimônio como ativo à parte.
-- O padrão das conexões vira SEPARATE_ASSET e as conexões que estavam em UNKNOWN são convertidas.
-- O tratamento da conta (override) não é tocado: UNKNOWN na conta continua significando "herdar
-- da conexão". Snapshots mensais antigos não são reescritos.
--
-- Idempotente: reexecutar não encontra mais UNKNOWN. Reversão do tratamento: a tabela
-- pluggy_connection_treatment_v042 guarda as conexões convertidas; para voltar, atualizar
-- pluggy_connection.reserved_balance_treatment para 'UNKNOWN' nessas linhas e restaurar o default.
create table pluggy_connection_treatment_v042 (
    connection_id uuid primary key,
    converted_at timestamptz not null default now()
);

insert into pluggy_connection_treatment_v042 (connection_id)
select id
from pluggy_connection
where reserved_balance_treatment = 'UNKNOWN'
on conflict do nothing;

update pluggy_connection
set reserved_balance_treatment = 'SEPARATE_ASSET'
where reserved_balance_treatment = 'UNKNOWN';

alter table pluggy_connection
    alter column reserved_balance_treatment set default 'SEPARATE_ASSET';

-- Q8/Q10/Q11: a taxa de referência pessoal sai do produto. Os valores cifrados são apagados agora
-- (versão única); a tabela e o contrato deprecated saem na limpeza (035). Não há reversão.
delete from investment_preference;
