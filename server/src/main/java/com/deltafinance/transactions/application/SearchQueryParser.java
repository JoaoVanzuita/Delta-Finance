package com.deltafinance.transactions.application;

import com.deltafinance.shared.errors.ApiException;
import com.deltafinance.shared.errors.ErrorCode;
import com.deltafinance.transactions.config.SearchProperties;
import java.math.BigDecimal;
import java.util.ArrayList;
import java.util.Currency;
import java.util.List;
import java.util.Locale;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Component;

/**
 * Valida termos e filtros da busca global.
 *
 * <p>A ordem de validação é: comprimento por termo, quantidade de termos e total de {@code q}.
 * Nenhuma mensagem ecoa o termo, a descrição ou o valor.
 */
@Component
public class SearchQueryParser {

  private final SearchProperties properties;

  public SearchQueryParser(SearchProperties properties) {
    this.properties = properties;
  }

  public boolean isQueryEnabled() {
    return properties.isQueryEnabled();
  }

  public record ParsedQuery(List<String> terms, boolean prefix) {
    public ParsedQuery {
      terms = List.copyOf(terms);
    }

    public boolean active() {
      return !terms.isEmpty();
    }
  }

  /** Valida {@code q}; vazio/ausente preserva a lista atual. */
  public ParsedQuery parse(String q, Boolean prefix) {
    if (q == null || q.isBlank()) {
      return new ParsedQuery(List.of(), true);
    }
    String normalized = SearchTextNormalizer.normalize(q);
    List<String> rawTerms = new ArrayList<>();
    for (String part : normalized.split(" ")) {
      if (!part.isEmpty()) {
        rawTerms.add(part);
      }
    }
    if (rawTerms.isEmpty()) {
      throw searchError(
          ErrorCode.SEARCH_TERM_TOO_SHORT, "Informe um termo com pelo menos 2 caracteres.");
    }
    for (String term : rawTerms) {
      if (term.length() > properties.getMaxTermLength()) {
        throw searchError(
            ErrorCode.SEARCH_TERM_TOO_LONG,
            "Cada termo deve ter no máximo " + properties.getMaxTermLength() + " caracteres.");
      }
    }
    // Pontuação como apóstrofo/hífen/barra pode produzir fragmentos de 1 caractere
    // ("d'Ávila" -> "d avila"). Eles são descartados; só há erro se nenhum termo útil restar.
    List<String> terms =
        rawTerms.stream().filter(term -> term.length() >= properties.getMinTermLength()).toList();
    if (terms.isEmpty()) {
      throw searchError(
          ErrorCode.SEARCH_TERM_TOO_SHORT,
          "Informe um termo com pelo menos " + properties.getMinTermLength() + " caracteres.");
    }
    if (terms.size() > properties.getMaxTerms()) {
      throw searchError(
          ErrorCode.SEARCH_TOO_MANY_TERMS,
          "Use no máximo " + properties.getMaxTerms() + " termos.");
    }
    if (q.strip().length() > 200) {
      throw searchError(ErrorCode.SEARCH_TOO_BROAD, "A busca deve ter no máximo 200 caracteres.");
    }
    return new ParsedQuery(terms, prefix == null || prefix);
  }

  /** Valida a combinação de filtros e normaliza a moeda ISO-4217. */
  public String validateFilters(boolean uncategorized, java.util.UUID categoryId, String currency) {
    if (uncategorized && categoryId != null) {
      throw searchError(
          ErrorCode.SEARCH_INVALID_FILTER,
          "Use 'sem categoria' ou uma categoria específica, não ambos.");
    }
    if (currency == null || currency.isBlank()) {
      return null;
    }
    String normalized = currency.strip().toUpperCase(Locale.ROOT);
    try {
      Currency.getInstance(normalized);
    } catch (IllegalArgumentException exception) {
      throw searchError(ErrorCode.SEARCH_INVALID_FILTER, "Moeda ISO-4217 inválida.");
    }
    return normalized;
  }

  /** Valida a faixa de valor também no caminho de busca textual. */
  public void validateAmountRange(BigDecimal minAmount, BigDecimal maxAmount) {
    if (minAmount != null && maxAmount != null && minAmount.compareTo(maxAmount) > 0) {
      throw searchError(
          ErrorCode.SEARCH_INVALID_FILTER, "O valor mínimo não pode ser maior que o valor máximo.");
    }
  }

  private static ApiException searchError(String code, String message) {
    return new ApiException(HttpStatus.UNPROCESSABLE_ENTITY, code, message);
  }
}
