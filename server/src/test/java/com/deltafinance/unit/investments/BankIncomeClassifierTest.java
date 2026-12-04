package com.deltafinance.unit.investments;

import static org.assertj.core.api.Assertions.assertThat;

import com.deltafinance.investments.application.BankIncomeClassifier;
import com.deltafinance.investments.application.BankIncomeClassifier.Position;
import java.util.List;
import java.util.UUID;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.CsvSource;

class BankIncomeClassifierTest {

  private static final UUID HERE = UUID.randomUUID();
  private static final UUID THERE = UUID.randomUUID();

  @ParameterizedTest
  @CsvSource(
      nullValues = "-",
      value = {
        "Rendimento AAAA11, AAAA11",
        "jcp itsa4, ITSA4",
        "PETR4F, PETR4",
        "Rendimento AAAA11 ref. AAAA11, AAAA11",
        "AAAA11 e CCCC11, -",
        "TED recebida, -",
        "XAAAA11X, -",
        "AAAA111, -",
        "-, -"
      })
  void extraiUmUnicoCodigoComoTokenIsolado(String description, String code) {
    assertThat(BankIncomeClassifier.code(description)).isEqualTo(code);
  }

  @ParameterizedTest
  @CsvSource(
      nullValues = "-",
      value = {
        "JCP AAAA11, AAAA11, JCP",
        "Juros sobre capital ITSA4, ITSA4, JCP",
        "Júros Sobre Capital Próprio, -, JCP",
        "Rendimento AAAA11, AAAA11, RENT",
        "Credito ITSA3, ITSA3, DIVIDEND",
        "Credito ITSA4, ITSA4, DIVIDEND",
        "Credito PETR5, PETR5, DIVIDEND",
        "Credito ELET6, ELET6, DIVIDEND",
        "Credito AAPL34, AAPL34, DIVIDEND",
        "Credito SPXI12, SPXI12, OTHER",
        "Rendimento, -, OTHER",
        "AJCPX, -, OTHER"
      })
  void defineTipoPelaDescricaoEDepoisPeloCodigo(String description, String code, String type) {
    assertThat(BankIncomeClassifier.incomeType(description, code)).isEqualTo(type);
  }

  @Test
  void mesmaConexaoVenceOutraConexao() {
    Position here = position(HERE, true, "AAAA11");
    Position there = position(THERE, true, "AAAA11");

    assertThat(BankIncomeClassifier.choose("AAAA11", HERE, List.of(there, here))).isEqualTo(here);
  }

  @Test
  void umaUnicaPosicaoForaDaConexaoEhEscolhida() {
    Position there = position(THERE, true, "AAAA11");

    assertThat(BankIncomeClassifier.choose("AAAA11", HERE, List.of(there))).isEqualTo(there);
    assertThat(BankIncomeClassifier.choose("AAAA11", null, List.of(there))).isEqualTo(there);
  }

  @Test
  void duasPosicoesForaDaConexaoFicamSemAtribuicao() {
    assertThat(
            BankIncomeClassifier.choose(
                "AAAA11",
                HERE,
                List.of(
                    position(THERE, true, "AAAA11"), position(UUID.randomUUID(), true, "AAAA11"))))
        .isNull();
  }

  @Test
  void duasPosicoesNaMesmaConexaoNaoCaemParaOutraConexao() {
    assertThat(
            BankIncomeClassifier.choose(
                "AAAA11",
                HERE,
                List.of(
                    position(HERE, true, "AAAA11"),
                    position(HERE, true, "AAAA11"),
                    position(THERE, true, "AAAA11"))))
        .isNull();
  }

  @Test
  void ativaVenceEncerradaESoEncerradaRecebe() {
    Position closed = position(HERE, false, "AAAA11");
    Position active = position(HERE, true, "AAAA11");

    assertThat(BankIncomeClassifier.choose("AAAA11", HERE, List.of(closed, active)))
        .isEqualTo(active);
    assertThat(BankIncomeClassifier.choose("AAAA11", HERE, List.of(closed))).isEqualTo(closed);
  }

  @Test
  void codigoDaPosicaoEhNormalizadoESemPosicaoFicaNulo() {
    Position lower = position(HERE, true, " aaaa11 ");

    assertThat(BankIncomeClassifier.choose("AAAA11", HERE, List.of(lower))).isEqualTo(lower);
    assertThat(BankIncomeClassifier.choose("CCCC11", HERE, List.of(lower))).isNull();
    assertThat(BankIncomeClassifier.choose(null, HERE, List.of(lower))).isNull();
  }

  private static Position position(UUID connection, boolean active, String code) {
    return new Position(UUID.randomUUID(), connection, active, code);
  }
}
