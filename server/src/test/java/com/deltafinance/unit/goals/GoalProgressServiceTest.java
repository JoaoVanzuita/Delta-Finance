package com.deltafinance.unit.goals;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.when;

import com.deltafinance.accounts.application.AccountQueryService;
import com.deltafinance.accounts.application.AccountView;
import com.deltafinance.goals.application.GoalProgressService;
import com.deltafinance.goals.domain.FinancialGoal;
import com.deltafinance.goals.domain.GoalSourceType;
import com.deltafinance.goals.domain.GoalStatus;
import com.deltafinance.investments.application.InvestmentQueryService;
import com.deltafinance.shared.crypto.EncryptedValueReader;
import com.deltafinance.shared.errors.ValidationException;
import com.deltafinance.shared.time.Clock;
import java.math.BigDecimal;
import java.time.Instant;
import java.time.LocalDate;
import java.time.ZoneId;
import java.util.Map;
import java.util.Optional;
import java.util.UUID;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import org.mockito.junit.jupiter.MockitoSettings;
import org.mockito.quality.Strictness;

@ExtendWith(MockitoExtension.class)
@MockitoSettings(strictness = Strictness.LENIENT)
class GoalProgressServiceTest {

  private static final ZoneId ZONE = ZoneId.of("America/Sao_Paulo");
  private static final Instant NOW = Instant.parse("2026-12-07T12:00:00Z");
  private static final LocalDate TODAY = LocalDate.of(2026, 12, 7);

  @Mock private AccountQueryService accountQueryService;
  @Mock private InvestmentQueryService investmentQueryService;
  @Mock private EncryptedValueReader encryptedValueReader;

  private GoalProgressService service;
  private UUID userId;
  private UUID accountId;

  @BeforeEach
  void setUp() {
    service =
        new GoalProgressService(
            accountQueryService,
            investmentQueryService,
            encryptedValueReader,
            Clock.fixed(NOW, ZONE));
    userId = UUID.randomUUID();
    accountId = UUID.randomUUID();
    when(encryptedValueReader.read(any(), eq("financial_goal"), eq("target_amount"), any(), any()))
        .thenReturn("1000.00");
    when(accountQueryService.list(any())).thenReturn(java.util.List.of());
    when(investmentQueryService.holdings(any(), any(), any())).thenReturn(java.util.List.of());
  }

  @Test
  void usaSaldoIntegralDaContaEExpoeRestante() {
    FinancialGoal goal = goal(GoalSourceType.ACCOUNT, accountId, null);
    GoalProgressService.Evaluation evaluation =
        service.evaluate(userId, goal, context(account("1200.00", "BANK", "BRL", "CURRENT")));

    assertThat(evaluation.quality()).isEqualTo(GoalProgressService.Quality.AVAILABLE);
    assertThat(evaluation.currentValue()).isEqualByComparingTo("1200.00");
    assertThat(evaluation.remaining()).isEqualByComparingTo("0.00");
    assertThat(evaluation.percentage()).isEqualByComparingTo("100.00");
    assertThat(evaluation.negativeBalance()).isFalse();
  }

  @Test
  void limitaPercentualAoCemEComparaAlvoAntesDeArredondar() {
    FinancialGoal goal = goal(GoalSourceType.ACCOUNT, accountId, null);
    GoalProgressService.Evaluation evaluation =
        service.evaluate(userId, goal, context(account("3200.00", "BANK", "BRL", "CURRENT")));

    assertThat(evaluation.currentValue()).isEqualByComparingTo("3200.00");
    assertThat(evaluation.percentage()).isEqualByComparingTo("100.00");
    assertThat(evaluation.remaining()).isEqualByComparingTo("0.00");
    assertThat(service.effectiveStatus(goal, evaluation, new BigDecimal("1000.00")))
        .isEqualTo(GoalStatus.ACHIEVED);
  }

