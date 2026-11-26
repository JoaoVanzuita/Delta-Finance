package com.deltafinance.transactions.application;

import java.text.Normalizer;
import java.util.ArrayList;
import java.util.List;
import java.util.Locale;
import java.util.Set;

/**
 * Normalização única para indexação e consulta de busca.
 *
 * <p>Não persiste texto: o resultado alimenta o HMAC em {@code IndexHmacService}. A mesma
 * normalização vale para descrição efetiva, descrição original, merchant derivado e termo digitado.
 *
 * <ul>
 *   <li>NFKC, {@link Locale#ROOT}, minúsculas, remoção de diacríticos;
 *   <li>pontuação, hífen, apóstrofo e barra viram espaço;
 *   <li>tokens alfanuméricos de 2 a 64 caracteres;
 *   <li>prefixos de 3 até 20 caracteres, sem repetir o token completo.
 * </ul>
 */
public final class SearchTextNormalizer {

  public static final int MIN_TOKEN_LENGTH = 2;
  public static final int MAX_TOKEN_LENGTH = 64;
  public static final int MIN_PREFIX_LENGTH = 3;
  public static final int MAX_PREFIX_LENGTH = 20;

  private static final Set<String> GENERIC_PREFIXES =
      Set.of(
          "pix",
          "ted",
          "doc",
          "compra",
          "comprao",
          "pagamento",
          "enviado",
          "enviada",
          "recebido",
          "recebida",
          "debito",
          "credito",
          "cartao",
          "fatura",
          "transferencia");

  private SearchTextNormalizer() {}

  /** Normaliza o texto completo; nunca retorna {@code null}. */
  public static String normalize(String raw) {
    if (raw == null || raw.isBlank()) {
      return "";
    }
    String decomposed =
        Normalizer.normalize(
            Normalizer.normalize(raw, Normalizer.Form.NFKC).toLowerCase(Locale.ROOT),
            Normalizer.Form.NFD);
    String withoutMarks = decomposed.replaceAll("\\p{M}+", "");
    return withoutMarks.replaceAll("[^\\p{L}\\p{N}]+", " ").strip().replaceAll("\\s+", " ");
  }

  /** Tokens alfanuméricos normalizados de 2 a 64 caracteres, na ordem do texto. */
  public static List<String> tokens(String raw) {
    return tokens(raw, MIN_TOKEN_LENGTH, MAX_TOKEN_LENGTH);
  }

  /** Tokens normalizados com limites configuráveis. */
  public static List<String> tokens(String raw, int minLength, int maxLength) {
    String normalized = normalize(raw);
    if (normalized.isEmpty()) {
      return List.of();
    }
    List<String> tokens = new ArrayList<>();
    for (String part : normalized.split(" ")) {
      if (part.length() < Math.max(1, minLength)) {
        continue;
      }
      int limit = Math.max(1, maxLength);
      tokens.add(part.length() > limit ? part.substring(0, limit) : part);
    }
    return List.copyOf(tokens);
  }

  /**
   * Prefixos de um token completo.
   *
   * <p>Gera de 3 até {@code min(20, len)} caracteres, excluindo o próprio token (que já é um {@code
   * EXACT}). Um token de 2 caracteres não gera prefixos.
   */
  public static List<String> prefixes(String token) {
    return prefixes(token, MAX_PREFIX_LENGTH);
  }

  /** Prefixos com limite configurável, mantendo o mínimo de 3 e excluindo o token completo. */
  public static List<String> prefixes(String token, int maxPrefixLength) {
    if (token == null || token.length() < MIN_PREFIX_LENGTH) {
      return List.of();
    }
    int limit = Math.min(Math.max(MIN_PREFIX_LENGTH, maxPrefixLength), token.length() - 1);
    List<String> prefixes = new ArrayList<>(Math.max(0, limit - MIN_PREFIX_LENGTH + 1));
    for (int length = MIN_PREFIX_LENGTH; length <= limit; length++) {
      prefixes.add(token.substring(0, length));
    }
    return List.copyOf(prefixes);
  }

  /**
   * Frase de merchant derivada da descrição normalizada, removendo prefixos genéricos.
   *
   * <p>Usada apenas por regras ({@code MERCHANT} e {@code SIMILAR}); não existe coluna de merchant
   * em texto puro. Quando a remoção esvazia a frase, retorna a descrição normalizada inteira.
   */
  public static String merchant(String normalizedDescription) {
    if (normalizedDescription == null || normalizedDescription.isBlank()) {
      return "";
    }
    List<String> parts = new ArrayList<>(List.of(normalizedDescription.strip().split(" ")));
    while (!parts.isEmpty() && GENERIC_PREFIXES.contains(parts.getFirst())) {
      parts.removeFirst();
    }
    return parts.isEmpty() ? normalizedDescription.strip() : String.join(" ", parts);
  }

  public static String merchantFromRaw(String rawDescription) {
    return merchant(normalize(rawDescription));
  }
}
