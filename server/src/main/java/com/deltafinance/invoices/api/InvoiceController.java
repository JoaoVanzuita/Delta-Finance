package com.deltafinance.invoices.api;

import com.deltafinance.invoices.application.InvoiceItemCorrectionView;
import com.deltafinance.invoices.application.InvoiceItemService;
import com.deltafinance.invoices.application.InvoiceItemView;
import com.deltafinance.invoices.application.InvoicePaymentPairService;
import com.deltafinance.invoices.application.InvoicePaymentService;
import com.deltafinance.invoices.application.InvoicePaymentView;
import com.deltafinance.invoices.application.InvoiceQueryService;
import com.deltafinance.invoices.application.InvoiceReconciliationService;
import com.deltafinance.invoices.application.InvoiceView;
import com.deltafinance.security.AuthenticatedUser;
import com.deltafinance.shared.pagination.CursorPage;
import jakarta.validation.Valid;
import java.time.YearMonth;
import java.time.format.DateTimeFormatter;
import java.time.format.DateTimeParseException;
import java.time.format.ResolverStyle;
import java.util.List;
import java.util.Locale;
import java.util.UUID;
import org.springframework.http.HttpStatus;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PatchMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequestMapping("/api/v1")
public class InvoiceController {

  private final InvoiceQueryService queryService;
  private final InvoiceItemService itemService;
  private final InvoicePaymentService paymentService;
  private final InvoicePaymentPairService paymentPairService;
  private final InvoiceReconciliationService reconciliationService;
  private final AuthenticatedUser authenticatedUser;

  public InvoiceController(
      InvoiceQueryService queryService,
      InvoiceItemService itemService,
      InvoicePaymentService paymentService,
      InvoicePaymentPairService paymentPairService,
      InvoiceReconciliationService reconciliationService,
      AuthenticatedUser authenticatedUser) {
    this.queryService = queryService;
    this.itemService = itemService;
    this.paymentService = paymentService;
    this.paymentPairService = paymentPairService;
    this.reconciliationService = reconciliationService;
    this.authenticatedUser = authenticatedUser;
  }

  @GetMapping("/cards/{accountId}/invoices")
  public InvoicePageResponse list(
      @PathVariable UUID accountId,
      @RequestParam(required = false) String cursor,
      @RequestParam(defaultValue = "20") int limit) {
    CursorPage<InvoiceView> page =
        queryService.list(authenticatedUser.requireId(), accountId, cursor, limit);
    return new InvoicePageResponse(
        page.items().stream().map(InvoiceView::withoutProviderBill).toList(),
        page.nextCursor(),
        page.hasMore());
  }

  @GetMapping("/cards/{accountId}/invoices/by-month/{month}")
  public InvoiceMonthDetailResponse monthDetail(
      @PathVariable UUID accountId,
      @PathVariable String month,
      @RequestParam(required = false) UUID invoiceId) {
    return InvoiceMonthDetailResponse.from(
        queryService.monthDetail(
            authenticatedUser.requireId(), accountId, parseMonth(month), invoiceId));
  }

  private static YearMonth parseMonth(String value) {
    try {
      YearMonth parsed =
          YearMonth.parse(
              value,
              DateTimeFormatter.ofPattern("uuuu-MM", Locale.ROOT)
                  .withResolverStyle(ResolverStyle.STRICT));
      if (parsed.getYear() < 1) {
        throw new IllegalArgumentException("Ano fora do intervalo permitido.");
      }
      return parsed;
    } catch (DateTimeParseException exception) {
      throw new IllegalArgumentException("Mês inválido.", exception);
    }
  }

  @GetMapping("/invoices/{id}")
  public InvoiceDetailResponse detail(@PathVariable UUID id) {
    return InvoiceDetailResponse.from(queryService.detail(authenticatedUser.requireId(), id));
  }

  @PostMapping("/invoices/{id}/items")
  @ResponseStatus(HttpStatus.CREATED)
  public InvoiceItemView addItem(
      @PathVariable UUID id, @Valid @RequestBody InvoiceItemRequest request) {
    InvoiceItemView view = itemService.add(authenticatedUser.requireId(), id, request);
    return view;
  }

  @PatchMapping("/invoice-items/{id}")
  public InvoiceItemView updateItem(
      @PathVariable UUID id, @Valid @RequestBody InvoiceItemRequest request) {
    return itemService.update(authenticatedUser.requireId(), id, request);
  }

  @DeleteMapping("/invoice-items/{id}")
  @ResponseStatus(HttpStatus.NO_CONTENT)
  public void removeItem(@PathVariable UUID id) {
    itemService.remove(authenticatedUser.requireId(), id);
  }

  @GetMapping("/invoice-items/{id}/corrections")
  public List<InvoiceItemCorrectionView> corrections(@PathVariable UUID id) {
    List<InvoiceItemCorrectionView> views =
        itemService.corrections(authenticatedUser.requireId(), id);
    return views.stream().toList();
  }

  @PostMapping("/invoices/{id}/payments")
  @ResponseStatus(HttpStatus.CREATED)
  public InvoicePaymentView addPayment(
      @PathVariable UUID id, @Valid @RequestBody InvoicePaymentRequest request) {
    InvoicePaymentView view = paymentService.add(authenticatedUser.requireId(), id, request);
    return view;
  }

  @PostMapping("/invoices/{id}/payment-pairs/decision")
  public InvoiceDetailResponse decidePaymentPair(
      @PathVariable UUID id, @Valid @RequestBody InvoicePaymentPairDecisionRequest request) {
    UUID userId = authenticatedUser.requireId();
    paymentPairService.decide(userId, id, request);
    return InvoiceDetailResponse.from(queryService.detail(userId, id));
  }

  /**
   * Conciliação manual do total local com o total do banco.
   *
   * @deprecated a partir da F21 o total exibido já é o do banco e a divergência aparece como aviso.
   *     Nenhuma tela chama esta rota; ela continua respondendo e sendo auditada até a limpeza
   *     técnica da fase seguinte.
   */
  @Deprecated(since = "0.2.0")
  @PostMapping("/invoices/{id}/reconcile-provider")
  public InvoiceDetailResponse reconcileWithProvider(
      @PathVariable UUID id, @Valid @RequestBody InvoiceReconciliationRequest request) {
    UUID userId = authenticatedUser.requireId();
    reconciliationService.reconcile(userId, id, request.reason());
    return InvoiceDetailResponse.from(queryService.detail(userId, id));
  }
}
