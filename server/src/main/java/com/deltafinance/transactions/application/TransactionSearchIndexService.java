package com.deltafinance.transactions.application;

import com.deltafinance.shared.crypto.CryptoException;
import com.deltafinance.shared.crypto.EncryptedValueReader;
import com.deltafinance.shared.crypto.IndexHmacService;
import com.deltafinance.transactions.config.SearchProperties;
import com.deltafinance.transactions.domain.Transaction;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.UUID;
import org.springframework.stereotype.Service;

/**
 * Mantém a projeção de tokens de uma transação.
 *
 * <p>Indexa a descrição efetiva sempre e a descrição original apenas quando diferente e não vazia.
 * Gera {@code EXACT} e {@code PREFIX} para a versão ativa da chave. É idempotente: reindexar a
 * mesma transação substitui os tokens da versão alvo, sem duplicar. Falha de leitura não apaga
 * tokens existentes.
 */
@Service
public class TransactionSearchIndexService {

  private static final String TABLE = "transaction";

  /** Token interno para transações com descrição válida sem tokens pesquisáveis. */
  private static final String EMPTY_DESCRIPTION_MARKER = "\u0000empty-description";

  private final TransactionSearchTokenStore tokenStore;
  private final IndexHmacService hmacService;
  private final EncryptedValueReader encryptedValueReader;
  private final SearchIndexStateService stateService;
  private final SearchProperties properties;

  public TransactionSearchIndexService(
      TransactionSearchTokenStore tokenStore,
      IndexHmacService hmacService,
      EncryptedValueReader encryptedValueReader,
      SearchIndexStateService stateService,
      SearchProperties properties) {
    this.tokenStore = tokenStore;
    this.hmacService = hmacService;
    this.encryptedValueReader = encryptedValueReader;
    this.stateService = stateService;
    this.properties = properties;
  }

  public void reindex(Transaction transaction) {
    UUID userId = transaction.getUserId();
    UUID transactionId = transaction.getId();
    int keyVersion = hmacService.activeKeyVersion();

    Optional<String> effective;
    try {
      effective =
          Optional.ofNullable(
              encryptedValueReader.read(
                  userId,
                  TABLE,
                  "description_effective",
                  transactionId,
                  transaction.getDescriptionEffectiveEnc()));
    } catch (CryptoException unreadable) {
      if (tokenStore.countByTransaction(userId, transactionId) > 0) {
        // Ciphertext ilegível/truncado: preserva os tokens atuais em vez de apagar a busca.
        stateService.recordFailure(userId, "DESCRIPTION_UNREADABLE");
        return;
      }
      // Sem tokens e sem descrição legível não há como indexar. Reporta a falha em vez de deixar
      // o backfill resetar o checkpoint para sempre e prometer cobertura enganosa.
      stateService.recordFailure(userId, "DESCRIPTION_UNREADABLE");
      throw new com.deltafinance.shared.errors.ApiException(
          org.springframework.http.HttpStatus.SERVICE_UNAVAILABLE,
          com.deltafinance.shared.errors.ErrorCode.SEARCH_INDEX_UNAVAILABLE,
          "Não foi possível indexar a transação. Tente novamente mais tarde.");
    }
    if (effective.isEmpty()) {
      if (tokenStore.countByTransaction(userId, transactionId) > 0) {
        stateService.recordFailure(userId, "DESCRIPTION_UNREADABLE");
        return;
      }
      stateService.recordFailure(userId, "DESCRIPTION_UNREADABLE");
      throw new com.deltafinance.shared.errors.ApiException(
          org.springframework.http.HttpStatus.SERVICE_UNAVAILABLE,
          com.deltafinance.shared.errors.ErrorCode.SEARCH_INDEX_UNAVAILABLE,
          "Não foi possível indexar a transação. Tente novamente mais tarde.");
    }

    Map<String, SearchToken> tokens = new LinkedHashMap<>();
    addTokens(tokens, userId, keyVersion, SearchFieldSource.EFFECTIVE, effective.get());

    Optional<String> source;
    try {
      source =
          Optional.ofNullable(
              encryptedValueReader.read(
                  userId,
                  TABLE,
                  "description_source",
                  transactionId,
                  transaction.getDescriptionSourceEnc()));
    } catch (CryptoException unreadable) {
      // A descrição original ilegível não pode apagar os tokens já existentes. Preserva o
      // conjunto atual e sinaliza degradação para o backfill revisar.
      stateService.recordFailure(userId, "SOURCE_DESCRIPTION_UNREADABLE");
      return;
    }
    if (source.isPresent() && !source.get().isBlank() && !source.get().equals(effective.get())) {
      addTokens(tokens, userId, keyVersion, SearchFieldSource.SOURCE, source.get());
    }
    if (tokens.isEmpty()) {
      addEmptyDescriptionMarker(tokens, userId, keyVersion);
    }

    try {
      tokenStore.replaceForTransaction(userId, transactionId, keyVersion, tokens.values());
    } catch (RuntimeException failure) {
      // A mutação financeira deve falhar de forma estável; o estado fica DEGRADED para a busca
      // não retornar vazio enganoso. O registro é feito em transação separada para sobreviver ao
      // rollback da mutação.
      org.slf4j.LoggerFactory.getLogger(TransactionSearchIndexService.class)
          .error(
              "Falha ao atualizar o índice de busca para a transação {}", transactionId, failure);
      stateService.recordFailure(userId, "SEARCH_INDEX_FAILED");
      throw new com.deltafinance.shared.errors.ApiException(
          org.springframework.http.HttpStatus.SERVICE_UNAVAILABLE,
          com.deltafinance.shared.errors.ErrorCode.SEARCH_INDEX_UNAVAILABLE,
          "Não foi possível atualizar o índice de busca. Tente novamente.",
          failure);
    }
  }

