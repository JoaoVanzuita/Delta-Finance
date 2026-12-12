package com.deltafinance.transactions.domain;

import com.deltafinance.shared.persistence.BaseEntity;
import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.EnumType;
import jakarta.persistence.Enumerated;
import jakarta.persistence.Table;
import java.time.LocalDate;
import java.util.Arrays;
import java.util.List;
import java.util.Objects;
import java.util.UUID;
import org.hibernate.annotations.JdbcTypeCode;
import org.hibernate.type.SqlTypes;

/**
 * Movimento financeiro importado ou manual.
 *
 * <p>O valor efetivo é assinado: negativo para saída, positivo para entrada. Valores e descrições
 * são cifrados; {@code dedup_key} e {@code fingerprint} são HMAC.
 */
@Entity
@Table(name = "transaction")
public class Transaction extends BaseEntity {

  @Column(name = "user_id", nullable = false)
  private UUID userId;

  @Column(name = "account_id", nullable = false)
  private UUID accountId;

  @Column(name = "category_id")
  private UUID categoryId;

  @Enumerated(EnumType.STRING)
  @Column(name = "category_source", length = 24)
  private CategorySource categorySource;

  @Column(name = "category_rule_id")
  private UUID categoryRuleId;

  @Column(name = "category_rule_version")
  private Integer categoryRuleVersion;

  @Column(name = "provider_category_enc", columnDefinition = "bytea")
  private byte[] providerCategoryEnc;

  @Enumerated(EnumType.STRING)
  @Column(name = "source", nullable = false, length = 16)
  private TransactionSource source;

  @Enumerated(EnumType.STRING)
  @Column(name = "type", nullable = false, length = 16)
  private TransactionType type;

  @Enumerated(EnumType.STRING)
  @Column(name = "status", nullable = false, length = 16)
  private TransactionStatus status;

  @Column(name = "posted_on", nullable = false)
  private LocalDate postedOn;

  @Column(name = "source_posted_on")
  private LocalDate sourcePostedOn;

  @Column(name = "currency", nullable = false, length = 3)
  private String currency;

  /** Moeda original do provedor quando difere da moeda da conta (transação internacional). */
  @Column(name = "source_currency", length = 3)
  private String sourceCurrency;

  @Column(name = "amount_source_enc", nullable = false, columnDefinition = "bytea")
  private byte[] amountSourceEnc;

  @Column(name = "amount_effective_enc", nullable = false, columnDefinition = "bytea")
  private byte[] amountEffectiveEnc;

  @Column(name = "description_source_enc", nullable = false, columnDefinition = "bytea")
  private byte[] descriptionSourceEnc;

  @Column(name = "description_effective_enc", nullable = false, columnDefinition = "bytea")
  private byte[] descriptionEffectiveEnc;

  @Column(name = "external_transaction_id_enc", columnDefinition = "bytea")
  private byte[] externalTransactionIdEnc;

  @Column(name = "external_transaction_id_hash", columnDefinition = "bytea")
  private byte[] externalTransactionIdHash;

  @Column(name = "dedup_key", columnDefinition = "bytea")
  private byte[] dedupKey;

  @Column(name = "fingerprint", columnDefinition = "bytea")
  private byte[] fingerprint;

  @Column(name = "related_transaction_id")
  private UUID relatedTransactionId;

  @Column(name = "invoice_id")
  private UUID invoiceId;

  @Column(name = "adjustment_reason_enc", columnDefinition = "bytea")
  private byte[] adjustmentReasonEnc;

  @Column(name = "notes_enc", columnDefinition = "bytea")
  private byte[] notesEnc;

  @JdbcTypeCode(SqlTypes.ARRAY)
  @Column(name = "edited_fields", nullable = false, columnDefinition = "text[]")
  private String[] editedFields = new String[0];

  @Enumerated(EnumType.STRING)
  @Column(name = "reconciliation_state", nullable = false, length = 24)
  private ReconciliationState reconciliationState;

