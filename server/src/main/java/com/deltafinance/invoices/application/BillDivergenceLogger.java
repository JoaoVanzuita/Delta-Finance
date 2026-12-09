package com.deltafinance.invoices.application;

import com.deltafinance.invoices.domain.Invoice;
import com.deltafinance.invoices.domain.InvoiceRepository;
import java.math.BigDecimal;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.stereotype.Component;

/**
 * Registra a divergência entre as compras locais e a Bill (ADR-0027).
 *
 * <p>A divergência não aparece na tela: a fatura exibe o total do banco. O diagnóstico vai para o
 * log, só com contagens e identificadores internos, sem valores, descrições ou dados bancários.
 */
@Component
class BillDivergenceLogger {

  private static final Logger LOG = LoggerFactory.getLogger(BillDivergenceLogger.class);

  private final InvoiceRepository invoiceRepository;
  private final ProviderBillService providerBillService;

  BillDivergenceLogger(
      InvoiceRepository invoiceRepository, ProviderBillService providerBillService) {
    this.invoiceRepository = invoiceRepository;
    this.providerBillService = providerBillService;
  }

  /** Conta as faturas do cartão cujo total local difere do da Bill e registra o resultado. */
  int log(UUID userId, UUID cardAccountId) {
    List<Invoice> invoices =
        invoiceRepository.findByUserIdAndCardAccountIdOrderByCycleStartDesc(userId, cardAccountId);
    Map<UUID, ProviderBillView> views = providerBillService.views(userId, cardAccountId, invoices);
    int diverging = 0;
    for (ProviderBillView view : views.values()) {
      if (view.totalDifference() != null && new BigDecimal(view.totalDifference()).signum() != 0) {
        diverging++;
      }
    }
    if (diverging > 0) {
      LOG.info(
          "Divergência local x Bill no cartão {}: {} de {} faturas com Bill diferem das compras.",
          cardAccountId,
          diverging,
          views.size());
    }
    return diverging;
  }
}
