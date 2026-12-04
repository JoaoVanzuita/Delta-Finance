package com.deltafinance.recurring.application;

import com.deltafinance.shared.errors.ConflictException;
import com.deltafinance.shared.errors.ErrorCode;

/** Conflitos estáveis; as mensagens nunca informam quem ocupa um recurso. */
final class RecurringErrors {

  private RecurringErrors() {}

  static ConflictException versionConflict() {
    return new ConflictException(
        ErrorCode.RECURRING_VERSION_CONFLICT,
        "Os dados mudaram. Confira a versão atual antes de continuar.");
  }

  static ConflictException reviewChanged() {
    return new ConflictException(
        ErrorCode.RECURRING_REVIEW_CHANGED,
        "Os valores da revisão mudaram. Confira a nova prévia.");
  }

  static ConflictException matchConflict() {
    return new ConflictException(
        ErrorCode.RECURRING_MATCH_CONFLICT,
        "Este lançamento já está associado. Escolha outro no extrato.");
  }
}
