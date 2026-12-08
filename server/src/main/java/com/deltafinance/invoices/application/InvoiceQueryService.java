package com.deltafinance.invoices.application;

import com.deltafinance.invoices.domain.Invoice;
import com.deltafinance.invoices.domain.InvoiceItemRepository;
import com.deltafinance.invoices.domain.InvoicePaymentRepository;
import com.deltafinance.invoices.domain.InvoiceRepository;
import com.deltafinance.invoices.domain.InvoiceStatus;
import com.deltafinance.shared.crypto.EncryptedValueReader;
import com.deltafinance.shared.errors.NotFoundException;
import com.deltafinance.shared.errors.ValidationException;
import com.deltafinance.shared.money.Money;
import com.deltafinance.shared.pagination.CursorPage;
import java.math.BigDecimal;
import java.nio.charset.StandardCharsets;
import java.time.LocalDate;
import java.time.YearMonth;
import java.util.Base64;
import java.util.Collection;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import org.springframework.stereotype.Service;

/** Consultas de faturas, itens e pagamentos com escopo de usuário/cartão. */
@Service
public class InvoiceQueryService {

  private static final String INVOICE_TABLE = "invoice";

  private final InvoiceRepository invoiceRepository;
  private final InvoiceItemRepository itemRepository;
  private final InvoicePaymentRepository paymentRepository;
  private final InvoiceItemService itemService;
  private final InvoicePaymentService paymentService;
  private final InvoicePaymentPairService paymentPairService;
  private final ProviderBillService providerBillService;
  private final EncryptedValueReader encryptedValueReader;
  private final CardCycleService cardCycleService;
  private final InvoiceCycleLookup invoiceCycleLookup;

  public InvoiceQueryService(
      InvoiceRepository invoiceRepository,
      InvoiceItemRepository itemRepository,
      InvoicePaymentRepository paymentRepository,
      InvoiceItemService itemService,
      InvoicePaymentService paymentService,
      InvoicePaymentPairService paymentPairService,
      ProviderBillService providerBillService,
      EncryptedValueReader encryptedValueReader,
      CardCycleService cardCycleService,
      InvoiceCycleLookup invoiceCycleLookup) {
    this.invoiceRepository = invoiceRepository;
    this.itemRepository = itemRepository;
    this.paymentRepository = paymentRepository;
    this.itemService = itemService;
    this.paymentService = paymentService;
    this.paymentPairService = paymentPairService;
    this.providerBillService = providerBillService;
    this.encryptedValueReader = encryptedValueReader;
    this.cardCycleService = cardCycleService;
    this.invoiceCycleLookup = invoiceCycleLookup;
  }

  public CursorPage<InvoiceView> list(UUID userId, UUID cardAccountId, String cursor, int limit) {
    List<Invoice> all =
        invoiceRepository.findByUserIdAndCardAccountIdOrderByCycleStartDesc(userId, cardAccountId);
    Map<UUID, ProviderBillView> providerBills =
        providerBillService.views(userId, cardAccountId, all);
    List<InvoiceView> views = new java.util.ArrayList<>();
    for (Invoice invoice : all) {
      views.add(toView(invoice, providerBills.get(invoice.getId())));
    }
    // Bills sem fatura local entram no histórico com origem oficial e detalhamento incompleto.
    views.addAll(providerBillService.orphanInvoices(userId, cardAccountId, all));
    views.sort(
        java.util.Comparator.comparing(InvoiceView::cycleStart)
            .thenComparing(InvoiceView::id)
            .reversed());
    Cursor decoded = decode(cursor);
    List<InvoiceView> filtered = views;
    if (decoded != null) {
      filtered =
          views.stream()
              .filter(
                  invoice ->
                      invoice.cycleStart().isBefore(decoded.cycleStart())
                          || (invoice.cycleStart().equals(decoded.cycleStart())
                              && invoice.id().compareTo(decoded.id()) < 0))
              .toList();
    }
    int pageSize = Math.min(100, Math.max(1, limit));
    boolean hasMore = filtered.size() > pageSize;
    List<InvoiceView> page = hasMore ? filtered.subList(0, pageSize) : filtered;
    String nextCursor =
        hasMore && !page.isEmpty()
            ? encode(page.getLast().cycleStart(), page.getLast().id())
            : null;
    return hasMore ? CursorPage.of(page, nextCursor) : CursorPage.last(page);
  }

  public InvoiceDetailView detail(UUID userId, UUID invoiceId) {
    Invoice invoice = invoiceRepository.findByIdAndUserId(invoiceId, userId).orElse(null);
    if (invoice == null) {
      // Identificador de Bill sem fatura local: leitura oficial, sem itens nem pagamentos.
      return new InvoiceDetailView(
          providerBillService.orphanInvoice(userId, invoiceId), List.of(), List.of(), List.of());
    }
    List<InvoiceItemView> items =
        itemRepository
            .findByUserIdAndInvoiceIdAndRemovedAtIsNullOrderByOccurredOnAscCreatedAtAsc(
                userId, invoiceId)
            .stream()
            .map(itemService::toView)
            .toList();
    List<InvoicePaymentView> payments =
        paymentRepository
            .findByUserIdAndInvoiceIdOrderByPaidOnAscCreatedAtAsc(userId, invoiceId)
            .stream()
            .map(paymentService::toView)
            .toList();
    return new InvoiceDetailView(
        toViews(userId, invoice.getCardAccountId(), List.of(invoice)).getFirst(),
        items,
        payments,
        paymentPairService.pairs(userId, invoiceId));
  }

