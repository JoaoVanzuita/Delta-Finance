package com.deltafinance.transactions.application;

import com.deltafinance.categories.application.CategoryService;
import com.deltafinance.shared.audit.AuditEventType;
import com.deltafinance.shared.audit.AuditService;
import com.deltafinance.shared.crypto.CryptoContext;
import com.deltafinance.shared.crypto.CryptoService;
import com.deltafinance.shared.crypto.EncryptedValueReader;
import com.deltafinance.shared.errors.ApiException;
import com.deltafinance.shared.errors.ConflictException;
import com.deltafinance.shared.errors.ErrorCode;
import com.deltafinance.shared.errors.NotFoundException;
import com.deltafinance.shared.errors.ValidationException;
import com.deltafinance.shared.money.Money;
import com.deltafinance.shared.time.Clock;
import com.deltafinance.transactions.api.TransactionCorrectionRequest;
import com.deltafinance.transactions.config.CategorizationProperties;
import com.deltafinance.transactions.domain.CategorySource;
import com.deltafinance.transactions.domain.CorrectionOrigin;
import com.deltafinance.transactions.domain.Transaction;
import com.deltafinance.transactions.domain.TransactionCorrection;
import com.deltafinance.transactions.domain.TransactionCorrectionRepository;
import com.deltafinance.transactions.domain.TransactionRepository;
import com.deltafinance.transactions.domain.TransactionType;
import java.math.BigDecimal;
import java.util.ArrayList;
import java.util.List;
import java.util.Map;
import java.util.Objects;
import java.util.UUID;
import org.springframework.context.ApplicationEventPublisher;
import org.springframework.http.HttpStatus;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

/**
 * Correções do usuário em transações.
 *
 * <p>Cada campo alterado gera um registro em {@code transaction_correction} com valores cifrados.
 * Campos corrigidos passam a prevalecer sobre sincronizações futuras (FR-059/FR-060); os valores
 * originais da origem continuam disponíveis para auditoria.
 */
@Service
public class TransactionCorrectionService {

  private static final String TABLE = "transaction";
  private static final String CORRECTION_TABLE = "transaction_correction";

  private final TransactionRepository transactionRepository;
  private final TransactionCorrectionRepository correctionRepository;
  private final CategoryService categoryService;
  private final TransactionQueryService queryService;
  private final CryptoService cryptoService;
  private final EncryptedValueReader encryptedValueReader;
  private final AuditService auditService;
  private final JdbcTemplate jdbcTemplate;
  private final ApplicationEventPublisher eventPublisher;
  private final PaidInvoiceGuard paidInvoiceGuard;
  private final TransactionSearchIndexService searchIndexService;
  private final CategoryNatureGuard categoryNatureGuard;
  private final CategorizationProperties categorizationProperties;
  private final Clock clock;
  private final TransactionMaterialRevisionService revisionService;

  public TransactionCorrectionService(
      TransactionRepository transactionRepository,
      TransactionCorrectionRepository correctionRepository,
      CategoryService categoryService,
      TransactionQueryService queryService,
      CryptoService cryptoService,
      EncryptedValueReader encryptedValueReader,
      AuditService auditService,
      JdbcTemplate jdbcTemplate,
      ApplicationEventPublisher eventPublisher,
      PaidInvoiceGuard paidInvoiceGuard,
      TransactionSearchIndexService searchIndexService,
      CategoryNatureGuard categoryNatureGuard,
      CategorizationProperties categorizationProperties,
      Clock clock,
      TransactionMaterialRevisionService revisionService) {
    this.revisionService = revisionService;
    this.transactionRepository = transactionRepository;
    this.correctionRepository = correctionRepository;
    this.categoryService = categoryService;
    this.queryService = queryService;
    this.cryptoService = cryptoService;
    this.encryptedValueReader = encryptedValueReader;
    this.auditService = auditService;
    this.jdbcTemplate = jdbcTemplate;
    this.eventPublisher = eventPublisher;
    this.paidInvoiceGuard = paidInvoiceGuard;
    this.searchIndexService = searchIndexService;
    this.categoryNatureGuard = categoryNatureGuard;
    this.categorizationProperties = categorizationProperties;
    this.clock = clock;
  }

