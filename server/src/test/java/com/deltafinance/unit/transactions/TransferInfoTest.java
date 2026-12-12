package com.deltafinance.unit.transactions;

import static org.assertj.core.api.Assertions.assertThat;

import com.deltafinance.transactions.application.TransactionMatchingView;
import com.deltafinance.transactions.application.TransactionView;
import com.deltafinance.transactions.application.TransactionViewAssembler;
import com.deltafinance.transactions.application.TransferInfo;
import java.time.LocalDate;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.UUID;
import org.junit.jupiter.api.Test;

class TransferInfoTest {

  private static final UUID OWN = UUID.randomUUID();
  private static final UUID OTHER = UUID.randomUUID();
  private static final UUID OTHER_ACCOUNT = UUID.randomUUID();

  @Test
  void parConfirmadoApontaParaAContaDaOutraPerna() {
    UUID debit = UUID.randomUUID();
    UUID credit = UUID.randomUUID();
    TransactionMatchingView matching =
        new TransactionMatchingView(
            "TRANSFER", "AUTO", UUID.randomUUID(), null, List.of("UNDO"), List.of(), debit, credit);
    TransferInfo info =
        TransactionViewAssembler.transferInfo(
            view(debit, "-100.00", "Pix enviado", null, "POSTED", matching),
            Set.of(),
            Map.of(credit, OTHER_ACCOUNT, debit, OWN));
    assertThat(info).isEqualTo(new TransferInfo("OUT", "ACCOUNT", OTHER_ACCOUNT));
  }

  @Test
  void vinculoPendenteNaoViraTransferencia() {
    UUID debit = UUID.randomUUID();
    TransactionMatchingView matching =
        new TransactionMatchingView(
            "TRANSFER",
            "AUTO",
            UUID.randomUUID(),
            null,
            List.of("CONFIRM", "REJECT"),
            List.of(),
            debit,
            UUID.randomUUID());
    assertThat(
            TransactionViewAssembler.transferInfo(
                view(debit, "-100.00", "Pix enviado", null, "POSTED", matching),
                Set.of(),
                Map.of()))
        .isNull();
  }

  @Test
  void espelhoDeCofrinhoSemParEhReservaDeEntrada() {
    TransferInfo info =
        TransactionViewAssembler.transferInfo(
            view(OWN, "50.00", "Dinheiro retirado", null, "POSTED", null), Set.of(), Map.of());
    assertThat(info).isEqualTo(new TransferInfo("IN", "RESERVE", null));
  }

  @Test
  void categoriaInternaSemParEhContaNaoConectada() {
    UUID category = UUID.randomUUID();
    TransferInfo info =
        TransactionViewAssembler.transferInfo(
            view(OWN, "-30.00", "TED para Fulano", category, "POSTED", null),
            Set.of(category),
            Map.of());
    assertThat(info).isEqualTo(new TransferInfo("OUT", "UNCONNECTED", null));
  }

  @Test
  void pixParaTerceiroEPagamentoDeFaturaNaoSaoTransferenciaInterna() {
    assertThat(
            TransactionViewAssembler.transferInfo(
                view(OWN, "-30.00", "Pix Padaria", null, "POSTED", null), Set.of(), Map.of()))
        .isNull();
    assertThat(
            TransactionViewAssembler.transferInfo(
                view(OWN, "-900.00", "Pagamento de fatura", UUID.randomUUID(), "POSTED", null),
                Set.of(),
                Map.of()))
        .isNull();
  }

  private static TransactionView view(
      UUID id,
      String amount,
      String description,
      UUID categoryId,
      String status,
      TransactionMatchingView matching) {
    return new TransactionView(
        id,
        OWN,
        categoryId,
        null,
        "IMPORTED",
        "EXPENSE",
        status,
        LocalDate.of(2026, 12, 1),
        amount,
        "BRL",
        description,
        List.of(),
        "UNMATCHED",
        null,
        null,
        null,
        null,
        null,
        null,
        null,
        null,
        null,
        null,
        null,
        null,
        null,
        null,
        null,
        null,
        null,
        null,
        null,
        null,
        null,
        null,
        null,
        null,
        false,
        matching,
        List.of());
  }
}