  /**
   * Consulta somente leitura da fatura pelo mês civil de vencimento.
   *
   * <p>Valida a posse e o tipo do cartão antes de revelar qualquer recorte, escolhe a primeira
   * fatura na ordenação estável quando não há {@code invoiceId}, e diferencia mês vazio de cartão
   * alheio/inexistente. Nenhuma fatura é criada, nenhum crédito é aplicado e nenhum estado muda.
   */
  public InvoiceMonthDetailView monthDetail(
      UUID userId, UUID cardAccountId, YearMonth month, UUID invoiceId) {
    cardCycleService.requireCard(userId, cardAccountId);
    List<InvoiceView> history = viewsWithOfficialOnly(userId, cardAccountId);
    List<InvoiceView> sameMonth = invoiceCycleLookup.sameMonth(history, month);
    InvoiceView selected;
    if (invoiceId != null) {
      selected =
          sameMonth.stream()
              .filter(candidate -> candidate.id().equals(invoiceId))
              .findFirst()
              .orElseThrow(NotFoundException::new);
    } else if (sameMonth.isEmpty()) {
      InvoiceView nearest = invoiceCycleLookup.nearest(history, month);
      throw new InvoiceMonthNotFoundException(
          nearest == null ? null : InvoiceReferenceView.from(nearest));
    } else {
      selected = sameMonth.getFirst();
    }
    InvoiceDetailView detail = detail(userId, selected.id());
    return new InvoiceMonthDetailView(
        detail,
        sameMonth.stream().map(InvoiceReferenceView::from).toList(),
        purchasesTotal(detail));
  }

  /**
   * Total bruto das compras do ciclo: apenas itens efetivos PURCHASE e INSTALLMENT, uma vez por
   * item. Créditos, estornos, ajustes, tributos, juros e pagamentos não entram. Fatura
   * exclusivamente oficial ou com lacuna de compras não tem total inferível.
   */
  private static String purchasesTotal(InvoiceDetailView detail) {
    InvoiceView invoice = detail.invoice();
    if (invoice.officialOnly() || invoice.missingPurchases()) {
      return null;
    }
    BigDecimal total = BigDecimal.ZERO;
    for (InvoiceItemView item : detail.items()) {
      if ("PURCHASE".equals(item.kind()) || "INSTALLMENT".equals(item.kind())) {
        total = total.add(new BigDecimal(item.amount()));
      }
    }
    return Money.plain(total);
  }

  public InvoiceView get(UUID userId, UUID invoiceId) {
    Invoice invoice = requireInvoice(userId, invoiceId);
    return toViews(userId, invoice.getCardAccountId(), List.of(invoice)).getFirst();
  }

  /**
   * Próxima fatura a exigir atenção: não paga, com saldo em aberto maior que zero e vencimento até
   * o horizonte informado (inclusive), restrita aos cartões do filtro atual. Uma única consulta por
   * cartões; a próxima fatura vence primeiro.
   */
  public InvoiceView nextDueInvoice(
      UUID userId, Collection<UUID> cardAccountIds, LocalDate today, LocalDate horizon) {
    if (cardAccountIds == null || cardAccountIds.isEmpty()) {
      return null;
    }
    for (Invoice invoice :
        invoiceRepository.findByUserIdAndCardAccountIdInOrderByDueDateAsc(userId, cardAccountIds)) {
      if (invoice.getStatus() == InvoiceStatus.PAID) {
        continue;
      }
      if (invoice.getDueDate() == null || invoice.getDueDate().isAfter(horizon)) {
        continue;
      }
      String outstanding = decrypt(invoice, "outstanding", invoice.getOutstandingEnc());
      if (outstanding == null
          || outstanding.isBlank()
          || new BigDecimal(outstanding).signum() <= 0) {
        continue;
      }
      return toView(invoice, null);
    }
    return null;
  }