  @Transactional
  public TransactionView correct(
      UUID userId, UUID transactionId, TransactionCorrectionRequest request) {
    Transaction transaction =
        transactionRepository
            .findByIdAndUserId(transactionId, userId)
            .orElseThrow(NotFoundException::new);
    boolean categoryMutation =
        (Boolean.TRUE.equals(request.clearCategory()) && transaction.getCategoryId() != null)
            || (request.categoryId() != null
                && !request.categoryId().equals(transaction.getCategoryId()));
    if (categoryMutation
        && !categorizationProperties.isEnabled()
        && !isHistoryRestore(userId, transactionId, request)) {
      throw new ApiException(
          HttpStatus.SERVICE_UNAVAILABLE,
          ErrorCode.CONFLICT,
          "A correção de categoria está desabilitada nesta instalação.");
    }
    boolean changesInvoiceMirror =
        request.description() != null || request.postedOn() != null || request.amount() != null;
    if (changesInvoiceMirror && paidInvoiceGuard.isInPaidInvoice(userId, transactionId)) {
      throw new ConflictException(
          "TRANSACTION_PAID_INVOICE",
          "A compra está em uma fatura paga; registre um ajuste explícito na fatura antes de "
              + "alterar valor, data ou descrição.");
    }
    boolean lockedTransferLeg = isLockedTransferLeg(userId, transaction);
    List<CorrectionDraft> drafts = new ArrayList<>();
    boolean descriptionChanged = false;
    boolean postedOnChanged = false;
    boolean amountChanged = false;
    CategoryChange categoryChange = null;

    if (request.description() != null) {
      String next = request.description().strip();
      if (next.isBlank() || next.length() > 500) {
        throw new ValidationException(
            "description", "A descrição deve ter entre 1 e 500 caracteres.");
      }
      String previous =
          decrypt(
              userId,
              transactionId,
              "description_effective",
              transaction.getDescriptionEffectiveEnc());
      if (!next.equals(previous)) {
        transaction.setDescriptionEffectiveEnc(
            encrypt(userId, transactionId, "description_effective", next));
        transaction.markEdited("description");
        drafts.add(new CorrectionDraft("description", previous, next));
        revisionService.recordEncryptedChange(userId, transactionId, null, null, previous, next);
        descriptionChanged = true;
      }
    }

    if (request.postedOn() != null && !request.postedOn().equals(transaction.getPostedOn())) {
      if (lockedTransferLeg) {
        throw transferLegLocked();
      }
      String previous = transaction.getPostedOn().toString();
      transaction.setPostedOn(request.postedOn());
      transaction.markEdited("postedOn");
      drafts.add(new CorrectionDraft("postedOn", previous, request.postedOn().toString()));
      postedOnChanged = true;
    }

    if (request.amount() != null) {
      BigDecimal previousAmount =
          new BigDecimal(
              decrypt(
                  userId, transactionId, "amount_effective", transaction.getAmountEffectiveEnc()));
      BigDecimal next = parseAmount(request.amount());
      BigDecimal signed = applySign(transaction.getType(), previousAmount, next);
      if (signed.compareTo(previousAmount) != 0) {
        if (lockedTransferLeg) {
          throw transferLegLocked();
        }
        transaction.setAmountEffectiveEnc(
            encrypt(userId, transactionId, "amount_effective", signed.toPlainString()));
        transaction.markEdited("amount");
        drafts.add(
            new CorrectionDraft("amount", previousAmount.toPlainString(), signed.toPlainString()));
        amountChanged = true;
        revisionService.recordEncryptedChange(
            userId,
            transactionId,
            previousAmount.toPlainString(),
            signed.toPlainString(),
            null,
            null);
      }
    }

    if (Boolean.TRUE.equals(request.clearCategory()) && request.categoryId() != null) {
      throw new ValidationException(
          "categoryId", "Escolha uma categoria ou limpe a categoria, não ambos.");
    }
    if (Boolean.TRUE.equals(request.clearCategory())) {
      if (transaction.getCategoryId() != null) {
        categoryNatureGuard.validateRemoval(userId, transaction);
        UUID previous = transaction.getCategoryId();
        CategorySource previousSource = transaction.getCategorySource();
        transaction.setCategoryId(null);
        transaction.markEdited("category");
        transaction.markUserOverride();
        drafts.add(new CorrectionDraft("category", previous.toString(), null));
        categoryChange =
            new CategoryChange(previous, null, previousSource, CategorySource.USER_OVERRIDE);
      }
    } else if (request.categoryId() != null
        && !request.categoryId().equals(transaction.getCategoryId())) {
      String descriptionForGuard =
          request.description() != null
              ? request.description().strip()
              : decrypt(
                  userId,
                  transactionId,
                  "description_effective",
                  transaction.getDescriptionEffectiveEnc());
      categoryNatureGuard.validateForTransaction(
          userId, transaction, request.categoryId(), descriptionForGuard);
      String previous =
          transaction.getCategoryId() == null ? null : transaction.getCategoryId().toString();
      UUID previousCategoryId = transaction.getCategoryId();
      CategorySource previousSource = transaction.getCategorySource();
      transaction.setCategoryId(request.categoryId());
      transaction.markEdited("category");
      transaction.markUserOverride();
      drafts.add(new CorrectionDraft("category", previous, request.categoryId().toString()));
      categoryChange =
          new CategoryChange(
              previousCategoryId,
              request.categoryId(),
              previousSource,
              CategorySource.USER_OVERRIDE);
    }

    boolean clearRelated = Boolean.TRUE.equals(request.clearRelatedTransactionId());
    if (clearRelated && request.relatedTransactionId() != null) {
      throw new ValidationException(
          "relatedTransactionId", "Escolha uma compra original ou remova o vínculo, não ambos.");
    }
    if (clearRelated) {
      if (transaction.getType() != TransactionType.REFUND
          && transaction.getType() != TransactionType.CHARGEBACK) {
        throw new ValidationException(
            "clearRelatedTransactionId",
            "Somente reembolsos e chargebacks podem ter vínculo removido.");
      }
      if (transaction.getRelatedTransactionId() != null) {
        String previous = transaction.getRelatedTransactionId().toString();
        transaction.linkRelatedTransaction(null);
        transaction.markEdited("relatedTransactionId");
        drafts.add(new CorrectionDraft("relatedTransactionId", previous, null));
      }
    }
    if (request.relatedTransactionId() != null) {
      if (transaction.getType() != TransactionType.REFUND
          && transaction.getType() != TransactionType.CHARGEBACK) {
        throw new ValidationException(
            "relatedTransactionId", "Somente reembolsos e chargebacks podem ser vinculados.");
      }
      Transaction original =
          transactionRepository
              .findByIdAndUserId(request.relatedTransactionId(), userId)
              .orElseThrow(NotFoundException::new);
      if (original.getId().equals(transaction.getId())
          || !original.getAccountId().equals(transaction.getAccountId())
          || original.getType() != TransactionType.DEBIT) {
        throw new ValidationException(
            "relatedTransactionId", "A original deve ser uma despesa da mesma conta.");
      }
      if (!original.getId().equals(transaction.getRelatedTransactionId())) {
        String previous =
            transaction.getRelatedTransactionId() == null
                ? null
                : transaction.getRelatedTransactionId().toString();
        transaction.linkRelatedTransaction(original.getId());
        drafts.add(
            new CorrectionDraft("relatedTransactionId", previous, original.getId().toString()));
      }
    }

    if (request.notes() != null) {
      String next = request.notes().strip();
      if (next.length() > 2000) {
        throw new ValidationException(
            "notes", "As observações devem ter no máximo 2000 caracteres.");
      }
      String previous =
          transaction.getNotesEnc() == null
              ? null
              : decrypt(userId, transactionId, "notes", transaction.getNotesEnc());
      // Campo vazio e ausente são equivalentes: salvar o formulário sem mudar nada não
      // deve marcar "notes" em edited_fields nem criar uma correção artificial.
      String previousComparable = previous == null ? "" : previous;
      if (!Objects.equals(next, previousComparable)) {
        transaction.setNotesEnc(
            next.isEmpty() ? null : encrypt(userId, transactionId, "notes", next));
        transaction.markEdited("notes");
        drafts.add(new CorrectionDraft("notes", previous, next));
      }
    }

    if (request.excludedFromAnalysis() != null
        && request.excludedFromAnalysis() != transaction.isExcludedFromAnalysis()) {
      boolean previous = transaction.isExcludedFromAnalysis();
      transaction.setExcludedFromAnalysis(request.excludedFromAnalysis());
      transaction.markEdited("excludedFromAnalysis");
      drafts.add(
          new CorrectionDraft(
              "excludedFromAnalysis",
              Boolean.toString(previous),
              request.excludedFromAnalysis().toString()));
    }

    if (drafts.isEmpty()) {
      boolean relationshipNoOp = clearRelated && transaction.getRelatedTransactionId() == null;
      boolean categoryNoOp =
          (Boolean.TRUE.equals(request.clearCategory()) && transaction.getCategoryId() == null)
              || (request.categoryId() != null
                  && request.categoryId().equals(transaction.getCategoryId()));
      boolean excludedNoOp =
          request.excludedFromAnalysis() != null
              && request.excludedFromAnalysis() == transaction.isExcludedFromAnalysis();
      if (categoryNoOp || relationshipNoOp || excludedNoOp) {
        // Repetir a mesma correção é idempotente: não cria histórico nem falha com 422.
        return queryService.get(userId, transactionId);
      }
      throw new ValidationException("fields", "Nenhum campo foi alterado.");
    }

    transactionRepository.saveAndFlush(transaction);
    if (descriptionChanged) {
      searchIndexService.reindex(transaction);
    }
    for (CorrectionDraft draft : drafts) {
      UUID correctionId = UUID.randomUUID();
      TransactionCorrection correction =
          new TransactionCorrection(
              correctionId,
              userId,
              transactionId,
              draft.field(),
              draft.previous() == null
                  ? null
                  : cryptoService.encrypt(
                      draft.previous(),
                      new CryptoContext(userId, CORRECTION_TABLE, "old_value", correctionId)),
              draft.next() == null
                  ? null
                  : cryptoService.encrypt(
                      draft.next(),
                      new CryptoContext(userId, CORRECTION_TABLE, "new_value", correctionId)),
              clock.now());
      if (categoryChange != null && "category".equals(draft.field())) {
        correction.withCategoryProvenance(
            CorrectionOrigin.USER_OVERRIDE,
            categoryChange.previousCategoryId(),
            categoryChange.nextCategoryId(),
            categoryChange.sourceBefore(),
            categoryChange.sourceAfter(),
            null,
            null);
        if (request.reason() != null) {
          String reason = request.reason().strip();
          if (reason.length() > 500) {
            throw new ValidationException("reason", "O motivo deve ter no máximo 500 caracteres.");
          }
          if (!reason.isEmpty()) {
            correction.setReasonEnc(
                cryptoService.encrypt(
                    reason, new CryptoContext(userId, CORRECTION_TABLE, "reason", correctionId)));
          }
        }
      }
      correctionRepository.save(correction);
    }
    auditService.record(
        userId,
        AuditEventType.TRANSACTION_CORRECTED,
        "transaction",
        transactionId,
        Map.of("fields", String.join(",", drafts.stream().map(CorrectionDraft::field).toList())));
    boolean financialChange =
        drafts.stream().anyMatch(draft -> !"excludedFromAnalysis".equals(draft.field()));
    if (financialChange) {
      eventPublisher.publishEvent(new TransactionFinancialChangedEvent(userId, transactionId));
    }
    return queryService.get(userId, transactionId);
  }

