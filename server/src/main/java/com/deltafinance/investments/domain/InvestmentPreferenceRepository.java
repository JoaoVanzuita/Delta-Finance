package com.deltafinance.investments.domain;

import java.util.Optional;
import java.util.UUID;
import org.springframework.data.jpa.repository.JpaRepository;

public interface InvestmentPreferenceRepository extends JpaRepository<InvestmentPreference, UUID> {

  Optional<InvestmentPreference> findByUserId(UUID userId);
}