  @Test
  void saldoNegativoConhecidoViraZeroComIndicacao() {
    FinancialGoal goal = goal(GoalSourceType.ACCOUNT, accountId, null);
    GoalProgressService.Evaluation evaluation =
        service.evaluate(userId, goal, context(account("-150.00", "BANK", "BRL", "CURRENT")));

    assertThat(evaluation.quality()).isEqualTo(GoalProgressService.Quality.AVAILABLE);
    assertThat(evaluation.currentValue()).isEqualByComparingTo("0.00");
    assertThat(evaluation.remaining()).isEqualByComparingTo("1000.00");
    assertThat(evaluation.negativeBalance()).isTrue();
  }

  @Test
  void zeroConhecidoDiferDeValorIndisponivel() {
    FinancialGoal goal = goal(GoalSourceType.ACCOUNT, accountId, null);
    GoalProgressService.Evaluation zero =
        service.evaluate(userId, goal, context(account("0.00", "BANK", "BRL", "CURRENT")));
    assertThat(zero.quality()).isEqualTo(GoalProgressService.Quality.AVAILABLE);
    assertThat(zero.currentValue()).isEqualByComparingTo("0.00");

    GoalProgressService.Evaluation missing =
        service.evaluate(userId, goal, context(account(null, "BANK", "BRL", "CURRENT")));
    assertThat(missing.quality()).isEqualTo(GoalProgressService.Quality.UNAVAILABLE);
    assertThat(missing.currentValue()).isNull();
    assertThat(missing.percentage()).isNull();
    assertThat(missing.remaining()).isNull();
  }

  @Test
  void recusaMoedaDiferenteDeBrlEFonteInelegivel() {
    FinancialGoal goal = goal(GoalSourceType.ACCOUNT, accountId, null);
    assertThat(
            service
                .evaluate(userId, goal, context(account("100.00", "BANK", "USD", "CURRENT")))
                .quality())
        .isEqualTo(GoalProgressService.Quality.UNAVAILABLE);
    assertThat(
            service
                .evaluate(userId, goal, context(account("100.00", "CREDIT", "BRL", "CURRENT")))
                .quality())
        .isEqualTo(GoalProgressService.Quality.UNAVAILABLE);
  }

  @Test
  void marcaValorAntigoComoDesatualizado() {
    FinancialGoal goal = goal(GoalSourceType.ACCOUNT, accountId, null);
    GoalProgressService.Evaluation evaluation =
        service.evaluate(
            userId, goal, context(account("100.00", "BANK", "BRL", "POSSIBLY_OUTDATED")));
    assertThat(evaluation.quality()).isEqualTo(GoalProgressService.Quality.STALE);
    assertThat(evaluation.currentValue()).isEqualByComparingTo("100.00");
  }

  @Test
  void metaManualUsaQuantiaInformadaSemSerie() {
    when(encryptedValueReader.tryReadMoney(
            any(), eq("financial_goal"), eq("manual_amount"), any(), any()))
        .thenReturn(Optional.of(new BigDecimal("350.00")));
    FinancialGoal goal = goal(GoalSourceType.MANUAL, null, new byte[] {3});
    GoalProgressService.Evaluation evaluation = service.evaluate(userId, goal);

    assertThat(evaluation.quality()).isEqualTo(GoalProgressService.Quality.AVAILABLE);
    assertThat(evaluation.currentValue()).isEqualByComparingTo("350.00");
    assertThat(evaluation.referenceDate()).isNull();
  }

