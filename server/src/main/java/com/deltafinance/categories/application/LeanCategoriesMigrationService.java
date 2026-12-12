package com.deltafinance.categories.application;

import com.deltafinance.categories.domain.Category;
import com.deltafinance.categories.domain.CategoryKind;
import com.deltafinance.categories.domain.CategoryRepository;
import com.deltafinance.shared.audit.AuditEventType;
import com.deltafinance.shared.audit.AuditService;
import com.deltafinance.shared.crypto.CryptoContext;
import com.deltafinance.shared.crypto.CryptoService;
import com.deltafinance.shared.crypto.EncryptedValueReader;
import com.deltafinance.shared.crypto.IndexHmacService;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.UUID;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

/**
 * Migração de dados da taxonomia enxuta (F28, ADR-0026).
 *
 * <ul>
 *   <li>R7: Aplicações, Resgates e Aportes são fundidos em Investimentos (movimento, {@code
 *       TRANSFER}); transações e regras de categorização são redirecionadas; as categorias antigas
 *       são desativadas, nunca apagadas; "Rendimentos de investimentos" passa a "Rendimentos".
 *   <li>R8: "Transferências externas" passa a "Pix e transferências" e vira despesa.
 *   <li>R2: créditos bancários que foram desviados para "Outros" por estarem numa categoria de
 *       despesa do provedor voltam à categoria original, quando o titular não escolheu a categoria.
 * </ul>
 *
 * <p>Nomes e a categoria do provedor são cifrados (AES-GCM + HMAC), por isso a migração roda em
 * Java e nunca em SQL. Nada é registrado em log além de contagens. Cada alteração grava uma linha
 * em {@code category_history}, o que torna a execução idempotente e reversível ({@link
 * #rollbackUser}).
 */
@Service
public class LeanCategoriesMigrationService {

  public static final String MIGRATION = "028-categorias-enxutas";

  private static final String LEGACY_RENDIMENTOS_NAME = "Rendimentos de investimentos";
  private static final String LEGACY_EXTERNAS_NAME = "Transferências externas";
  private static final List<String> MERGED_KEYS =
      List.of(CategoryTaxonomy.APLICACOES, CategoryTaxonomy.RESGATES, CategoryTaxonomy.APORTES);

  /** Contagens da execução; sem valores nem identificadores de transação. */
  public record Report(
      boolean dryRun,
      int users,
      int usersSkipped,
      int transactionsMerged,
      int rulesRedirected,
      int categoriesDeactivated,
      int categoriesRenamed,
      int renameConflicts,
      int kindsChanged,
      int investmentTransactionsLeavingTotals,
      int creditsRestored,
      int creditsKeptUserChoice) {

    public static Report empty(boolean dryRun) {
      return new Report(dryRun, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0);
    }

    public Report plus(Report other) {
      return new Report(
          dryRun,
          users + other.users,
          usersSkipped + other.usersSkipped,
          transactionsMerged + other.transactionsMerged,
          rulesRedirected + other.rulesRedirected,
          categoriesDeactivated + other.categoriesDeactivated,
          categoriesRenamed + other.categoriesRenamed,
          renameConflicts + other.renameConflicts,
          kindsChanged + other.kindsChanged,
          investmentTransactionsLeavingTotals + other.investmentTransactionsLeavingTotals,
          creditsRestored + other.creditsRestored,
          creditsKeptUserChoice + other.creditsKeptUserChoice);
    }
  }

  private final CategoryService categoryService;
  private final CategoryRepository categoryRepository;
  private final CryptoService cryptoService;
  private final EncryptedValueReader encryptedValueReader;
  private final IndexHmacService hmacService;
  private final AuditService auditService;
  private final JdbcTemplate jdbcTemplate;

  public LeanCategoriesMigrationService(
      CategoryService categoryService,
      CategoryRepository categoryRepository,
      CryptoService cryptoService,
      EncryptedValueReader encryptedValueReader,
      IndexHmacService hmacService,
      AuditService auditService,
      JdbcTemplate jdbcTemplate) {
    this.categoryService = categoryService;
    this.categoryRepository = categoryRepository;
    this.cryptoService = cryptoService;
    this.encryptedValueReader = encryptedValueReader;
    this.hmacService = hmacService;
    this.auditService = auditService;
    this.jdbcTemplate = jdbcTemplate;
  }

  public Report migrateAllUsers(boolean dryRun) {
    Report total = Report.empty(dryRun);
    for (UUID userId : jdbcTemplate.queryForList("select id from app_user", UUID.class)) {
      total = total.plus(migrateUser(userId, dryRun));
    }
    return total;
  }

