package com.deltafinance.transactions.config;

import org.springframework.boot.context.properties.EnableConfigurationProperties;
import org.springframework.context.annotation.Configuration;

/** Habilita as propriedades de categorização (regras, lotes, preview e undo). */
@Configuration
@EnableConfigurationProperties(CategorizationProperties.class)
public class CategorizationConfig {}
