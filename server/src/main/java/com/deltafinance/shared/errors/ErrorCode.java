package com.deltafinance.shared.errors;

/** Códigos estáveis de erro expostos no campo {@code code} do ProblemDetail. */
public final class ErrorCode {

  public static final String VALIDATION_FAILED = "VALIDATION_FAILED";
  public static final String INVALID_REQUEST = "INVALID_REQUEST";
  public static final String UNAUTHENTICATED = "UNAUTHENTICATED";
  public static final String INVALID_CREDENTIALS = "INVALID_CREDENTIALS";
  public static final String ACCESS_DENIED = "ACCESS_DENIED";
  public static final String CSRF_INVALID = "CSRF_INVALID";
  public static final String RATE_LIMITED = "RATE_LIMITED";
  public static final String USERNAME_TAKEN = "USERNAME_TAKEN";
  public static final String NOT_FOUND = "NOT_FOUND";
  public static final String CONFLICT = "CONFLICT";
  public static final String INTERNAL_ERROR = "INTERNAL_ERROR";
  public static final String PROVIDER_UNAVAILABLE = "PROVIDER_UNAVAILABLE";
  public static final String PROVIDER_AUTH_FAILED = "PROVIDER_AUTH_FAILED";
  public static final String PROVIDER_RATE_LIMITED = "PROVIDER_RATE_LIMITED";
  public static final String INTEGRATION_REQUIRED = "INTEGRATION_REQUIRED";
  public static final String INTEGRATION_INCOMPLETE = "INTEGRATION_INCOMPLETE";
  public static final String ITEM_ALREADY_CONNECTED = "ITEM_ALREADY_CONNECTED";
  public static final String CONNECTION_LIMIT_REACHED = "CONNECTION_LIMIT_REACHED";
  public static final String CONNECTION_UNAVAILABLE = "CONNECTION_UNAVAILABLE";
  public static final String IDEMPOTENCY_KEY_REUSED = "IDEMPOTENCY_KEY_REUSED";
  public static final String IDEMPOTENCY_IN_PROGRESS = "IDEMPOTENCY_IN_PROGRESS";

  // Busca global (F04). Nenhuma mensagem pode ecoar termo, descrição ou valor.
  public static final String SEARCH_TERM_TOO_SHORT = "SEARCH_TERM_TOO_SHORT";
  public static final String SEARCH_TERM_TOO_LONG = "SEARCH_TERM_TOO_LONG";
  public static final String SEARCH_TOO_MANY_TERMS = "SEARCH_TOO_MANY_TERMS";
  public static final String SEARCH_TOO_BROAD = "SEARCH_TOO_BROAD";
  public static final String SEARCH_INVALID_FILTER = "SEARCH_INVALID_FILTER";
  public static final String SEARCH_RATE_LIMITED = "SEARCH_RATE_LIMITED";
  public static final String SEARCH_INDEX_UNAVAILABLE = "SEARCH_INDEX_UNAVAILABLE";
  public static final String SEARCH_TIMEOUT = "SEARCH_TIMEOUT";

  // Totais do filtro. A mensagem nunca informa valores nem quantidades.
  public static final String SUMMARY_TOO_LARGE = "SUMMARY_TOO_LARGE";

  // Tags (F16).
  public static final String TAG_NAME_CONFLICT = "TAG_NAME_CONFLICT";
  public static final String TAG_ARCHIVED = "TAG_ARCHIVED";

  // Categorização, regras e lotes (F04).
  public static final String BATCH_TOO_LARGE = "BATCH_TOO_LARGE";
  public static final String BATCH_EXPIRED = "BATCH_EXPIRED";
  public static final String BATCH_STALE = "BATCH_STALE";
  public static final String BATCH_ALREADY_APPLIED = "BATCH_ALREADY_APPLIED";
  public static final String BATCH_UNDO_EXPIRED = "BATCH_UNDO_EXPIRED";
  public static final String BATCH_UNDO_CONFLICT = "BATCH_UNDO_CONFLICT";
  public static final String CATEGORY_NATURE_CONFLICT = "CATEGORY_NATURE_CONFLICT";
  public static final String CATEGORY_INACTIVE = "CATEGORY_INACTIVE";
  public static final String RULE_NO_CONDITION = "RULE_NO_CONDITION";
  public static final String RULE_INVALID_MATCHER = "RULE_INVALID_MATCHER";
  public static final String RULE_CATEGORY_INACTIVE = "RULE_CATEGORY_INACTIVE";
  public static final String RULE_TOO_MANY = "RULE_TOO_MANY";
  public static final String RULE_ALREADY_APPLIED = "RULE_ALREADY_APPLIED";

  // Reconciliação (F04).
  public static final String MATCH_INCOMPATIBLE = "MATCH_INCOMPATIBLE";

  // Previsões (F07). Nenhuma mensagem identifica quem ocupa um recurso alheio.
  public static final String RECURRING_REVIEW_CHANGED = "RECURRING_REVIEW_CHANGED";
  public static final String RECURRING_VERSION_CONFLICT = "RECURRING_VERSION_CONFLICT";
  public static final String RECURRING_MATCH_CONFLICT = "RECURRING_MATCH_CONFLICT";
  public static final String RECURRING_RECEIPT_REVOKED = "RECURRING_RECEIPT_REVOKED";

  private ErrorCode() {}
}