  @Transactional
  public Report migrateUser(UUID userId, boolean dryRun) {
    if (alreadyHandled(userId)) {
      // Já migrado, ou desfeito de propósito pelo operador: não refaz a varredura nem reaplica.
      return new Report(dryRun, 1, 1, 0, 0, 0, 0, 0, 0, 0, 0, 0);
    }
    if (!dryRun) {
      categoryService.list(userId);
    }
    int merged = 0;
    int rules = 0;
    int deactivated = 0;
    int renamed = 0;
    int conflicts = 0;
    int kinds = 0;
    int leavingTotals = 0;

    // R7: investimentos passa a ser movimento (TRANSFER) e recebe as categorias fundidas.
    Optional<Category> investments = predefined(userId, CategoryTaxonomy.INVESTIMENTOS);
    if (investments.isPresent()) {
      Category target = investments.get();
      if (target.getKind() != CategoryKind.TRANSFER) {
        leavingTotals += countTransactions(userId, target.getId());
        kinds++;
        if (!dryRun) {
          recordCategory(userId, "R7_KIND", target, target.getKind(), true);
          target.changeKind(CategoryKind.TRANSFER);
          categoryRepository.save(target);
        }
      }
      for (String key : MERGED_KEYS) {
        Optional<Category> legacy = predefined(userId, key);
        if (legacy.isEmpty() || legacy.get().getId().equals(target.getId())) {
          continue;
        }
        Category source = legacy.get();
        merged += moveTransactions(userId, source.getId(), target.getId(), dryRun);
        rules += redirectRules(userId, source.getId(), target.getId(), dryRun);
        if (source.isActive()) {
          deactivated++;
          if (!dryRun) {
            recordCategory(userId, "R7_MERGE", source, source.getKind(), true);
            source.deactivate();
            categoryRepository.save(source);
            auditService.record(
                userId,
                AuditEventType.CATEGORY_MERGED,
                "category",
                source.getId(),
                Map.of("targetCategory", CategoryTaxonomy.INVESTIMENTOS));
          }
        }
      }
    }

    // R7: rótulo mais curto para a receita de investimentos.
    int[] rename = rename(userId, "rendimentos", "Rendimentos", null, dryRun);
    renamed += rename[0];
    conflicts += rename[1];
    // R8: Pix e transferências, despesa.
    rename =
        rename(
            userId,
            CategoryTaxonomy.TRANSFERENCIAS_EXTERNAS,
            CategoryTaxonomy.TRANSFERENCIAS_EXTERNAS_NAME,
            CategoryKind.EXPENSE,
            dryRun);
    renamed += rename[0];
    conflicts += rename[1];
    kinds += rename[2];

    int[] credits = restoreCredits(userId, dryRun);
    if (!dryRun) {
      jdbcTemplate.update(
          """
          insert into category_history
              (id, user_id, migration, reason, entity_type, entity_id)
          values (gen_random_uuid(), ?, ?, 'DONE', 'USER', ?)
          on conflict do nothing
          """,
          userId,
          MIGRATION,
          userId);
    }
    return new Report(
        dryRun,
        1,
        0,
        merged,
        rules,
        deactivated,
        renamed,
        conflicts,
        kinds,
        leavingTotals,
        credits[0],
        credits[1]);
  }

  /**
   * Desfaz a migração do usuário a partir do histórico. Só reverte o que ainda está como a migração
   * deixou: uma transação recategorizada depois pelo titular não é tocada. Após reverter, a
   * migração automática não é reaplicada ao usuário.
   */
  @Transactional
  public Report rollbackUser(UUID userId) {
    int transactions = 0;
    int rules = 0;
    int categories = 0;
    List<Map<String, Object>> rows =
        jdbcTemplate.queryForList(
            """
            select id, reason, entity_type, entity_id, from_category_id, to_category_id,
                   from_source, from_kind, from_active
              from category_history
             where user_id = ? and migration = ? and reverted_at is null
             order by created_at desc
            """,
            userId,
            MIGRATION);
    for (Map<String, Object> row : rows) {
      UUID entityId = (UUID) row.get("entity_id");
      UUID from = (UUID) row.get("from_category_id");
      UUID to = (UUID) row.get("to_category_id");
      switch ((String) row.get("entity_type")) {
        case "TRANSACTION" ->
            transactions +=
                jdbcTemplate.update(
                    """
                    update transaction
                       set category_id = ?, category_source = ?, version = version + 1,
                           updated_at = now()
                     where user_id = ? and id = ? and category_id = ?
                    """,
                    from,
                    row.get("from_source"),
                    userId,
                    entityId,
                    to);
        case "RULE" ->
            rules +=
                jdbcTemplate.update(
                    """
                    update categorization_rule
                       set category_id = ?, version = version + 1, updated_at = now()
                     where user_id = ? and id = ? and category_id = ?
                    """,
                    from,
                    userId,
                    entityId,
                    to);
        case "USER" -> {
          // Marcador de conclusão: apenas é marcado como revertido ao final.
        }
        default -> {
          Category category = categoryRepository.findByIdAndUserId(entityId, userId).orElse(null);
          if (category != null) {
            revertCategory(userId, category, row);
            categories++;
          }
        }
      }
    }
    jdbcTemplate.update(
        "update category_history set reverted_at = now()"
            + " where user_id = ? and migration = ? and reverted_at is null",
        userId,
        MIGRATION);
    return new Report(false, 1, 0, transactions, rules, categories, 0, 0, 0, 0, 0, 0);
  }