  /** Preferência pessoal de análise; não altera valor, status, saldo nem fatura. */
  @Column(name = "excluded_from_analysis", nullable = false)
  private boolean excludedFromAnalysis;

  @Column(name = "installment_number")
  private Integer installmentNumber;

  @Column(name = "total_installments")
  private Integer totalInstallments;

  /** Primeiro dia do mês da fatura informado pelo provedor; nulo em lançamentos manuais. */
  @Column(name = "provider_bill_month")
  private LocalDate providerBillMonth;

  /** Tipo de operação do provedor (ex.: PAGAMENTO_FATURA em pagamentos sintéticos). */
  @Column(name = "operation_type", length = 32)
  private String operationType;

  /** Identificador estável da transação no provedor, quando disponível. */
  @Column(name = "provider_id", length = 128)
  private String providerId;

  /** Bill oficial à qual a transação pertence, segundo o provedor. */
  @Column(name = "provider_bill_id", length = 128)
  private String providerBillId;

  /** Data de fechamento da Bill oficial informada no metadado do cartão. */
  @Column(name = "provider_bill_closing_date")
  private LocalDate providerBillClosingDate;

  protected Transaction() {
    // Hibernate
  }

  public Transaction(
      UUID userId,
      UUID accountId,
      TransactionSource source,
      TransactionType type,
      TransactionStatus status,
      LocalDate postedOn,
      LocalDate sourcePostedOn,
      String currency,
      byte[] amountSourceEnc,
      byte[] amountEffectiveEnc,
      byte[] descriptionSourceEnc,
      byte[] descriptionEffectiveEnc) {
    init(
        userId,
        accountId,
        source,
        type,
        status,
        postedOn,
        sourcePostedOn,
        currency,
        amountSourceEnc,
        amountEffectiveEnc,
        descriptionSourceEnc,
        descriptionEffectiveEnc);
  }

  /** Construtor com ID explícito, usado quando o AAD precisa do ID antes do flush. */
  public Transaction(
      UUID id,
      UUID userId,
      UUID accountId,
      TransactionSource source,
      TransactionType type,
      TransactionStatus status,
      LocalDate postedOn,
      LocalDate sourcePostedOn,
      String currency,
      byte[] amountSourceEnc,
      byte[] amountEffectiveEnc,
      byte[] descriptionSourceEnc,
      byte[] descriptionEffectiveEnc) {
    super(id);
    init(
        userId,
        accountId,
        source,
        type,
        status,
        postedOn,
        sourcePostedOn,
        currency,
        amountSourceEnc,
        amountEffectiveEnc,
        descriptionSourceEnc,
        descriptionEffectiveEnc);
  }

  private void init(
      UUID userId,
      UUID accountId,
      TransactionSource source,
      TransactionType type,
      TransactionStatus status,
      LocalDate postedOn,
      LocalDate sourcePostedOn,
      String currency,
      byte[] amountSourceEnc,
      byte[] amountEffectiveEnc,
      byte[] descriptionSourceEnc,
      byte[] descriptionEffectiveEnc) {
    this.userId = Objects.requireNonNull(userId, "userId");
    this.accountId = Objects.requireNonNull(accountId, "accountId");
    this.source = Objects.requireNonNull(source, "source");
    this.type = Objects.requireNonNull(type, "type");
    this.status = Objects.requireNonNull(status, "status");
    this.postedOn = Objects.requireNonNull(postedOn, "postedOn");
    this.sourcePostedOn = sourcePostedOn;
    this.currency = currency == null || currency.isBlank() ? "BRL" : currency;
    this.amountSourceEnc = Objects.requireNonNull(amountSourceEnc, "amountSourceEnc");
    this.amountEffectiveEnc = Objects.requireNonNull(amountEffectiveEnc, "amountEffectiveEnc");
    this.descriptionSourceEnc =
        Objects.requireNonNull(descriptionSourceEnc, "descriptionSourceEnc");
    this.descriptionEffectiveEnc =
        Objects.requireNonNull(descriptionEffectiveEnc, "descriptionEffectiveEnc");
    this.reconciliationState = ReconciliationState.NONE;
  }

