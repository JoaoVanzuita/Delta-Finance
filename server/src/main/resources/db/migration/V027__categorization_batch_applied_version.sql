-- F04 convergence: versão otimista aplicada por item de lote.
--
-- Permite que o undo detecte qualquer alteração posterior na transação, inclusive edições que
-- mantêm a mesma categoria/origem. Itens aplicados antes desta migration permanecem com NULL e
-- continuam usando a verificação anterior (categoria/origem/regra).

alter table categorization_batch_item
    add column applied_version bigint;

alter table categorization_batch_item
    add constraint categorization_batch_item_applied_version_ck
    check (applied_version is null or applied_version >= 0);

comment on column categorization_batch_item.applied_version is
    'Versão da transação depois da aplicação do item; usada para detectar alterações posteriores no undo.';