  public void deleteByTransaction(UUID userId, UUID transactionId) {
    try {
      tokenStore.deleteByTransaction(userId, transactionId);
    } catch (RuntimeException failure) {
      stateService.recordFailure(userId, "SEARCH_INDEX_FAILED");
      throw new com.deltafinance.shared.errors.ApiException(
          org.springframework.http.HttpStatus.SERVICE_UNAVAILABLE,
          com.deltafinance.shared.errors.ErrorCode.SEARCH_INDEX_UNAVAILABLE,
          "Não foi possível atualizar o índice de busca. Tente novamente.",
          failure);
    }
  }

  private void addTokens(
      Map<String, SearchToken> tokens,
      UUID userId,
      int keyVersion,
      SearchFieldSource fieldSource,
      String description) {
    for (String token :
        SearchTextNormalizer.tokens(
            description, properties.getMinTermLength(), properties.getMaxTermLength())) {
      add(tokens, userId, keyVersion, fieldSource, token, SearchTokenKind.EXACT);
      if (token.length() >= SearchTextNormalizer.MIN_PREFIX_LENGTH) {
        for (String prefix :
            SearchTextNormalizer.prefixes(token, properties.getMaxPrefixLength())) {
          add(tokens, userId, keyVersion, fieldSource, prefix, SearchTokenKind.PREFIX);
        }
      }
    }
  }

  private void add(
      Map<String, SearchToken> tokens,
      UUID userId,
      int keyVersion,
      SearchFieldSource fieldSource,
      String normalizedToken,
      SearchTokenKind kind) {
    byte[] hmac = hmacService.searchToken(userId, keyVersion, normalizedToken);
    String key =
        fieldSource.name() + '|' + kind.name() + '|' + java.util.HexFormat.of().formatHex(hmac);
    tokens.putIfAbsent(key, new SearchToken(fieldSource, kind, hmac));
  }

  /**
   * Marca uma transação com descrição válida mas sem tokens pesquisáveis (vazia, pontuação ou
   * apenas caracteres curtos). O marcador é um HMAC opaco que nunca coincide com um termo
   * normalizado; ele permite que a cobertura conte a transação como indexada sem criar texto.
   */
  private void addEmptyDescriptionMarker(
      Map<String, SearchToken> tokens, UUID userId, int keyVersion) {
    add(
        tokens,
        userId,
        keyVersion,
        SearchFieldSource.EFFECTIVE,
        EMPTY_DESCRIPTION_MARKER,
        SearchTokenKind.EXACT);
  }

  /** Tokens que seriam gerados para uma descrição; exposto apenas para testes/inspeção. */
  List<SearchToken> tokensFor(UUID userId, int keyVersion, SearchFieldSource field, String text) {
    Map<String, SearchToken> tokens = new LinkedHashMap<>();
    addTokens(tokens, userId, keyVersion, field, text);
    return List.copyOf(tokens.values());
  }
}
