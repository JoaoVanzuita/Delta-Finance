package com.deltafinance.investments.application;

import java.math.BigDecimal;
import java.time.LocalDate;
import java.util.List;
import java.util.UUID;

/**
 * Porta de leitura dos fechamentos patrimoniais usada pelo rendimento.
 *
 * <p>A implementação pertence ao módulo {@code wealth}, que já depende de investimentos. A leitura
 * é feita em lote, com limites inclusivos, para que a série mensal não consulte o histórico dentro
 * de um laço. Um fechamento sem qualquer item de investimento não comprova carteira zerada: a
 * ausência de evidência é diferente de zero observado.
 */
public interface InvestmentReturnSnapshotReader {

  /**
   * Fechamentos com data de referência em {@code [from, to]}, em ordem crescente. Inclui o
   * fechamento anterior ao primeiro mês calculado quando estiver nesse intervalo.
   */
  List<Observation> observations(UUID userId, LocalDate from, LocalDate to);

  /** Fechamento datado e imutável, com a completude registrada na captura. */
  record Observation(LocalDate referenceDate, String completeness, List<Position> positions) {

    public Observation {
      positions = List.copyOf(positions);
    }

    /** Só há evidência de carteira quando o fechamento observou ao menos uma posição. */
    public boolean hasInvestmentEvidence() {
      return !positions.isEmpty();
    }
  }

  /**
   * Item de investimento observado. {@code included=false} registra uma posição excluída do
   * consolidado (moeda estrangeira, valor indisponível); {@code value} pode ser nulo quando o
   * ciphertext não pôde ser lido. {@code stale} indica observação antiga que não deve ser tratada
   * como atual.
   */
  record Position(
      UUID investmentId,
      String name,
      String code,
      String assetClass,
      String currency,
      BigDecimal value,
      boolean included,
      boolean stale,
      String exclusionReason) {}
}
