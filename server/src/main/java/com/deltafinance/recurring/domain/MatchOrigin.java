package com.deltafinance.recurring.domain;

/** Origem do vínculo. AUTO é de uso interno do servidor e nunca aceita como entrada pública. */
public enum MatchOrigin {
  SUGGESTED,
  MANUAL,
  AUTO
}