  // ---------------------------------------------------------------------------------------------

  private void revertCategory(UUID userId, Category category, Map<String, Object> row) {
    String reason = (String) row.get("reason");
    if (row.get("from_kind") != null) {
      category.changeKind(CategoryKind.valueOf((String) row.get("from_kind")));
    }
    if (row.get("from_active") != null && (Boolean) row.get("from_active")) {
      category.activate();
    }
    if ("R7_RENAME".equals(reason)) {
      String oldName =
          "rendimentos".equals(category.getPredefinedKey())
              ? LEGACY_RENDIMENTOS_NAME
              : LEGACY_EXTERNAS_NAME;
      category.rename(
          encrypt(userId, category.getId(), oldName),
          hmacService.hmac("category", CategoryService.normalize(oldName)));
    }
    categoryRepository.save(category);
  }

  private boolean alreadyHandled(UUID userId) {
    Integer count =
        jdbcTemplate.queryForObject(
            "select count(*) from category_history"
                + " where user_id = ? and migration = ? and (reason = 'DONE' or reverted_at is not null)",
            Integer.class,
            userId,
            MIGRATION);
    return count != null && count > 0;
  }

  private Optional<Category> predefined(UUID userId, String key) {
    return categoryRepository.findByUserIdAndPredefinedKey(userId, key);
  }

  private int countTransactions(UUID userId, UUID categoryId) {
    Integer count =
        jdbcTemplate.queryForObject(
            "select count(*) from transaction where user_id = ? and category_id = ?",
            Integer.class,
            userId,
            categoryId);
    return count == null ? 0 : count;
  }

  private int moveTransactions(UUID userId, UUID from, UUID to, boolean dryRun) {
    if (dryRun) {
      return countTransactions(userId, from);
    }
    jdbcTemplate.update(
        """
        insert into category_history
            (id, user_id, migration, reason, entity_type, entity_id, from_category_id,
             to_category_id, from_source)
        select gen_random_uuid(), user_id, ?, 'R7_MERGE', 'TRANSACTION', id, category_id, ?,
               category_source
          from transaction
         where user_id = ? and category_id = ?
        on conflict do nothing
        """,
        MIGRATION,
        to,
        userId,
        from);
    return jdbcTemplate.update(
        """
        update transaction
           set category_id = ?, version = version + 1, updated_at = now()
         where user_id = ? and category_id = ?
        """,
        to,
        userId,
        from);
  }

  private int redirectRules(UUID userId, UUID from, UUID to, boolean dryRun) {
    Integer pending =
        jdbcTemplate.queryForObject(
            "select count(*) from categorization_rule where user_id = ? and category_id = ?",
            Integer.class,
            userId,
            from);
    int count = pending == null ? 0 : pending;
    if (dryRun || count == 0) {
      return count;
    }
    jdbcTemplate.update(
        """
        insert into category_history
            (id, user_id, migration, reason, entity_type, entity_id, from_category_id,
             to_category_id)
        select gen_random_uuid(), user_id, ?, 'R7_MERGE', 'RULE', id, category_id, ?
          from categorization_rule
         where user_id = ? and category_id = ?
        on conflict do nothing
        """,
        MIGRATION,
        to,
        userId,
        from);
    // A definição muda de categoria: a versão semântica sobe, como em qualquer edição de regra.
    return jdbcTemplate.update(
        """
        update categorization_rule
           set category_id = ?, definition_version = definition_version + 1,
               version = version + 1, updated_at = now()
         where user_id = ? and category_id = ?
        """,
        to,
        userId,
        from);
  }

