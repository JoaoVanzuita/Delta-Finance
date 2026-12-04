package com.deltafinance.recurring.domain;

/** Distingue datas retiradas pela vigência das apenas fora da janela corrente. */
public enum Availability {
  ACTIVE,
  OFF_CADENCE,
  OUT_OF_HORIZON
}