  public UUID getUserId() {
    return userId;
  }

  public UUID getAccountId() {
    return accountId;
  }

  public UUID getCategoryId() {
    return categoryId;
  }

  public CategorySource getCategorySource() {
    return categorySource;
  }

  public UUID getCategoryRuleId() {
    return categoryRuleId;
  }

  public Integer getCategoryRuleVersion() {
    return categoryRuleVersion;
  }

  public byte[] getProviderCategoryEnc() {
    return providerCategoryEnc;
  }

  /**
   * Grava a proveniência da categoria.
   *
   * <p>{@code USER_OVERRIDE} limpa regra/versão; {@code USER_RULE} exige regra e versão; {@code
   * PROVIDER}/{@code DEFAULT_TAXONOMY} não carregam regra. {@code null} preserva o legado não
   * registrado.
   */
  public void applyCategoryProvenance(CategorySource source, UUID ruleId, Integer ruleVersion) {
    if (source == null) {
      this.categorySource = null;
      this.categoryRuleId = null;
      this.categoryRuleVersion = null;
      return;
    }
    if (source == CategorySource.USER_RULE) {
      if (ruleId == null || ruleVersion == null || ruleVersion < 1) {
        throw new IllegalArgumentException("USER_RULE exige regra e versão");
      }
    } else {
      ruleId = null;
      ruleVersion = null;
    }
    this.categorySource = source;
    this.categoryRuleId = ruleId;
    this.categoryRuleVersion = ruleVersion;
  }

  public void setProviderCategoryEnc(byte[] providerCategoryEnc) {
    this.providerCategoryEnc = providerCategoryEnc;
  }

  /** Atalho para override manual: preserva a categoria do provedor e limpa a regra. */
  public void markUserOverride() {
    applyCategoryProvenance(CategorySource.USER_OVERRIDE, null, null);
  }

  public TransactionSource getSource() {
    return source;
  }

  public TransactionType getType() {
    return type;
  }

  public TransactionStatus getStatus() {
    return status;
  }

  public LocalDate getPostedOn() {
    return postedOn;
  }

  public LocalDate getSourcePostedOn() {
    return sourcePostedOn;
  }

  public String getCurrency() {
    return currency;
  }

  public String getSourceCurrency() {
    return sourceCurrency;
  }

  /** Moeda da conta usada no valor efetivo; a origem fica em {@code amount_source}. */
  public void applyAccountCurrency(String currency) {
    this.currency = currency == null || currency.isBlank() ? "BRL" : currency;
  }

  /** Moeda original do provedor, preservada para auditoria de conversão. */
  public void applySourceCurrency(String sourceCurrency) {
    this.sourceCurrency =
        sourceCurrency == null || sourceCurrency.isBlank() ? null : sourceCurrency;
  }

  public byte[] getAmountSourceEnc() {
    return amountSourceEnc;
  }

  public byte[] getAmountEffectiveEnc() {
    return amountEffectiveEnc;
  }

  public byte[] getDescriptionSourceEnc() {
    return descriptionSourceEnc;
  }

  public byte[] getDescriptionEffectiveEnc() {
    return descriptionEffectiveEnc;
  }

  public byte[] getExternalTransactionIdEnc() {
    return externalTransactionIdEnc;
  }

  public byte[] getExternalTransactionIdHash() {
    return externalTransactionIdHash;
  }

  public byte[] getDedupKey() {
    return dedupKey;
  }

  public byte[] getFingerprint() {
    return fingerprint;
  }

  public UUID getRelatedTransactionId() {
    return relatedTransactionId;
  }

  public UUID getInvoiceId() {
    return invoiceId;
  }

  public void setInvoiceId(UUID invoiceId) {
    this.invoiceId = invoiceId;
  }

