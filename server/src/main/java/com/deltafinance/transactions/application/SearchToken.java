package com.deltafinance.transactions.application;

/** Um token HMAC pronto para persistir; nunca carrega o texto que o originou. */
public record SearchToken(
    SearchFieldSource fieldSource, SearchTokenKind tokenKind, byte[] tokenHmac) {

  public SearchToken {
    if (fieldSource == null || tokenKind == null) {
      throw new IllegalArgumentException("token de busca exige campo e tipo");
    }
    if (tokenHmac == null || tokenHmac.length != 32) {
      throw new IllegalArgumentException("token HMAC deve ter 32 bytes");
    }
  }
}
