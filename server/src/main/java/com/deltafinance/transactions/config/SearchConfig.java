package com.deltafinance.transactions.config;

import org.springframework.boot.context.properties.EnableConfigurationProperties;
import org.springframework.context.annotation.Configuration;

/** Habilita as propriedades da busca global. */
@Configuration
@EnableConfigurationProperties(SearchProperties.class)
public class SearchConfig {}