  /** Reversões pelo histórico continuam disponíveis mesmo com a flag de categorização desligada. */
  private boolean isHistoryRestore(
      UUID userId, UUID transactionId, TransactionCorrectionRequest request) {
    List<TransactionCorrection> history =
        correctionRepository.findByUserIdAndTransactionIdOrderByChangedAtAsc(userId, transactionId);
    if (Boolean.TRUE.equals(request.clearCategory())) {
      return history.stream()
          .anyMatch(
              correction ->
                  "category".equals(correction.getFieldName())
                      && (correction.getNewCategoryId() == null
                          || correction.getOldCategoryId() == null));
    }
    if (request.categoryId() == null) {
      return false;
    }
    return history.stream()
        .anyMatch(
            correction ->
                "category".equals(correction.getFieldName())
                    && (request.categoryId().equals(correction.getOldCategoryId())
                        || request.categoryId().equals(correction.getNewCategoryId())));
  }

  private boolean isLockedTransferLeg(UUID userId, Transaction transaction) {
    if (transaction.getType() == TransactionType.TRANSFER
        && transaction.getRelatedTransactionId() != null) {
      return true;
    }
    Long confirmed =
        jdbcTemplate.queryForObject(
            "select count(*) from internal_match where user_id = ? and status = 'CONFIRMED'"
                + " and (debit_transaction_id = ? or credit_transaction_id = ?)",
            Long.class,
            userId,
            transaction.getId(),
            transaction.getId());
    return confirmed != null && confirmed > 0;
  }

