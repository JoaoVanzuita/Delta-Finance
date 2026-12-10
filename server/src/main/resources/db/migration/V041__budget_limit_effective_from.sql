-- F32 (R15, ADR-0028): limite de orçamento com vigência.
--
-- O limite de um mês M é o registro mais recente do alvo com effective_from <= M. Remover é um
-- registro sem valor (limit_amount_enc nulo) a partir de M. Cada limite existente vira
-- effective_from = seu mês; nada é copiado para meses anteriores nem posteriores, então o gasto
-- e os limites exibidos de meses passados não mudam.
--
-- month_start continua gravado com o mesmo valor de effective_from (check abaixo), o que mantém os
-- índices únicos existentes válidos. Reversão: apagar as linhas com limit_amount_enc nulo, restaurar
-- NOT NULL e remover a coluna e o índice novos. A migração é idempotente sobre dados já migrados.
alter table monthly_budget_limit add column if not exists effective_from date;

update monthly_budget_limit set effective_from = month_start where effective_from is null;

alter table monthly_budget_limit alter column effective_from set not null;
alter table monthly_budget_limit alter column limit_amount_enc drop not null;

alter table monthly_budget_limit
    add constraint monthly_budget_limit_effective_ck
        check (extract(day from effective_from) = 1 and effective_from = month_start);

create index if not exists monthly_budget_limit_user_effective_ix
    on monthly_budget_limit (user_id, category_id, effective_from);

comment on column monthly_budget_limit.effective_from is
    'Primeiro mês (dia 1) em que o limite vale; vale até o próximo registro do mesmo alvo.';
comment on column monthly_budget_limit.limit_amount_enc is
    'Valor cifrado; nulo marca a remoção do limite a partir de effective_from.';

-- F32 (R18): metas com três estados visíveis (ACTIVE, DONE, ARCHIVED).
-- PAUSED migra para ARCHIVED; o valor congelado (frozen_amount_enc, frozen_at) já existe e é
-- preservado, então o progresso exibido não muda. CHANGED persistido vira ACTIVE: o aviso
-- continua em changed_at e some quando o titular confirma. Os dois UPDATEs são idempotentes e
-- ignoram metas legadas ainda sem fonte (source_type nulo, convertidas pela aplicação); a API
-- trata PAUSED e CHANGED legados como ARCHIVED e ACTIVE na leitura.
-- Reversão: não há como distinguir metas antes pausadas das arquivadas; o valor congelado é igual
-- nos dois casos, portanto a perda é só o rótulo.
update financial_goal set status = 'ARCHIVED' where status = 'PAUSED' and source_type is not null;
update financial_goal set status = 'ACTIVE' where status = 'CHANGED' and source_type is not null;
