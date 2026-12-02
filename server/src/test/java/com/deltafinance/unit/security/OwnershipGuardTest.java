package com.deltafinance.unit.security;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.verify;

import com.deltafinance.security.OwnershipGuard;
import com.deltafinance.shared.audit.AuditEventType;
import com.deltafinance.shared.audit.AuditService;
import com.deltafinance.shared.errors.NotFoundException;
import java.util.Optional;
import java.util.UUID;
import org.junit.jupiter.api.Test;

class OwnershipGuardTest {

  @Test
  void recursoAusenteRetorna404EAuditaSemRevelarTitular() {
    AuditService audit = mock(AuditService.class);
    OwnershipGuard guard = new OwnershipGuard(audit);
    UUID userId = UUID.randomUUID();
    UUID resourceId = UUID.randomUUID();

    assertThatThrownBy(() -> guard.require(userId, "category", resourceId, Optional::empty))
        .isInstanceOf(NotFoundException.class);

    verify(audit)
        .record(
            userId,
            AuditEventType.AUTHORIZATION_DENIED,
            "category",
            resourceId,
            java.util.Map.of("result", "NOT_FOUND"));
  }

  @Test
  void recursoDoTitularEhDevolvidoSemAuditoria() {
    AuditService audit = mock(AuditService.class);
    OwnershipGuard guard = new OwnershipGuard(audit);
    UUID userId = UUID.randomUUID();
    UUID resourceId = UUID.randomUUID();
    String resource = "próprio";

    String result = guard.require(userId, "category", resourceId, () -> Optional.of(resource));

    assertThat(result).isEqualTo(resource);
    verify(audit, org.mockito.Mockito.never())
        .record(
            org.mockito.ArgumentMatchers.any(),
            org.mockito.ArgumentMatchers.any(),
            org.mockito.ArgumentMatchers.any(),
            org.mockito.ArgumentMatchers.any(),
            org.mockito.ArgumentMatchers.any());
  }
}
