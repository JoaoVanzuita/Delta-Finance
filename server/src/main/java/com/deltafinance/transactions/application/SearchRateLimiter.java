package com.deltafinance.transactions.application;

import com.deltafinance.shared.errors.ErrorCode;
import com.deltafinance.shared.errors.TooManyRequestsException;
import com.deltafinance.shared.time.Clock;
import com.deltafinance.transactions.config.SearchProperties;
import java.time.Duration;
import java.util.UUID;
import java.util.concurrent.ConcurrentHashMap;
import java.util.concurrent.atomic.AtomicLong;
import org.springframework.stereotype.Component;

/**
 * Rate limit em memória por instância para consultas de busca.
 *
 * <p>Janela fixa por usuário (default 60 s / 30 consultas). A instalação self-hosted é
 * single-instance; reiniciar zera a janela. O retorno 429 inclui {@code Retry-After}.
 */
@Component
public class SearchRateLimiter {

  private static final class Window {
    private final long startsAtEpochSecond;
    private final AtomicLong count = new AtomicLong();

    private Window(long startsAtEpochSecond) {
      this.startsAtEpochSecond = startsAtEpochSecond;
    }
  }

  private final SearchProperties properties;
  private final Clock clock;
  private final ConcurrentHashMap<UUID, Window> windows = new ConcurrentHashMap<>();

  public SearchRateLimiter(SearchProperties properties, Clock clock) {
    this.properties = properties;
    this.clock = clock;
  }

  /** Consome uma consulta ou lança 429 com o código estável da busca. */
  public void check(UUID userId) {
    long now = clock.now().getEpochSecond();
    long windowSeconds = Math.max(1, properties.getRateWindow().toSeconds());
    long windowStart = now / windowSeconds * windowSeconds;
    Window window =
        windows.compute(
            userId,
            (key, current) ->
                current == null || current.startsAtEpochSecond != windowStart
                    ? new Window(windowStart)
                    : current);
    long used = window.count.incrementAndGet();
    if (used > properties.getRateLimit()) {
      long retryAfter = windowStart + windowSeconds - now;
      throw new TooManyRequestsException(
          ErrorCode.SEARCH_RATE_LIMITED,
          "Limite de consultas de busca excedido. Tente novamente em instantes.",
          Math.max(1, retryAfter));
    }
  }

  /** Janela efetiva, usada apenas em testes. */
  Duration window() {
    return properties.getRateWindow();
  }
}
