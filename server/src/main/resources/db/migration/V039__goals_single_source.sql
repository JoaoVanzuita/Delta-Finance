-- F20: metas com uma única fonte de progresso.
--
-- A expansão mantém as colunas e tabelas legadas para exportação e para o conversor de manutenção.
-- Linhas legadas ficam com source_type nulo e são convertidas pelo processo da aplicação, que
-- conhece o key ring. Nenhum valor monetário, nome ou motivo sensível é persistido em claro.
alter table financial_goal
    alter column type drop not null,
    alter column progress_rule drop not null;

alter table financial_goal
    drop constraint financial_goal_type_ck,
    drop constraint financial_goal_rule_ck;

-- Os tipos e regras antigos continuam legíveis para exportação e diagnóstico; novas metas os deixam
-- nulos. A restrição não impede a leitura de valores legados já gravados.
alter table financial_goal
    add constraint financial_goal_type_ck
        check (type is null
            or type in ('EMERGENCY_FUND', 'TRAVEL', 'PLANNED_PURCHASE', 'NET_WORTH')),
    add constraint financial_goal_rule_ck
        check (progress_rule is null
            or progress_rule in ('ALLOCATIONS', 'NET_WORTH'));

alter table financial_goal
    add column source_type text,
    add column source_id uuid,
    add column manual_amount_enc bytea,
    add column source_since date,
    add column frozen_amount_enc bytea,
    add column frozen_at date,
    add column migration_notice_reason text,
    add column migration_notice_ack_at timestamptz;

-- A not-null de source_type não pode ser validada aqui: a base já populada contém metas legadas.
-- A restrição NOT VALID é exigida para toda linha nova e é validada ao final da conversão.
alter table financial_goal
    add constraint financial_goal_source_required_ck
        check (source_type is not null) not valid;

alter table financial_goal
    add constraint financial_goal_source_ck
        check (source_type is null
            or (source_type in ('ACCOUNT', 'INVESTMENT')
                and source_id is not null
                and manual_amount_enc is null
                and source_since is not null)
            or (source_type = 'MANUAL'
                and source_id is null
                and manual_amount_enc is not null
                and source_since is not null)) not valid;

alter table financial_goal
    add constraint financial_goal_migration_notice_ck
        check (migration_notice_reason is null
            or migration_notice_reason in
                ('NET_WORTH', 'ALLOCATION_PATTERN', 'SOURCE_INELIGIBLE', 'SOURCE_IN_USE')) not valid;

-- Uma fonte externa só pode estar vinculada a uma meta do titular, inclusive quando arquivada.
-- O índice parcial ignora metas manuais e linhas legadas ainda não convertidas.
create unique index financial_goal_source_uk
    on financial_goal (user_id, source_type, source_id)
    where source_type is not null and source_id is not null;

create index financial_goal_user_source_ix
    on financial_goal (user_id, source_type, source_id);

comment on column financial_goal.source_type is
    'ACCOUNT, INVESTMENT ou MANUAL; nulo identifica exclusivamente uma linha legada pendente.';
comment on column financial_goal.source_since is
    'Início civil do vínculo atual; troca de fonte ou reativação inicia novo intervalo.';
comment on column financial_goal.frozen_amount_enc is
    'Último valor congelado da meta pausada/arquivada, cifrado com o contexto da meta.';
comment on column financial_goal.migration_notice_reason is
    'Motivo estável de conversão manual; nunca contém nome ou valor.';
comment on column financial_goal.migration_notice_ack_at is
    'Ciência do titular sobre a conversão; independente de changed_at e do estado.';