  @Test
  void calculaParcelaMensalComMesesInclusivosEAcertodeCentavo() {
    FinancialGoal goal = goal(GoalSourceType.MANUAL, null, new byte[] {3});
    when(encryptedValueReader.tryReadMoney(
            any(), eq("financial_goal"), eq("manual_amount"), any(), any()))
        .thenReturn(Optional.of(new BigDecimal("0.00")));
    GoalProgressService.Evaluation evaluation = service.evaluate(userId, goal);
    BigDecimal target = new BigDecimal("1000.00");

    assertThat(
            service.monthlyAmount(evaluation, target, LocalDate.of(2027, 2, 10), GoalStatus.ACTIVE))
        .isEqualByComparingTo("333.34");
    assertThat(service.monthlyAmount(evaluation, target, TODAY, GoalStatus.ACTIVE))
        .isEqualByComparingTo("1000.00");
    assertThat(service.monthlyAmount(evaluation, target, TODAY.minusDays(1), GoalStatus.ACTIVE))
        .isNull();
    assertThat(service.monthlyAmount(evaluation, target, null, GoalStatus.ACTIVE)).isNull();
    assertThat(service.monthlyAmount(evaluation, target, TODAY, GoalStatus.PAUSED)).isNull();

    when(encryptedValueReader.tryReadMoney(
            any(), eq("financial_goal"), eq("manual_amount"), any(), any()))
        .thenReturn(Optional.of(new BigDecimal("1000.00")));
    GoalProgressService.Evaluation achieved = service.evaluate(userId, goal);
    assertThat(
            service.monthlyAmount(achieved, target, LocalDate.of(2027, 1, 10), GoalStatus.ACTIVE))
        .isEqualByComparingTo("0.00");
  }

  @Test
  void precedenciaDeEstadosPreservaPausaArquivoEAlteracao() {
    FinancialGoal paused = goal(GoalSourceType.MANUAL, null, new byte[] {3});
    paused.changeStatus(GoalStatus.PAUSED);
    when(encryptedValueReader.tryReadMoney(
            any(), eq("financial_goal"), eq("manual_amount"), any(), any()))
        .thenReturn(Optional.of(new BigDecimal("100.00")));
    GoalProgressService.Evaluation evaluation = service.evaluate(userId, paused);
    assertThat(service.effectiveStatus(paused, evaluation, new BigDecimal("1000.00")))
        .isEqualTo(GoalStatus.PAUSED);

    paused.changeStatus(GoalStatus.ACTIVE);
    paused.markChanged(NOW);
    assertThat(service.effectiveStatus(paused, evaluation, new BigDecimal("1000.00")))
        .isEqualTo(GoalStatus.CHANGED);

    FinancialGoal overdue = goal(GoalSourceType.MANUAL, null, new byte[] {3});
    overdue.apply(new byte[] {1}, new byte[] {2}, TODAY.minusDays(1));
    assertThat(service.effectiveStatus(overdue, evaluation, new BigDecimal("1000.00")))
        .isEqualTo(GoalStatus.OVERDUE);
  }

  @Test
  void validaTitularidadeEElegibilidadeDaFonte() {
    AccountView usd = account("100.00", "BANK", "USD", "CURRENT");
    when(accountQueryService.get(userId, accountId)).thenReturn(usd);

    assertThatThrownBy(() -> service.validateSource(userId, GoalSourceType.ACCOUNT, accountId))
        .isInstanceOfSatisfying(
            ValidationException.class,
            exception ->
                assertThat(exception.errors())
                    .anySatisfy(error -> assertThat(error.message()).contains("BRL")));
  }

  private FinancialGoal goal(GoalSourceType sourceType, UUID sourceId, byte[] manualAmount) {
    FinancialGoal goal = new FinancialGoal(userId);
    goal.apply(new byte[] {1}, new byte[] {2}, null);
    goal.assignSource(sourceType, sourceId, manualAmount, TODAY.minusMonths(1));
    return goal;
  }

  private GoalProgressService.SourceContext context(AccountView account) {
    return new GoalProgressService.SourceContext(Map.of(accountId, account), Map.of());
  }

  private AccountView account(String balance, String type, String currency, String freshnessState) {
    AccountView account = mock(AccountView.class);
    when(account.id()).thenReturn(accountId);
    when(account.status()).thenReturn("ACTIVE");
    when(account.type()).thenReturn(type);
    when(account.currency()).thenReturn(currency);
    when(account.currentBalance()).thenReturn(balance);
    when(account.balanceReferenceAt()).thenReturn(NOW.minusSeconds(3600));
    when(account.balanceFreshnessState()).thenReturn(freshnessState);
    when(account.alias()).thenReturn("Conta de teste");
    return account;
  }
}
