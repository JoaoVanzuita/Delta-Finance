package com.deltafinance.support;

import com.deltafinance.shared.time.Clock;
import java.time.Instant;
import java.time.LocalDate;
import java.time.ZoneId;

/** Relógio de São Paulo ajustável por cenário. */
public final class MutableTestClock implements Clock {

  private static final ZoneId ZONE = ZoneId.of("America/Sao_Paulo");

  private volatile Instant now = Instant.parse("2027-05-04T15:00:00Z");

  @Override
  public Instant now() {
    return now;
  }

  @Override
  public ZoneId zone() {
    return ZONE;
  }

  public void setDay(String day) {
    now = LocalDate.parse(day).atTime(12, 0).atZone(ZONE).toInstant();
  }

  public void advance(java.time.Duration duration) {
    now = now.plus(duration);
  }
}
