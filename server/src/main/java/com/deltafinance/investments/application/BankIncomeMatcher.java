package com.deltafinance.investments.application;

import java.math.BigDecimal;
import java.math.RoundingMode;
import java.time.LocalDate;
import java.time.temporal.ChronoUnit;
import java.util.ArrayList;
import java.util.Comparator;
import java.util.HashMap;
import java.util.HashSet;
import java.util.List;
import java.util.Map;
import java.util.Objects;
import java.util.Set;
import java.util.UUID;
import java.util.stream.Stream;

/**
 * Pareamento um para um entre proventos informados (instituição ou manual) e créditos da conta.
 *
 * <p>Os informados prevalecem: o crédito pareado sai do livro. A escolha é gulosa e determinística,
 * por distância de datas, data do crédito e identificadores.
 */
public final class BankIncomeMatcher {

  private static final int WINDOW_DAYS = 5;
  private static final BigDecimal TOLERANCE = new BigDecimal("0.01");
  private static final BigDecimal NET_OF_WITHHOLDING = new BigDecimal("0.85");

  private BankIncomeMatcher() {}

  /** Provento informado pela instituição ou pelo titular. */
  public record Reference(
      String key,
      UUID investmentId,
      LocalDate date,
      BigDecimal gross,
      BigDecimal net,
      boolean jcp,
      boolean manual,
      String currency) {}

  /** Crédito da conta já atribuído (ou não) a uma posição. */
  public record Candidate(
      UUID transactionId,
      UUID investmentId,
      LocalDate date,
      BigDecimal amount,
      boolean jcp,
      String currency) {}

  /** Créditos suprimidos e, por manual sem par, o crédito exibido que pode ser o mesmo. */
  public record Result(Set<UUID> suppressed, Map<String, Candidate> possibleDuplicates) {}

  public static Result match(List<Reference> references, List<Candidate> candidates) {
    Map<UUID, List<Candidate>> byInvestment = new HashMap<>();
    for (Candidate candidate : candidates) {
      if (candidate.investmentId() != null) {
        byInvestment
            .computeIfAbsent(candidate.investmentId(), ignored -> new ArrayList<>())
            .add(candidate);
      }
    }

    List<Pair> pairs = new ArrayList<>();
    for (Reference reference : references) {
      for (Candidate candidate : nearby(reference, byInvestment)) {
        if (sameCurrency(reference, candidate) && sameValue(reference, candidate)) {
          pairs.add(new Pair(reference, candidate));
        }
      }
    }
    pairs.sort(
        Comparator.comparingLong((Pair pair) -> distance(pair.reference(), pair.candidate()))
            .thenComparing(pair -> pair.candidate().date())
            .thenComparing(pair -> pair.candidate().transactionId())
            .thenComparing(pair -> pair.reference().key()));

    Set<UUID> suppressed = new HashSet<>();
    Set<String> paired = new HashSet<>();
    for (Pair pair : pairs) {
      if (!paired.contains(pair.reference().key())
          && !suppressed.contains(pair.candidate().transactionId())) {
        paired.add(pair.reference().key());
        suppressed.add(pair.candidate().transactionId());
      }
    }

    Map<String, Candidate> possibleDuplicates = new HashMap<>();
    for (Reference reference : references) {
      if (!reference.manual() || paired.contains(reference.key())) {
        continue;
      }
      nearby(reference, byInvestment).stream()
          .filter(candidate -> sameCurrency(reference, candidate))
          .filter(candidate -> !suppressed.contains(candidate.transactionId()))
          .min(
              Comparator.comparingLong((Candidate candidate) -> distance(reference, candidate))
                  .thenComparing(Candidate::date)
                  .thenComparing(Candidate::transactionId))
          .ifPresent(candidate -> possibleDuplicates.put(reference.key(), candidate));
    }
    return new Result(suppressed, possibleDuplicates);
  }

  /** Créditos da mesma posição dentro da janela de datas. */
  private static List<Candidate> nearby(
      Reference reference, Map<UUID, List<Candidate>> byInvestment) {
    if (reference.investmentId() == null || reference.date() == null) {
      return List.of();
    }
    return byInvestment.getOrDefault(reference.investmentId(), List.of()).stream()
        .filter(candidate -> distance(reference, candidate) <= WINDOW_DAYS)
        .toList();
  }

  /** O mesmo valor em moedas diferentes não é o mesmo pagamento. */
  private static boolean sameCurrency(Reference reference, Candidate candidate) {
    String left = reference.currency() == null ? "BRL" : reference.currency();
    String right = candidate.currency() == null ? "BRL" : candidate.currency();
    return left.equalsIgnoreCase(right);
  }

  private static boolean sameValue(Reference reference, Candidate candidate) {
    BigDecimal withheld =
        reference.jcp() || candidate.jcp()
            ? reference.gross().multiply(NET_OF_WITHHOLDING).setScale(2, RoundingMode.HALF_EVEN)
            : null;
    return Stream.of(reference.net(), reference.gross(), withheld)
        .filter(Objects::nonNull)
        .anyMatch(value -> candidate.amount().subtract(value).abs().compareTo(TOLERANCE) <= 0);
  }

  private static long distance(Reference reference, Candidate candidate) {
    return Math.abs(ChronoUnit.DAYS.between(reference.date(), candidate.date()));
  }

  private record Pair(Reference reference, Candidate candidate) {}
}