  public byte[] getAdjustmentReasonEnc() {
    return adjustmentReasonEnc;
  }

  public byte[] getNotesEnc() {
    return notesEnc;
  }

  public List<String> getEditedFields() {
    return editedFields == null ? List.of() : List.of(editedFields);
  }

  public boolean hasEdited(String field) {
    return editedFields != null && Arrays.asList(editedFields).contains(field);
  }

  public void markEdited(String field) {
    if (hasEdited(field)) {
      return;
    }
    String[] updated =
        Arrays.copyOf(
            editedFields == null ? new String[0] : editedFields,
            (editedFields == null ? 0 : editedFields.length) + 1);
    updated[updated.length - 1] = field;
    this.editedFields = updated;
  }

  public ReconciliationState getReconciliationState() {
    return reconciliationState;
  }

  public boolean isExcludedFromAnalysis() {
    return excludedFromAnalysis;
  }

  /** Troca a escolha; repetir o mesmo estado é no-op e não marca campo editado. */
  public void setExcludedFromAnalysis(boolean excludedFromAnalysis) {
    this.excludedFromAnalysis = excludedFromAnalysis;
  }

  public Integer getInstallmentNumber() {
    return installmentNumber;
  }

  public Integer getTotalInstallments() {
    return totalInstallments;
  }

  public LocalDate getProviderBillMonth() {
    return providerBillMonth;
  }

  public String getOperationType() {
    return operationType;
  }

  public String getProviderId() {
    return providerId;
  }

  public String getProviderBillId() {
    return providerBillId;
  }

  public LocalDate getProviderBillClosingDate() {
    return providerBillClosingDate;
  }

  /** Metadados do provedor para alocação determinística; valores ausentes não apagam os atuais. */
  public void applyProviderMetadata(
      String operationType,
      String providerId,
      String providerBillId,
      LocalDate providerBillClosingDate) {
    if (operationType != null && !operationType.isBlank()) {
      this.operationType = operationType;
    }
    if (providerId != null && !providerId.isBlank()) {
      this.providerId = providerId;
    }
    if (providerBillId != null && !providerBillId.isBlank()) {
      this.providerBillId = providerBillId;
    }
    if (providerBillClosingDate != null) {
      this.providerBillClosingDate = providerBillClosingDate;
    }
  }

  /**
   * Mês da fatura informado pela origem.
   *
   * <p>Ausência de metadado não apaga a alocação já conhecida; o provedor pode omitir o campo em
   * uma leitura parcial.
   */
  public void applyProviderBillMonth(LocalDate providerBillMonth) {
    if (providerBillMonth != null) {
      this.providerBillMonth = providerBillMonth.withDayOfMonth(1);
    }
  }

  /**
   * Metadados de parcelamento informados pela origem.
   *
   * <p>Assim como os demais metadados do provedor, valores ausentes preservam o estado atual em vez
   * de apagar o parcelamento em uma sincronização parcial.
   */
  public void applyInstallments(Integer installmentNumber, Integer totalInstallments) {
    if (installmentNumber == null || totalInstallments == null) {
      return;
    }
    if (installmentNumber < 1 || totalInstallments < 1 || installmentNumber > totalInstallments) {
      throw new IllegalArgumentException("Parcelamento inválido");
    }
    this.installmentNumber = installmentNumber;
    this.totalInstallments = totalInstallments;
  }

  public void setCategoryId(UUID categoryId) {
    this.categoryId = categoryId;
  }

  public void setPostedOn(LocalDate postedOn) {
    this.postedOn = Objects.requireNonNull(postedOn, "postedOn");
  }

  public void setAmountEffectiveEnc(byte[] amountEffectiveEnc) {
    this.amountEffectiveEnc = Objects.requireNonNull(amountEffectiveEnc, "amountEffectiveEnc");
  }

  public void setDescriptionEffectiveEnc(byte[] descriptionEffectiveEnc) {
    this.descriptionEffectiveEnc =
        Objects.requireNonNull(descriptionEffectiveEnc, "descriptionEffectiveEnc");
  }

