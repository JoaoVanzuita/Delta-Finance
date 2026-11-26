package com.deltafinance.unit.transactions;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.anyInt;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

import com.deltafinance.shared.crypto.EncryptedValueReader;
import com.deltafinance.shared.crypto.IndexHmacService;
import com.deltafinance.shared.crypto.KeyRing;
import com.deltafinance.transactions.application.SearchIndexStateService;
import com.deltafinance.transactions.application.SearchToken;
import com.deltafinance.transactions.application.SearchTokenKind;
import com.deltafinance.transactions.application.TransactionSearchIndexService;
import com.deltafinance.transactions.application.TransactionSearchTokenStore;
import com.deltafinance.transactions.domain.Transaction;
import com.deltafinance.transactions.domain.TransactionSource;
import com.deltafinance.transactions.domain.TransactionStatus;
import com.deltafinance.transactions.domain.TransactionType;
import java.time.LocalDate;
import java.util.Arrays;
import java.util.Collection;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import javax.crypto.SecretKey;
import javax.crypto.spec.SecretKeySpec;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.mockito.ArgumentCaptor;

class TransactionSearchIndexServiceTest {

  private final UUID userId = UUID.randomUUID();
  private final UUID transactionId = UUID.randomUUID();
  private TransactionSearchTokenStore store;
  private EncryptedValueReader reader;
  private SearchIndexStateService stateService;
  private TransactionSearchIndexService service;

  @BeforeEach
  void setUp() {
    store = mock(TransactionSearchTokenStore.class);
    reader = mock(EncryptedValueReader.class);
    stateService = mock(SearchIndexStateService.class);
    IndexHmacService hmac = new IndexHmacService(keyRing());
    service =
        new TransactionSearchIndexService(
            store,
            hmac,
            reader,
            stateService,
            new com.deltafinance.transactions.config.SearchProperties());
  }

  @Test
  void indexaDescricaoEfetivaComExatosEPrefixos() {
    when(reader.read(
            eq(userId), eq("transaction"), eq("description_effective"), eq(transactionId), any()))
        .thenReturn("Padaria Central");
    when(reader.read(
            eq(userId), eq("transaction"), eq("description_source"), eq(transactionId), any()))
        .thenReturn("Padaria Central");

    service.reindex(transaction());

    Collection<SearchToken> tokens = captureTokens();
    assertThat(tokens).anyMatch(token -> token.tokenKind() == SearchTokenKind.EXACT);
    assertThat(tokens).anyMatch(token -> token.tokenKind() == SearchTokenKind.PREFIX);
    assertThat(tokens.stream().map(token -> java.util.HexFormat.of().formatHex(token.tokenHmac())))
        .doesNotHaveDuplicates();
    // "padaria" (7) + "central" (7) => 2 exatos + 4+4 prefixos (3..6).
    assertThat(tokens).hasSize(10);
  }

  @Test
  void indexaDescricaoOriginalApenasQuandoDiferente() {
    when(reader.read(
            eq(userId), eq("transaction"), eq("description_effective"), eq(transactionId), any()))
        .thenReturn("Padaria Central");
    when(reader.read(
            eq(userId), eq("transaction"), eq("description_source"), eq(transactionId), any()))
        .thenReturn("PADARIA CENTRAL LTDA");

    service.reindex(transaction());

    Collection<SearchToken> tokens = captureTokens();
    assertThat(tokens.stream().filter(token -> token.fieldSource().name().equals("SOURCE")))
        .isNotEmpty();
    assertThat(tokens.size()).isGreaterThan(10);
  }

  @Test
  void reindexarDuasVezesGeraOMesmoConjuntoSemDuplicatas() {
    when(reader.read(
            eq(userId), eq("transaction"), eq("description_effective"), eq(transactionId), any()))
        .thenReturn("Mercado Livre");
    when(reader.read(
            eq(userId), eq("transaction"), eq("description_source"), eq(transactionId), any()))
        .thenReturn("Mercado Livre");

    service.reindex(transaction());
    service.reindex(transaction());

    ArgumentCaptor<Collection<SearchToken>> captor = ArgumentCaptor.forClass(Collection.class);
    verify(store, org.mockito.Mockito.times(2))
        .replaceForTransaction(eq(userId), eq(transactionId), anyInt(), captor.capture());
    List<Collection<SearchToken>> calls = captor.getAllValues();
    assertThat(calls.get(0)).hasSameSizeAs(calls.get(1));
    assertThat(calls.get(0).stream().map(SearchToken::tokenHmac).map(Arrays::toString).toList())
        .isEqualTo(
            calls.get(1).stream().map(SearchToken::tokenHmac).map(Arrays::toString).toList());
  }

