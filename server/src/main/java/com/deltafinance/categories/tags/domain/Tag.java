package com.deltafinance.categories.tags.domain;

import com.deltafinance.shared.persistence.BaseEntity;
import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.Table;
import java.time.Instant;
import java.util.Objects;
import java.util.UUID;

/** Rótulo privado do titular; nome cifrado e igualdade por HMAC escopado. */
@Entity
@Table(name = "tag")
public class Tag extends BaseEntity {

  @Column(name = "user_id", nullable = false)
  private UUID userId;

  @Column(name = "name_enc", nullable = false, columnDefinition = "bytea")
  private byte[] nameEnc;

  @Column(name = "name_hmac", nullable = false, columnDefinition = "bytea")
  private byte[] nameHmac;

  @Column(name = "color", nullable = false, length = 7)
  private String color;

  @Column(name = "archived_at")
  private Instant archivedAt;

  protected Tag() {
    // Hibernate
  }

  public Tag(
      UUID id, UUID userId, byte[] nameEnc, byte[] nameHmac, String color, Instant archivedAt) {
    super(id);
    this.userId = Objects.requireNonNull(userId, "userId");
    this.nameEnc = Objects.requireNonNull(nameEnc, "nameEnc");
    this.nameHmac = Objects.requireNonNull(nameHmac, "nameHmac");
    this.color = Objects.requireNonNull(color, "color");
    this.archivedAt = archivedAt;
  }

  public UUID getUserId() {
    return userId;
  }

  public byte[] getNameEnc() {
    return nameEnc;
  }

  public byte[] getNameHmac() {
    return nameHmac;
  }

  public String getColor() {
    return color;
  }

  public Instant getArchivedAt() {
    return archivedAt;
  }

  public boolean isArchived() {
    return archivedAt != null;
  }

  public void rename(byte[] nameEnc, byte[] nameHmac) {
    this.nameEnc = Objects.requireNonNull(nameEnc, "nameEnc");
    this.nameHmac = Objects.requireNonNull(nameHmac, "nameHmac");
  }

  public void changeColor(String color) {
    this.color = Objects.requireNonNull(color, "color");
  }

  /** Arquivar preserva a identidade e os vínculos; repetir o estado conserva a data. */
  public void archive(Instant at) {
    if (archivedAt == null) {
      archivedAt = Objects.requireNonNull(at, "at");
    }
  }

  public void activate() {
    archivedAt = null;
  }
}