  private static ConflictException transferLegLocked() {
    return new ConflictException(
        ErrorCode.CONFLICT,
        "Valor e data de uma perna de transferência não podem ser alterados. "
            + "Exclua e recrie o par se precisar mudar o valor ou a data.");
  }

  private static BigDecimal applySign(
      TransactionType type, BigDecimal previous, BigDecimal requested) {
    BigDecimal magnitude = requested.abs();
    if (type == TransactionType.ADJUSTMENT) {
      return Money.scaled(requested);
    }
    if (previous.signum() < 0 || (previous.signum() == 0 && type == TransactionType.DEBIT)) {
      return Money.scaled(magnitude.negate());
    }
    return Money.scaled(magnitude);
  }

  private static BigDecimal parseAmount(String value) {
    try {
      return new BigDecimal(value.trim());
    } catch (NumberFormatException exception) {
      throw new ValidationException("amount", "Valor inválido.");
    }
  }

  private String decrypt(UUID userId, UUID transactionId, String column, byte[] value) {
    return encryptedValueReader.read(userId, TABLE, column, transactionId, value);
  }

  private byte[] encrypt(UUID userId, UUID transactionId, String column, String value) {
    return cryptoService.encrypt(value, new CryptoContext(userId, TABLE, column, transactionId));
  }

  private record CorrectionDraft(String field, String previous, String next) {}

  private record CategoryChange(
      UUID previousCategoryId,
      UUID nextCategoryId,
      CategorySource sourceBefore,
      CategorySource sourceAfter) {}
}
