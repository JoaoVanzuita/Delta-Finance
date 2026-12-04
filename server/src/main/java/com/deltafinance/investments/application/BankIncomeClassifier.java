package com.deltafinance.investments.application;

import java.text.Normalizer;
import java.util.List;
import java.util.Locale;
import java.util.Set;
import java.util.UUID;
import java.util.regex.Pattern;
import java.util.stream.Collectors;

/**
 * Lê ticker, tipo e posição de um crédito de rendimento a partir da descrição (FR-004 a FR-007).
 *
 * <p>Na dúvida não atribui: somar no resultado da posição errada é pior que ficar sem posição.
 */
public final class BankIncomeClassifier {

  private static final Pattern CODE =
      Pattern.compile("(?<![A-Z0-9])([A-Z]{4}\\d{1,2})F?(?![A-Z0-9])");
  private static final Pattern JCP =
      Pattern.compile("(?<![A-Z0-9])JCP(?![A-Z0-9])|JUROS\\s+SOBRE\\s+CAPITAL");
  private static final Pattern MARKS = Pattern.compile("\\p{M}");

  private BankIncomeClassifier() {}

  /** Posição do titular, com o código usado para casar o ticker. */
  public record Position(UUID id, UUID connectionId, boolean active, String code) {}

  /** O único código distinto da descrição; nulo com nenhum ou com mais de um. */
  public static String code(String description) {
    Set<String> codes =
        CODE.matcher(normalize(description))
            .results()
            .map(match -> match.group(1))
            .collect(Collectors.toSet());
    return codes.size() == 1 ? codes.iterator().next() : null;
  }

  public static boolean mentionsJcp(String description) {
    return JCP.matcher(normalize(description)).find();
  }

  public static String incomeType(String description, String code) {
    if (mentionsJcp(description)) {
      return "JCP";
    }
    if (code == null) {
      return "OTHER";
    }
    if (code.endsWith("11")) {
      return "RENT";
    }
    return "3456".indexOf(code.charAt(code.length() - 1)) >= 0 ? "DIVIDEND" : "OTHER";
  }

  /** Posição na conexão da conta; sem nenhuma ali, a única das demais conexões. */
  public static Position choose(String code, UUID connectionId, List<Position> positions) {
    if (code == null) {
      return null;
    }
    List<Position> matches =
        positions.stream().filter(position -> code.equals(normalize(position.code()))).toList();
    List<Position> sameConnection =
        matches.stream()
            .filter(
                position -> connectionId != null && connectionId.equals(position.connectionId()))
            .toList();
    return single(sameConnection.isEmpty() ? matches : sameConnection);
  }

  /** Com mais de uma candidata, as ativas prevalecem sobre as encerradas. */
  private static Position single(List<Position> candidates) {
    if (candidates.size() > 1) {
      candidates = candidates.stream().filter(Position::active).toList();
    }
    return candidates.size() == 1 ? candidates.get(0) : null;
  }

  private static String normalize(String value) {
    if (value == null) {
      return "";
    }
    return MARKS
        .matcher(Normalizer.normalize(value, Normalizer.Form.NFD))
        .replaceAll("")
        .toUpperCase(Locale.ROOT)
        .strip();
  }
}
