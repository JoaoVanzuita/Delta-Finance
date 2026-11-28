package com.deltafinance.accounts.application;

/** Resultado da importação de contas de um item. */
public record AccountImportResult(int accounts, boolean billsReadFailed) {}
