package com.deltafinance.unit.transactions;

import static org.assertj.core.api.Assertions.assertThat;

import com.deltafinance.transactions.application.SearchTextNormalizer;
import java.util.List;
import org.junit.jupiter.api.Test;

class SearchTextNormalizerTest {

  @Test
  void normalizaAcentosCaixaEEspacos() {
    assertThat(SearchTextNormalizer.normalize("  Alimentação   PADARIA  "))
        .isEqualTo("alimentacao padaria");
    assertThat(SearchTextNormalizer.normalize("São Paulo/SP")).isEqualTo("sao paulo sp");
    assertThat(SearchTextNormalizer.normalize("Açaí-Íris d'Ávila")).isEqualTo("acai iris d avila");
    assertThat(SearchTextNormalizer.normalize(null)).isEmpty();
    assertThat(SearchTextNormalizer.normalize("   ")).isEmpty();
  }

  @Test
  void tokenizaSomenteAlfanumericosComTamanhoMinimo() {
    assertThat(SearchTextNormalizer.tokens("PIX para A B 12,90 - Mercado!"))
        .containsExactly("pix", "para", "12", "90", "mercado");
    assertThat(SearchTextNormalizer.tokens("x y z")).isEmpty();
    assertThat(SearchTextNormalizer.tokens("a1 b2")).containsExactly("a1", "b2");
  }

  @Test
  void truncaTokensMuitoLongosSemPersistirTexto() {
    String longToken = "a".repeat(80);
    assertThat(SearchTextNormalizer.tokens(longToken)).containsExactly("a".repeat(64));
  }

  @Test
  void geraPrefixosDeTresAteVinteSemRepetirTokenCompleto() {
    assertThat(SearchTextNormalizer.prefixes("ab")).isEmpty();
    assertThat(SearchTextNormalizer.prefixes("abc")).isEmpty();
    assertThat(SearchTextNormalizer.prefixes("abcd")).containsExactly("abc");
    assertThat(SearchTextNormalizer.prefixes("abcdefghijklmnopqrstuvwxyz"))
        .hasSize(18)
        .startsWith("abc")
        .endsWith("abcdefghijklmnopqrst")
        .doesNotContain("abcdefghijklmnopqrstuvwxyz");
  }

  @Test
  void derivaMerchantRemovendoPrefixosGenericos() {
    assertThat(SearchTextNormalizer.merchantFromRaw("PIX ENVIADO PADARIA CENTRAL"))
        .isEqualTo("padaria central");
    assertThat(SearchTextNormalizer.merchantFromRaw("COMPRA NO CARTAO MERCADO LIVRE"))
        .isEqualTo("no cartao mercado livre");
    assertThat(SearchTextNormalizer.merchantFromRaw("PIX")).isEqualTo("pix");
  }

  @Test
  void mesmaNormalizacaoParaConsultaEIndice() {
    List<String> indexed = SearchTextNormalizer.tokens("Alimentação");
    List<String> queried = SearchTextNormalizer.tokens("ALIMENTACAO");
    assertThat(indexed).isEqualTo(queried);
  }

  @Test
  void respeitaLimitesConfiguraveisDeTokensEPrefixos() {
    assertThat(SearchTextNormalizer.tokens("a ab abc abcd", 3, 3)).containsExactly("abc", "abc");
    assertThat(SearchTextNormalizer.prefixes("abcdefgh", 4)).containsExactly("abc", "abcd");
  }
}
