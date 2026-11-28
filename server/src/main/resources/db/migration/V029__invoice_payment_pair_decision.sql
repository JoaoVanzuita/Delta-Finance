-- F05: decisão auditável do titular sobre um pagamento manual e outro importado com o mesmo
-- valor e data. As duas evidências permanecem; a decisão apenas define se representam uma única
-- liquidação econômica. Reimportações que mudem valor/data/fatura invalidam a decisão sem apagá-la.
create table invoice_payment_pair_decision (
    id uuid not null,
    user_id uuid not null,
    invoice_id uuid not null,
    manual_payment_id uuid not null,
    imported_payment_id uuid not null,
    decision text not null,
    reason_enc bytea,
    decided_at timestamp with time zone not null,
    invalidated_at timestamp with time zone,
    created_at timestamp with time zone not null,
    updated_at timestamp with time zone not null,
    version bigint default 0 not null,
    constraint invoice_payment_pair_decision_pk primary key (id),
    constraint invoice_payment_pair_decision_user_uk unique (user_id, id),
    constraint invoice_payment_pair_decision_decision_ck
        check (decision = any (array['SAME_PAYMENT'::text, 'DISTINCT_PAYMENTS'::text])),
    constraint invoice_payment_pair_decision_distinct_ck
        check (manual_payment_id <> imported_payment_id),
    constraint invoice_payment_pair_decision_invoice_fk
        foreign key (user_id, invoice_id) references invoice (user_id, id) on delete cascade,
    constraint invoice_payment_pair_decision_manual_fk
        foreign key (user_id, manual_payment_id) references invoice_payment (user_id, id),
    constraint invoice_payment_pair_decision_imported_fk
        foreign key (user_id, imported_payment_id) references invoice_payment (user_id, id)
);

comment on table invoice_payment_pair_decision is
    'Decisão do titular sobre par de pagamentos manual/importado; auditoria sem apagar evidências.';

create unique index invoice_payment_pair_decision_active_pair_uk
    on invoice_payment_pair_decision (user_id, invoice_id, manual_payment_id, imported_payment_id)
    where invalidated_at is null;

create unique index invoice_payment_pair_decision_active_manual_uk
    on invoice_payment_pair_decision (user_id, manual_payment_id)
    where invalidated_at is null;

create unique index invoice_payment_pair_decision_active_imported_uk
    on invoice_payment_pair_decision (user_id, imported_payment_id)
    where invalidated_at is null;

create index invoice_payment_pair_decision_invoice_ix
    on invoice_payment_pair_decision (user_id, invoice_id, decided_at);
