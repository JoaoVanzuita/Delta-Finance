package com.deltafinance.accounts.application;

import java.util.List;
import java.util.UUID;

/**
 * Publicado antes de apagar contas importadas, na mesma transação do descarte.
 *
 * <p>Permite que módulos com cópias do extrato as expurguem enquanto a origem ainda é
 * identificável. Os ouvintes são síncronos: falha desfaz o descarte inteiro.
 */
public record ImportedDataDiscardedEvent(UUID userId, List<UUID> accountIds) {}
