package com.deltafinance.security;

import com.deltafinance.shared.audit.AuditEventType;
import com.deltafinance.shared.audit.AuditService;
import com.deltafinance.shared.errors.NotFoundException;
import java.util.Map;
import java.util.Objects;
import java.util.Optional;
import java.util.UUID;
import java.util.function.Supplier;
import org.springframework.stereotype.Component;

/**
 * Guarda de titularidade para leituras diretas por ID.
 *
 * <p>Quando a consulta escopada pelo titular não encontra o recurso, a resposta é o mesmo 404 de um
 * ID inexistente. O evento de auditoria registra apenas tipo, ID e resultado, sem revelar se o
 * recurso existe para outro titular.
 */
@Component
public class OwnershipGuard {

  private final AuditService auditService;

  public OwnershipGuard(AuditService auditService) {
    this.auditService = auditService;
  }

  public <T> T require(
      UUID userId, String resourceType, UUID resourceId, Supplier<Optional<T>> scopedLookup) {
    Objects.requireNonNull(userId, "userId");
    Objects.requireNonNull(resourceType, "resourceType");
    Objects.requireNonNull(resourceId, "resourceId");
    Objects.requireNonNull(scopedLookup, "scopedLookup");
    Optional<T> found = scopedLookup.get();
    if (found.isEmpty()) {
      auditService.record(
          userId,
          AuditEventType.AUTHORIZATION_DENIED,
          resourceType,
          resourceId,
          Map.of("result", "NOT_FOUND"));
      throw new NotFoundException();
    }
    return found.get();
  }
}