  public void setNotesEnc(byte[] notesEnc) {
    this.notesEnc = notesEnc;
  }

  public void setAdjustmentReasonEnc(byte[] adjustmentReasonEnc) {
    this.adjustmentReasonEnc = adjustmentReasonEnc;
  }

  public void setType(TransactionType type) {
    this.type = Objects.requireNonNull(type, "type");
  }

  public void linkRelatedTransaction(UUID relatedTransactionId) {
    this.relatedTransactionId = relatedTransactionId;
  }

  public void setReconciliationState(ReconciliationState reconciliationState) {
    this.reconciliationState = Objects.requireNonNull(reconciliationState, "reconciliationState");
  }

  /** Atualiza dados vindos da origem mantendo o mesmo registro local. */
  public void applyImported(
      TransactionType type,
      TransactionStatus status,
      LocalDate postedOn,
      LocalDate sourcePostedOn,
      byte[] amountSourceEnc,
      byte[] amountEffectiveEnc,
      byte[] descriptionSourceEnc,
      byte[] descriptionEffectiveEnc,
      byte[] externalTransactionIdEnc,
      byte[] externalTransactionIdHash,
      byte[] dedupKey,
      byte[] fingerprint) {
    this.type = Objects.requireNonNull(type, "type");
    this.status = Objects.requireNonNull(status, "status");
    this.postedOn = Objects.requireNonNull(postedOn, "postedOn");
    this.sourcePostedOn = sourcePostedOn;
    this.amountSourceEnc = Objects.requireNonNull(amountSourceEnc, "amountSourceEnc");
    this.amountEffectiveEnc = Objects.requireNonNull(amountEffectiveEnc, "amountEffectiveEnc");
    this.descriptionSourceEnc =
        Objects.requireNonNull(descriptionSourceEnc, "descriptionSourceEnc");
    this.descriptionEffectiveEnc =
        Objects.requireNonNull(descriptionEffectiveEnc, "descriptionEffectiveEnc");
    this.externalTransactionIdEnc = externalTransactionIdEnc;
    this.externalTransactionIdHash = externalTransactionIdHash;
    this.dedupKey = dedupKey;
    this.fingerprint = fingerprint;
  }

  public void updateIdentity(
      byte[] externalTransactionIdEnc, byte[] externalTransactionIdHash, byte[] dedupKey) {
    this.externalTransactionIdEnc = externalTransactionIdEnc;
    this.externalTransactionIdHash = externalTransactionIdHash;
    this.dedupKey = dedupKey;
  }

  public void markStatus(TransactionStatus status) {
    this.status = Objects.requireNonNull(status, "status");
  }

  /**
   * Marca a transação como ausente na origem e a retira dos totais correntes.
   *
   * <p>A linha e o histórico permanecem; se a origem voltar a trazer o mesmo identificador, o
   * importador limpa a marca e restaura o status efetivo.
   */
  public void markSourceRemoved() {
    this.status = TransactionStatus.SOURCE_REMOVED;
    this.reconciliationState = ReconciliationState.SOURCE_REMOVED;
  }

  private static final String PROVIDER_PHANTOM_MARK = "providerPhantom";

  /**
   * Descarta um lançamento que o provedor inventou: sai dos totais e das listas e, ao contrário de
   * uma ausência na origem, não volta quando o provedor o reenvia.
   */
  public void discardAsProviderPhantom() {
    markSourceRemoved();
    markEdited(PROVIDER_PHANTOM_MARK);
  }

  public boolean isProviderPhantom() {
    return hasEdited(PROVIDER_PHANTOM_MARK);
  }

  /** Restaura uma transação que reapareceu na origem, mantendo a mesma linha e o histórico. */
  public void restoreFromSource(TransactionStatus restoredStatus) {
    this.status = Objects.requireNonNull(restoredStatus, "restoredStatus");
    this.reconciliationState = ReconciliationState.NONE;
  }
}
