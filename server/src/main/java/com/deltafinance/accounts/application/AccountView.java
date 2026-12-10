package com.deltafinance.accounts.application;

import com.fasterxml.jackson.annotation.JsonIgnore;
import java.time.Instant;
import java.util.UUID;

/** Visão pública de conta/cartão com valores decifrados. */
public record AccountView(
    UUID id,
    String type,
    String subtype,
    String origin,
    String institutionName,
    String alias,
    String providerName,
    boolean nameCustomized,
    boolean investmentAccount,
    boolean hasReservedBalance,
    String reservedBalanceTotal,
    /** Lido só pelo patrimônio; fora do contrato público (035). */
    @JsonIgnore String reservedBalanceTreatment,
    String reservedBalanceTreatmentSource,
    String currency,
    String currentBalance,
    String referenceBalance,
    Instant balanceReferenceAt,
    String status,
    Instant lastSyncAt,
    String notes,
    CardProfileView cardProfile,
    String connectionStatus,
    String balanceCoverageState,
    String balanceFreshnessState,
    String balanceFreshnessReason,
    String cardBillImportStatus,
    String cardBillImportError) {}