  @Test
  void descricaoVaziaLegivelMarcaIndiceSemFalhar() {
    when(reader.read(
            eq(userId), eq("transaction"), eq("description_effective"), eq(transactionId), any()))
        .thenReturn("");
    when(reader.read(
            eq(userId), eq("transaction"), eq("description_source"), eq(transactionId), any()))
        .thenReturn(null);

    service.reindex(transaction());

    assertThat(captureTokens()).hasSize(1);
    verify(stateService, never()).recordFailure(any(), any());
  }

  @Test
  void descricaoApenasComPontuacaoRecebeMarcadorSemTokensDeTexto() {
    when(reader.read(
            eq(userId), eq("transaction"), eq("description_effective"), eq(transactionId), any()))
        .thenReturn("...");
    when(reader.read(
            eq(userId), eq("transaction"), eq("description_source"), eq(transactionId), any()))
        .thenReturn(null);

    service.reindex(transaction());

    assertThat(captureTokens()).hasSize(1);
    verify(stateService, never()).recordFailure(any(), any());
  }

  @Test
  void descricaoIlegivelPreservaTokensExistentes() {
    when(reader.read(
            eq(userId), eq("transaction"), eq("description_effective"), eq(transactionId), any()))
        .thenThrow(new com.deltafinance.shared.crypto.CryptoException("ilegivel"));
    when(store.countByTransaction(userId, transactionId)).thenReturn(1L);

    service.reindex(transaction());

    verify(store, never()).replaceForTransaction(any(), any(), anyInt(), any());
    verify(stateService).recordFailure(userId, "DESCRIPTION_UNREADABLE");
  }

  @Test
  void descricaoIlegivelSemTokensReportaFalhaSemLoop() {
    when(reader.read(
            eq(userId), eq("transaction"), eq("description_effective"), eq(transactionId), any()))
        .thenThrow(new com.deltafinance.shared.crypto.CryptoException("ilegivel"));
    when(store.countByTransaction(userId, transactionId)).thenReturn(0L);

    assertThatThrownBy(() -> service.reindex(transaction()))
        .isInstanceOf(com.deltafinance.shared.errors.ApiException.class);
    verify(stateService).recordFailure(userId, "DESCRIPTION_UNREADABLE");
  }

  @Test
  void sourceIlegivelPreservaTokensENaoApagaBusca() {
    when(reader.read(
            eq(userId), eq("transaction"), eq("description_effective"), eq(transactionId), any()))
        .thenReturn("Padaria Central");
    when(reader.read(
            eq(userId), eq("transaction"), eq("description_source"), eq(transactionId), any()))
        .thenThrow(new com.deltafinance.shared.crypto.CryptoException("ilegivel"));

    service.reindex(transaction());

    verify(store, never()).replaceForTransaction(any(), any(), anyInt(), any());
    verify(stateService).recordFailure(userId, "SOURCE_DESCRIPTION_UNREADABLE");
  }

  @Test
  void deleteRemoveTodosOsTokensDaTransacao() {
    service.deleteByTransaction(userId, transactionId);
    verify(store).deleteByTransaction(userId, transactionId);
  }

  private Collection<SearchToken> captureTokens() {
    ArgumentCaptor<Collection<SearchToken>> captor = ArgumentCaptor.forClass(Collection.class);
    verify(store).replaceForTransaction(eq(userId), eq(transactionId), anyInt(), captor.capture());
    return captor.getValue();
  }

  private Transaction transaction() {
    byte[] bytes = new byte[] {1, 2, 3};
    return new Transaction(
        transactionId,
        userId,
        UUID.randomUUID(),
        TransactionSource.IMPORTED,
        TransactionType.DEBIT,
        TransactionStatus.POSTED,
        LocalDate.parse("2026-10-15"),
        LocalDate.parse("2026-10-15"),
        "BRL",
        bytes,
        bytes,
        bytes,
        bytes);
  }

  private static KeyRing keyRing() {
    return new KeyRing(Map.of(1, key((byte) 0x11)), 1, Map.of(1, key((byte) 0x33)), 1);
  }

  private static SecretKey key(byte seed) {
    byte[] material = new byte[32];
    Arrays.fill(material, seed);
    return new SecretKeySpec(material, "AES");
  }
}