  /**
   * Fatura aberta de cada cartão: a {@code OPEN} de ciclo mais recente já iniciado, com total maior
   * que zero (ADR-0016). Uma única consulta para todos os cartões.
   *
   * <p>As compras dessa fatura só entram no gasto no mês do vencimento (ADR-0016); a lista dá
   * visibilidade ao que já foi gasto no ciclo corrente.
   */
  public List<InvoiceView> openInvoices(
      UUID userId, Collection<UUID> cardAccountIds, LocalDate today) {
    if (cardAccountIds == null || cardAccountIds.isEmpty()) {
      return List.of();
    }
    Map<UUID, Invoice> current = new java.util.HashMap<>();
    for (Invoice invoice :
        invoiceRepository.findByUserIdAndCardAccountIdInOrderByDueDateAsc(userId, cardAccountIds)) {
      if (invoice.getStatus() != InvoiceStatus.OPEN
          || invoice.getCycleStart() == null
          || invoice.getCycleStart().isAfter(today)) {
        continue;
      }
      current.merge(
          invoice.getCardAccountId(),
          invoice,
          (existing, candidate) ->
              candidate.getCycleStart().isAfter(existing.getCycleStart()) ? candidate : existing);
    }
    List<InvoiceView> result = new java.util.ArrayList<>();
    for (Invoice invoice : current.values()) {
      InvoiceView view = toView(invoice, null);
      if (view.total() != null && new BigDecimal(view.total()).signum() > 0) {
        result.add(view);
      }
    }
    return result;
  }

  /** Converte faturas em visões carregando as Bills oficiais uma única vez por cartão. */
  public List<InvoiceView> toViews(UUID userId, UUID cardAccountId, List<Invoice> invoices) {
    Map<UUID, ProviderBillView> providerBills =
        providerBillService.views(userId, cardAccountId, invoices);
    return invoices.stream()
        .map(invoice -> toView(invoice, providerBills.get(invoice.getId())))
        .toList();
  }

  /** Visões locais e Bills oficiais sem fatura local, para listas e totais consolidados. */
  public List<InvoiceView> viewsWithOfficialOnly(UUID userId, UUID cardAccountId) {
    List<Invoice> invoices =
        invoiceRepository.findByUserIdAndCardAccountIdOrderByCycleStartDesc(userId, cardAccountId);
    List<InvoiceView> views = new java.util.ArrayList<>(toViews(userId, cardAccountId, invoices));
    views.addAll(providerBillService.orphanInvoices(userId, cardAccountId, invoices));
    return views;
  }

  public Invoice requireInvoice(UUID userId, UUID invoiceId) {
    return invoiceRepository
        .findByIdAndUserId(invoiceId, userId)
        .orElseThrow(NotFoundException::new);
  }

  InvoiceView toView(Invoice invoice, ProviderBillView providerBill) {
    String minimumPayment =
        invoice.getMinimumPaymentEnc() == null
            ? null
            : decrypt(invoice, "minimum_payment", invoice.getMinimumPaymentEnc());
    if (minimumPayment == null && providerBill != null) {
      minimumPayment = providerBill.minimumPayment();
    }
    String localTotal = decrypt(invoice, "total", invoice.getTotalEnc());
    String paymentsTotal = decrypt(invoice, "payments_total", invoice.getPaymentsTotalEnc());
    localTotal = localTotal == null ? "0.00" : localTotal;
    paymentsTotal = paymentsTotal == null ? "0.00" : paymentsTotal;
    // O total do banco é o exibido; a divergência com as compras conhecidas fica em providerBill.
    InvoiceTotalSource totalSource = InvoiceTotalSource.of(providerBill);
    String total = totalSource.isProviderBill() ? providerBill.total() : localTotal;
    boolean missingPurchases =
        new BigDecimal(localTotal).signum() == 0 && new BigDecimal(paymentsTotal).signum() > 0;
    return new InvoiceView(
        invoice.getId(),
        invoice.getCardAccountId(),
        invoice.getCycleStart(),
        invoice.getCycleEnd(),
        invoice.getClosingDate(),
        invoice.getDueDate(),
        invoice.getStatus().name(),
        total,
        totalSource.name(),
        paymentsTotal,
        decrypt(invoice, "outstanding", invoice.getOutstandingEnc()),
        decrypt(invoice, "applied_credit", invoice.getAppliedCreditEnc()),
        minimumPayment,
        invoice.getSource().name(),
        invoice.isHasAdjustments(),
        invoice.getAdjustmentCount(),
        providerBill,
        missingPurchases,
        false);
  }

  private String decrypt(Invoice invoice, String column, byte[] value) {
    return encryptedValueReader.read(
        invoice.getUserId(), INVOICE_TABLE, column, invoice.getId(), value);
  }

  private static String encode(LocalDate cycleStart, UUID id) {
    String raw = cycleStart + "|" + id;
    return Base64.getUrlEncoder()
        .withoutPadding()
        .encodeToString(raw.getBytes(StandardCharsets.UTF_8));
  }

  private static Cursor decode(String cursor) {
    if (cursor == null || cursor.isBlank()) {
      return null;
    }
    try {
      String raw = new String(Base64.getUrlDecoder().decode(cursor), StandardCharsets.UTF_8);
      int separator = raw.indexOf('|');
      if (separator <= 0) {
        throw new IllegalArgumentException("cursor sem separador");
      }
      return new Cursor(
          LocalDate.parse(raw.substring(0, separator)),
          UUID.fromString(raw.substring(separator + 1)));
    } catch (RuntimeException exception) {
      throw new ValidationException("cursor", "Cursor inválido.");
    }
  }

  private record Cursor(LocalDate cycleStart, UUID id) {}
}
