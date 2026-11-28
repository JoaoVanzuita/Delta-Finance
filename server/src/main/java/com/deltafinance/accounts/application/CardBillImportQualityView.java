package com.deltafinance.accounts.application;

/**
 * Situação da última importação do produto de cartões.
 *
 * <p>{@code importStatus} segue os valores de {@code connection_product_status}; {@code errorCode}
 * é {@code BILL_READ_FAILED} quando a leitura oficial das Bills falhou.
 */
public record CardBillImportQualityView(String importStatus, String errorCode) {}
