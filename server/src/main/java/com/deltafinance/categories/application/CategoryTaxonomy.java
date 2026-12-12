package com.deltafinance.categories.application;

import java.text.Normalizer;
import java.util.Locale;
import java.util.Map;
import java.util.Set;

/**
 * Taxonomia de apresentação das categorias.
 *
 * <p>O Pluggy devolve rótulos livres. Sem um mapa canônico, cada rótulo vira uma categoria nova e o
 * dashboard acumula dezenas de categorias. Este mapa resolve os nomes conhecidos para as categorias
 * predefinidas; qualquer nome novo cai em {@code outros}, evitando fragmentação silenciosa.
 */
public final class CategoryTaxonomy {

  public static final String OUTROS = "outros";
  public static final String SALARIO = "salario";
  public static final String TRANSFERENCIAS = "transferencias";

  public static final String TRANSFERENCIAS_INTERNAS_NAME = "Entre minhas contas";

  /**
   * Transferências com terceiros (Pix, TED, boleto), exibidas como "Transferências". A chave
   * histórica {@code transferencias_externas} é o identificador estável; o movimento entre contas
   * do próprio titular fica em {@link #TRANSFERENCIAS} ("Entre minhas contas").
   */
  public static final String TRANSFERENCIAS_EXTERNAS = "transferencias_externas";

  public static final String TRANSFERENCIAS_EXTERNAS_NAME = "Transferências";
  public static final String INVESTIMENTOS = "investimentos";

  /**
   * Chaves legadas, mantidas só para localizar e desativar categorias antigas na migração (R7).
   * Aplicações, Resgates e Aportes foram fundidos em {@link #INVESTIMENTOS}.
   */
  public static final String APORTES = "aportes";

  public static final String APLICACOES = "aplicacoes";
  public static final String RESGATES = "resgates";

  private static final Set<String> EXPENSE_KEYS =
      Set.of(
          "moradia",
          "alimentacao",
          "transporte",
          "saude",
          "educacao",
          "lazer",
          "compras",
          "servicos");

