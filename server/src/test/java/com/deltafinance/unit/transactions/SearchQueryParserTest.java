package com.deltafinance.unit.transactions;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

import com.deltafinance.shared.errors.ApiException;
import com.deltafinance.shared.errors.ErrorCode;
import com.deltafinance.shared.errors.TooManyRequestsException;
import com.deltafinance.shared.time.Clock;
import com.deltafinance.transactions.application.SearchQueryParser;
import com.deltafinance.transactions.application.SearchRateLimiter;
import com.deltafinance.transactions.config.SearchProperties;
import java.time.Instant;
import java.time.ZoneId;
import java.util.UUID;
import org.junit.jupiter.api.Test;

class SearchQueryParserTest {

  private final SearchProperties properties = new SearchProperties();
  private final SearchQueryParser parser = new SearchQueryParser(properties);

  @Test
  void vazioPreservaListaAtual() {
    assertThat(parser.parse(null, null).active()).isFalse();
    assertThat(parser.parse("  ", null).active()).isFalse();
  }

  @Test
  void normalizaTermosEMantemPrefixDefault() {
    var parsed = parser.parse("  Alimentação   PADARIA ", null);
    assertThat(parsed.terms()).containsExactly("alimentacao", "padaria");
    assertThat(parsed.prefix()).isTrue();
    assertThat(parser.parse("mercado", false).prefix()).isFalse();
  }

  @Test
  void validaComprimentoPorTermoAntesDaQuantidadeETotal() {
    assertCode(() -> parser.parse("a".repeat(65), true), ErrorCode.SEARCH_TERM_TOO_LONG);
    assertCode(() -> parser.parse("a b", true), ErrorCode.SEARCH_TERM_TOO_SHORT);
    assertCode(() -> parser.parse("aa bb cc dd ee ff", true), ErrorCode.SEARCH_TOO_MANY_TERMS);
    assertCode(
        () -> parser.parse(" ".repeat(0) + "aa ".repeat(101).trim(), true),
        ErrorCode.SEARCH_TOO_MANY_TERMS);
  }

  @Test
  void descartaFragmentosDeUmCaractereGeradosPorPontuacao() {
    assertThat(parser.parse("d'Ávila", true).terms()).containsExactly("avila");
    assertThat(parser.parse("e-commerce", true).terms()).containsExactly("commerce");
    assertThatThrownBy(() -> parser.parse("a/b", true))
        .isInstanceOfSatisfying(
            ApiException.class,
            exception -> assertThat(exception.code()).isEqualTo(ErrorCode.SEARCH_TERM_TOO_SHORT));
  }

  @Test
  void rejeitaQueryAcimaDe200CaracteresQuandoOsTermosSaoValidos() {
    String q = String.join(" ", java.util.Collections.nCopies(5, "a".repeat(41)));
    assertThat(q.length()).isGreaterThan(200);
    assertCode(() -> parser.parse(q, true), ErrorCode.SEARCH_TOO_BROAD);
  }

  @Test
  void validaFiltrosEMoedaSemEcoarConteudo() {
    assertCode(
        () -> parser.validateFilters(true, UUID.randomUUID(), null),
        ErrorCode.SEARCH_INVALID_FILTER);
    assertCode(() -> parser.validateFilters(false, null, "REAL1"), ErrorCode.SEARCH_INVALID_FILTER);
    assertCode(() -> parser.validateFilters(false, null, "AAA"), ErrorCode.SEARCH_INVALID_FILTER);
    assertThat(parser.validateFilters(false, null, "brl")).isEqualTo("BRL");
    assertThat(parser.validateFilters(false, null, null)).isNull();
  }

  @Test
  void validaFaixaDeValorTambemNaBusca() {
    assertCode(
        () ->
            parser.validateAmountRange(
                new java.math.BigDecimal("60"), new java.math.BigDecimal("50")),
        ErrorCode.SEARCH_INVALID_FILTER);
    parser.validateAmountRange(new java.math.BigDecimal("50"), new java.math.BigDecimal("60"));
    parser.validateAmountRange(null, new java.math.BigDecimal("60"));
  }

  @Test
  void rateLimitUsaJanelaFixaEInformaRetryAfter() {
    MutableClock clock = new MutableClock(Instant.parse("2026-11-24T12:00:00Z"));
    SearchProperties rateProperties = new SearchProperties();
    rateProperties.setRateLimit(30);
    rateProperties.setRateWindow(java.time.Duration.ofMinutes(1));
    SearchRateLimiter limiter = new SearchRateLimiter(rateProperties, clock);
    UUID userId = UUID.randomUUID();
    for (int count = 0; count < 30; count++) {
      limiter.check(userId);
    }
    assertThatThrownBy(() -> limiter.check(userId))
        .isInstanceOfSatisfying(
            TooManyRequestsException.class,
            exception -> {
              assertThat(exception.code()).isEqualTo(ErrorCode.SEARCH_RATE_LIMITED);
              assertThat(exception.retryAfterSeconds()).isEqualTo(60);
            });
    clock.advance(java.time.Duration.ofSeconds(60));
    limiter.check(userId);
  }

  private static void assertCode(Runnable action, String expected) {
    assertThatThrownBy(action::run)
        .isInstanceOfSatisfying(
            ApiException.class, exception -> assertThat(exception.code()).isEqualTo(expected));
  }

  private static final class MutableClock implements Clock {
    private Instant now;

    private MutableClock(Instant now) {
      this.now = now;
    }

    private void advance(java.time.Duration duration) {
      now = now.plus(duration);
    }

    @Override
    public Instant now() {
      return now;
    }

    @Override
    public ZoneId zone() {
      return ZoneId.of("America/Sao_Paulo");
    }
  }
}
