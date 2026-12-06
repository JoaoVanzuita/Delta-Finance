package com.deltafinance.shared.errors;

import java.util.Map;
import org.springframework.http.HttpStatus;

/** Exceção de aplicação que carrega status HTTP, código estável e extensões tipadas. */
public class ApiException extends RuntimeException {

  private final HttpStatus status;
  private final String code;

  public ApiException(HttpStatus status, String code, String message) {
    super(message);
    this.status = status;
    this.code = code;
  }

  public ApiException(HttpStatus status, String code, String message, Throwable cause) {
    super(message, cause);
    this.status = status;
    this.code = code;
  }

  public HttpStatus status() {
    return status;
  }

  public String code() {
    return code;
  }

  /** Extensões adicionais do ProblemDetail; vazio por padrão. */
  public Map<String, Object> properties() {
    return Map.of();
  }
}