  /**
   * Renomeia (e opcionalmente muda o tipo de) uma predefinida. Retorna {renomeadas, conflitos,
   * tipos}.
   */
  private int[] rename(
      UUID userId, String key, String newName, CategoryKind newKind, boolean dryRun) {
    Optional<Category> found = predefined(userId, key);
    if (found.isEmpty()) {
      return new int[] {0, 0, 0};
    }
    Category category = found.get();
    byte[] hash = hmacService.hmac("category", CategoryService.normalize(newName));
    boolean nameChanged = !java.util.Arrays.equals(hash, category.getNormalizedNameHash());
    boolean kindChanged = newKind != null && category.getKind() != newKind;
    int conflict = 0;
    if (nameChanged) {
      boolean taken =
          categoryRepository
              .findByUserIdAndNormalizedNameHash(userId, hash)
              .filter(other -> !other.getId().equals(category.getId()))
              .isPresent();
      if (taken) {
        // Já existe uma categoria do titular com o nome novo: mantém o nome antigo.
        conflict = 1;
        nameChanged = false;
      }
    }
    if (!dryRun && (nameChanged || kindChanged)) {
      if (nameChanged) {
        recordCategory(userId, "R7_RENAME", category, category.getKind(), category.isActive());
        category.rename(encrypt(userId, category.getId(), newName), hash);
      }
      if (kindChanged) {
        recordCategory(userId, "R8_KIND", category, category.getKind(), category.isActive());
        category.changeKind(newKind);
      }
      categoryRepository.save(category);
    }
    return new int[] {nameChanged ? 1 : 0, conflict, kindChanged ? 1 : 0};
  }

  /**
   * R2: créditos bancários desviados para "Outros" voltam à categoria de despesa do provedor.
   * Decifra a categoria do provedor em Java; só recategoriza o que não tem escolha do titular.
   */
  private int[] restoreCredits(UUID userId, boolean dryRun) {
    Optional<Category> outros = predefined(userId, CategoryTaxonomy.OUTROS);
    if (outros.isEmpty()) {
      return new int[] {0, 0};
    }
    List<Map<String, Object>> candidates =
        jdbcTemplate.queryForList(
            """
            select t.id, t.category_source, t.edited_fields::text as edited, t.provider_category_enc
              from transaction t
              join financial_account a on a.user_id = t.user_id and a.id = t.account_id
             where t.user_id = ? and t.category_id = ? and t.type = 'CREDIT'
               and a.type <> 'CREDIT' and t.provider_category_enc is not null
            """,
            userId,
            outros.get().getId());
    int restored = 0;
    int keptUserChoice = 0;
    for (Map<String, Object> row : candidates) {
      UUID id = (UUID) row.get("id");
      String source = (String) row.get("category_source");
      String edited = (String) row.get("edited");
      String key = providerKey(userId, id, (byte[]) row.get("provider_category_enc"));
      if (key == null || !CategoryTaxonomy.isExpenseKey(key)) {
        continue;
      }
      if ("USER_OVERRIDE".equals(source)
          || "USER_RULE".equals(source)
          || (edited != null && edited.contains("category"))) {
        keptUserChoice++;
        continue;
      }
      restored++;
      if (dryRun) {
        continue;
      }
      UUID target = categoryService.canonicalCategoryId(userId, key);
      jdbcTemplate.update(
          """
          insert into category_history
              (id, user_id, migration, reason, entity_type, entity_id, from_category_id,
               to_category_id, from_source)
          values (gen_random_uuid(), ?, ?, 'R2_CREDIT_RESTORE', 'TRANSACTION', ?, ?, ?, ?)
          on conflict do nothing
          """,
          userId,
          MIGRATION,
          id,
          outros.get().getId(),
          target,
          source);
      jdbcTemplate.update(
          """
          update transaction
             set category_id = ?, category_source = 'PROVIDER', category_rule_id = null,
                 category_rule_version = null, version = version + 1, updated_at = now()
           where user_id = ? and id = ?
          """,
          target,
          userId,
          id);
    }
    return new int[] {restored, keptUserChoice};
  }

  private String providerKey(UUID userId, UUID transactionId, byte[] ciphertext) {
    return encryptedValueReader
        .tryRead(userId, "transaction", "provider_category", transactionId, ciphertext)
        .map(CategoryTaxonomy::canonicalKey)
        .orElse(null);
  }

  private void recordCategory(
      UUID userId, String reason, Category category, CategoryKind fromKind, boolean fromActive) {
    CategoryKind toKind =
        switch (reason) {
          case "R7_KIND" -> CategoryKind.TRANSFER;
          case "R8_KIND" -> CategoryKind.EXPENSE;
          default -> category.getKind();
        };
    jdbcTemplate.update(
        """
        insert into category_history
            (id, user_id, migration, reason, entity_type, entity_id, from_kind, to_kind,
             from_active, to_active)
        values (gen_random_uuid(), ?, ?, ?, 'CATEGORY', ?, ?, ?, ?, ?)
        on conflict do nothing
        """,
        userId,
        MIGRATION,
        reason,
        category.getId(),
        fromKind.name(),
        toKind.name(),
        fromActive,
        !"R7_MERGE".equals(reason) && category.isActive());
  }

  private byte[] encrypt(UUID userId, UUID categoryId, String name) {
    return cryptoService.encrypt(name, new CryptoContext(userId, "category", "name", categoryId));
  }
}
