-- F04 convergence: fingerprint não sensível da chave de índice por usuário.
-- Permite detectar restore com o mesmo número de key_version e material de chave diferente.
alter table transaction_search_index_state
    add column key_fingerprint varchar(64);

comment on column transaction_search_index_state.key_fingerprint is
    'HMAC-SHA-256 hexadecimal de uma sentinela fixa sob a chave de índice; detecta key ring incompatível no restore.';