  private static final Map<String, String> KEY_BY_NAME =
      Map.ofEntries(
          // Categorias canônicas já existentes.
          Map.entry("moradia", "moradia"),
          Map.entry("alimentacao", "alimentacao"),
          Map.entry("alimentação", "alimentacao"),
          Map.entry("transporte", "transporte"),
          Map.entry("saude", "saude"),
          Map.entry("saúde", "saude"),
          Map.entry("educacao", "educacao"),
          Map.entry("educação", "educacao"),
          Map.entry("lazer", "lazer"),
          Map.entry("compras", "compras"),
          Map.entry("servicos", "servicos"),
          Map.entry("serviços", "servicos"),
          Map.entry("salario", "salario"),
          Map.entry("salário", "salario"),
          Map.entry("rendimentos", "rendimentos"),
          Map.entry("rendimentos de investimentos", "rendimentos"),
          Map.entry("pix e transferências", TRANSFERENCIAS_EXTERNAS),
          Map.entry("pix e transferencias", TRANSFERENCIAS_EXTERNAS),
          Map.entry("transferências externas", TRANSFERENCIAS_EXTERNAS),
          Map.entry("transferencias externas", TRANSFERENCIAS_EXTERNAS),
          Map.entry("investimentos", INVESTIMENTOS),
          Map.entry("aportes", INVESTIMENTOS),
          Map.entry("aplicacoes", INVESTIMENTOS),
          Map.entry("aplicações", INVESTIMENTOS),
          Map.entry("resgates", INVESTIMENTOS),
          Map.entry("entre minhas contas", "transferencias"),
          Map.entry("transferencias internas", "transferencias"),
          Map.entry("transferências internas", "transferencias"),
          Map.entry("transferencias", TRANSFERENCIAS_EXTERNAS),
          Map.entry("transferências", TRANSFERENCIAS_EXTERNAS),
          Map.entry("outros", OUTROS),

          // Rótulos conhecidos do provedor.
          Map.entry("taxi and ride-hailing", "transporte"),
          Map.entry("groceries", "alimentacao"),
          Map.entry("food delivery", "alimentacao"),
          Map.entry("eating out", "alimentacao"),
          Map.entry("electricity", "moradia"),
          Map.entry("water", "moradia"),
          Map.entry("healthcare", "saude"),
          Map.entry("hospital clinics and labs", "saude"),
          Map.entry("university", "educacao"),
          Map.entry("shopping", "compras"),
          Map.entry("clothing", "compras"),
          Map.entry("electronics", "compras"),
          Map.entry("houseware", "compras"),
          Map.entry("services", "servicos"),
          Map.entry("telecommunications", "servicos"),
          Map.entry("internet", "servicos"),
          Map.entry("salary", "salario"),

          // Transferências internas e pagamento de fatura nunca entram em receitas/despesas.
          Map.entry("same person transfer", TRANSFERENCIAS),
          Map.entry("same person transfer - cash", TRANSFERENCIAS),
          Map.entry("same person transfer - pix", TRANSFERENCIAS),
          Map.entry("same person transfer - ted", TRANSFERENCIAS),
          Map.entry("transfer - internal", TRANSFERENCIAS),
          Map.entry("internal transfer", TRANSFERENCIAS),
          Map.entry("credit card payment", TRANSFERENCIAS),
          Map.entry("pagamento de cartao de credito", TRANSFERENCIAS),
          Map.entry("pagamento de cartão de crédito", TRANSFERENCIAS),
          Map.entry("pagamento de fatura", TRANSFERENCIAS),
          Map.entry("transferencia - interna", TRANSFERENCIAS),
          Map.entry("transferência - interna", TRANSFERENCIAS),
          Map.entry("transferencia entre contas", TRANSFERENCIAS),
          Map.entry("transferência entre contas", TRANSFERENCIAS),
          Map.entry("transferencia mesma titularidade", TRANSFERENCIAS),
          Map.entry("transferência mesma titularidade", TRANSFERENCIAS),
          Map.entry("mesma titularidade", TRANSFERENCIAS),

          // Transferências genéricas/com terceiros: a direção decide se é receita ou despesa.
          // O Pluggy usa "Same person transfer" e "Transfer - Internal" apenas para o titular.
          Map.entry("transfers", TRANSFERENCIAS_EXTERNAS),
          Map.entry("transfer - pix", TRANSFERENCIAS_EXTERNAS),
          Map.entry("transferencia - pix", TRANSFERENCIAS_EXTERNAS),
          Map.entry("transferência - pix", TRANSFERENCIAS_EXTERNAS),
          Map.entry("transfer - ted", TRANSFERENCIAS_EXTERNAS),
          Map.entry("transferencia - ted", TRANSFERENCIAS_EXTERNAS),
          Map.entry("transferência - ted", TRANSFERENCIAS_EXTERNAS),
          Map.entry("transfer - doc", TRANSFERENCIAS_EXTERNAS),
          Map.entry("transferencia - doc", TRANSFERENCIAS_EXTERNAS),
          Map.entry("transferência - doc", TRANSFERENCIAS_EXTERNAS),
          Map.entry("transfer - bank slip", TRANSFERENCIAS_EXTERNAS),
          Map.entry("transfer - boleto", TRANSFERENCIAS_EXTERNAS),
          Map.entry("transferencia - boleto", TRANSFERENCIAS_EXTERNAS),
          Map.entry("transferência - boleto", TRANSFERENCIAS_EXTERNAS),
          Map.entry("transfer - cash", TRANSFERENCIAS_EXTERNAS),
          Map.entry("transfer - check", TRANSFERENCIAS_EXTERNAS),
          Map.entry("transfer - foreign exchange", TRANSFERENCIAS_EXTERNAS),
          Map.entry("third-party transfers", TRANSFERENCIAS_EXTERNAS),
          Map.entry("third party transfers", TRANSFERENCIAS_EXTERNAS),

          // Nomes ambíguos ou sem destino canônico aprovado: Outros.
          Map.entry("digital services", OUTROS),
          Map.entry("non-recurring income", OUTROS),
          Map.entry("proceeds interests and dividends", "rendimentos"),
          Map.entry("interest", "rendimentos"),
          Map.entry("dividends", "rendimentos"),
          Map.entry("jcp", "rendimentos"),
          Map.entry("rent", "rendimentos"),
          Map.entry("coupon", "rendimentos"),
          Map.entry("investments", INVESTIMENTOS),
          Map.entry("automatic investment", INVESTIMENTOS),
          Map.entry("fixed income", INVESTIMENTOS),
          Map.entry("mutual funds", INVESTIMENTOS),
          Map.entry("variable income", INVESTIMENTOS),
          Map.entry("margin", INVESTIMENTOS),
          Map.entry("pension", INVESTIMENTOS),
          Map.entry("loans and financing", OUTROS),
          Map.entry("insurance", OUTROS),
          Map.entry("gyms and fitness centers", OUTROS),
          Map.entry("wellness and fitness", OUTROS),
          Map.entry("sports goods", OUTROS),
          Map.entry("bookstore", OUTROS),
          Map.entry("pet supplies and vet", OUTROS),
          Map.entry("tax on financial operations", OUTROS));

  private CategoryTaxonomy() {}

  /**
   * Retorna a chave canônica ou {@code null} quando o provedor não informou categoria. Nomes
   * desconhecidos retornam {@link #OUTROS}.
   */
  public static String canonicalKey(String providerCategory) {
    if (providerCategory == null || providerCategory.isBlank()) {
      return null;
    }
    return KEY_BY_NAME.getOrDefault(normalize(providerCategory), OUTROS);
  }

  /** Usado no backfill para não apagar categorias manuais desconhecidas. */
  public static boolean isKnownProviderName(String name) {
    return name != null && KEY_BY_NAME.containsKey(normalize(name));
  }

  public static boolean isTransferKey(String key) {
    return TRANSFERENCIAS.equals(key);
  }

  public static boolean isExternalTransferKey(String key) {
    return TRANSFERENCIAS_EXTERNAS.equals(key);
  }

  public static boolean isInvestmentKey(String key) {
    return INVESTIMENTOS.equals(key);
  }

