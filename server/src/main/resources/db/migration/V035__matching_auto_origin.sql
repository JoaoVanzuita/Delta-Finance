-- F13: origem automática do reconhecimento, alvo alternativo de fatura e reversão auditável.
--
-- A automatização não cria um segundo fato financeiro: apenas registra a origem da confirmação,
-- permite que a fatura fechada comprove o pagamento sem um crédito importado e conserva a decisão
-- anterior quando o titular desfaz ou quando a origem deixa de ser elegível.

-- 1. Metadados do vínculo interno.
alter table internal_match add column origin varchar(8);
alter table internal_match add column invoice_id uuid;
alter table internal_match alter column credit_transaction_id drop not null;

-- Vínculos órfãos não podem ser reavaliados; removê-los antes das FKs evita bloquear a atualização
-- de instalações que apagaram lançamentos antes da existência da restrição.
delete from internal_match m
 where not exists (
         select 1 from transaction t
          where t.id = m.debit_transaction_id and t.user_id = m.user_id)
    or (m.credit_transaction_id is not null
        and not exists (
            select 1 from transaction t
             where t.id = m.credit_transaction_id and t.user_id = m.user_id));

alter table internal_match drop constraint internal_match_distinct_ck;
alter table internal_match
    add constraint internal_match_distinct_ck
    check (credit_transaction_id is null or debit_transaction_id <> credit_transaction_id);

alter table internal_match drop constraint internal_match_status_ck;
alter table internal_match
    add constraint internal_match_status_ck
    check (status in ('PENDING', 'CONFIRMED', 'REJECTED', 'INVALIDATED'));

alter table internal_match
    add constraint internal_match_origin_ck
    check (origin is null or origin in ('AUTO', 'USER'));

-- TRANSFER exige crédito distinto. CARD_PAYMENT admite exatamente um alvo primário: crédito
-- identificado como pagamento ou a fatura fechada do titular.
alter table internal_match
    add constraint internal_match_target_ck
    check (
        (kind = 'TRANSFER' and credit_transaction_id is not null and invoice_id is null)
        or (kind = 'CARD_PAYMENT'
            and ((credit_transaction_id is not null) <> (invoice_id is not null))));

alter table internal_match
    add constraint internal_match_user_debit_fk
    foreign key (user_id, debit_transaction_id)
    references transaction (user_id, id) on delete cascade;
alter table internal_match
    add constraint internal_match_user_credit_fk
    foreign key (user_id, credit_transaction_id)
    references transaction (user_id, id) on delete cascade;
alter table internal_match
    add constraint internal_match_user_invoice_fk
    foreign key (user_id, invoice_id)
    references invoice (user_id, id) on delete cascade;

-- Confirmados antigos, inclusive transferências manuais, foram decisão do titular.
update internal_match set origin = 'USER' where status = 'CONFIRMED';

-- Identidade do par: um único vínculo por débito e alvo, preservando a chave existente.
create unique index internal_match_user_credit_uk
    on internal_match (user_id, kind, debit_transaction_id, credit_transaction_id)
    where credit_transaction_id is not null;
create unique index internal_match_user_invoice_uk
    on internal_match (user_id, kind, debit_transaction_id, invoice_id)
    where invoice_id is not null;
create index internal_match_user_invoice_ix
    on internal_match (user_id, invoice_id) where invoice_id is not null;

-- 2. Origem AUTO somente para decisões internas do servidor; o cliente continua restrito a
-- SUGGESTED/MANUAL.
alter table recurring_match drop constraint recurring_match_origin_ck;
alter table recurring_match
    add constraint recurring_match_origin_ck
    check (origin in ('SUGGESTED', 'MANUAL', 'AUTO'));