  /** Chaves de despesa que o provedor pode devolver; a migração R2 reconhece os desvios antigos. */
  public static boolean isExpenseKey(String key) {
    return key != null && EXPENSE_KEYS.contains(key);
  }

  /**
   * Reconhece descrições que identificam explicitamente uma transferência entre contas do próprio
   * titular.
   *
   * <p>Rótulos genéricos do provedor ({@code Transfers}, {@code Transfer - PIX/TED}) não bastam
   * para afirmar que a contraparte é terceiro: alguns bancos os usam também em transferências entre
   * contas da mesma pessoa. A descrição, porém, pode nomear a conta de origem/destino (“conta
   * investimento”, “conta digital”) ou a titularidade (“mesma titularidade”, “entre contas”).
   * Nesses casos o movimento é interno e não pode inflar receitas ou despesas.
   *
   * <p>A regra é deliberadamente restrita a marcadores explícitos; descrições genéricas continuam
   * seguindo a categoria do provedor e a direção do lançamento.
   */
  public static boolean isInternalTransferDescription(String description) {
    String normalized = normalizeDescription(description);
    if (normalized.isEmpty()) {
      return false;
    }
    return normalized.contains("conta investimento")
        || normalized.contains("conta de investimento")
        || normalized.contains("conta poupanca")
        || normalized.contains("mesma titularidade")
        || normalized.contains("minha conta")
        || normalized.contains("minhas contas")
        || normalized.contains("conta propria")
        || normalized.contains("entre contas")
        || isReserveMovementDescription(description)
        || normalized.contains("recebida da conta digital")
        || normalized.contains("enviada para a conta digital");
  }

  /**
   * Reconhece reserva/retirada de cofrinho: a linha real ("... cofrinho") ou o espelho sem nome que
   * o provedor emite ("Dinheiro reservado"/"Dinheiro retirado"). É dinheiro do titular que muda de
   * bolso, nunca receita nem despesa.
   */
  public static boolean isReserveMovementDescription(String description) {
    String normalized = normalizeDescription(description);
    return normalized.contains("cofrinho")
        || normalized.equals("dinheiro reservado")
        || normalized.equals("dinheiro retirado");
  }

  /**
   * Reconhece créditos de salário pela descrição do lançamento.
   *
   * <p>O provedor costuma rotular a TED de salário como {@code Same person transfer}, que a
   * taxonomia trata como transferência interna e exclui das receitas. Como a conta de origem
   * normalmente não está conectada, a entrada é dinheiro novo no universo do app e deve entrar como
   * receita. A regra é deliberadamente restrita a descrições explícitas de salário.
   */
  public static boolean isSalaryDescription(String description) {
    String normalized = normalizeDescription(description);
    return normalized.contains("conta salario")
        || normalized.contains("salario")
        || normalized.contains("folha de pagamento")
        || normalized.contains("pagamento salario");
  }

  /**
   * Reconhece o débito de liquidação de uma nota de corretagem.
   *
   * <p>É a conversão de caixa em ativo dentro da conta de investimento, não um resgate. O valor
   * aplicado vem das movimentações {@code BUY} do provedor; o débito bancário serve para conciliar
   * custos e saldo ocioso.
   */
  public static boolean isBrokerageSettlementDescription(String description) {
    String normalized = normalizeDescription(description);
    return normalized.contains("operacoes em bolsa")
        || normalized.contains("operacao em bolsa")
        || normalized.contains("nota de corretagem")
        || normalized.contains("corretagem")
        || normalized.contains("bolsa de valores")
        || normalized.contains("aplicacao financeira")
        || normalized.contains("compra de titulo")
        || normalized.contains("compra de ativo");
  }

  /**
   * Reconhece o débito bancário que paga a fatura do cartão.
   *
   * <p>É movimentação interna (conta → cartão), não despesa. O rótulo do Sicoob ({@code DÉB.
   * PAGAMENTO DE BOLETO INTERCREDIS - PAGAMENTO DE CARTÃO DE CRÉDITO}) não está na lista de
   * categorias do provedor e cairia em “Outros”, duplicando a despesa já lançada no cartão.
   */
  public static boolean isCardInvoicePaymentDescription(String description) {
    String normalized = normalizeDescription(description);
    return normalized.contains("pagamento de fatura")
        || normalized.contains("pagamento fatura")
        || (normalized.contains("pagamento")
            && normalized.contains("boleto")
            && normalized.contains("intercredis"))
        || normalized.contains("pagamento de cartao de credito")
        || normalized.contains("pagamento cartao de credito");
  }

  public static String normalize(String value) {
    return Normalizer.normalize(value == null ? "" : value, Normalizer.Form.NFKC)
        .strip()
        .toLowerCase(Locale.ROOT)
        .replaceAll("\\s+", " ");
  }

  private static String normalizeDescription(String description) {
    if (description == null || description.isBlank()) {
      return "";
    }
    return Normalizer.normalize(description, Normalizer.Form.NFD)
        .replaceAll("\\p{M}", "")
        .toLowerCase(Locale.ROOT)
        .replaceAll("\\s+", " ")
        .strip();
  }
}
