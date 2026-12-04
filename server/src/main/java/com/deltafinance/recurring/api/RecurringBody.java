package com.deltafinance.recurring.api;

import com.deltafinance.shared.errors.ValidationException;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import tools.jackson.databind.JsonNode;

/**
 * Corpo estrito das escritas.
 *
 * <p>Campo desconhecido, inclusive um identificador de titular, é recusado. A presença da chave é
 * preservada para distinguir nulo de ausente.
 */
final class RecurringBody {

  private final JsonNode node;

  private RecurringBody(JsonNode node) {
    this.node = node;
  }

  static RecurringBody of(JsonNode node, List<String> allowed) {
    if (node == null || !node.isObject()) {
      throw new ValidationException("body", "Envie um objeto com os campos da operação.");
    }
    for (String name : node.propertyNames()) {
      if (!allowed.contains(name)) {
        throw new ValidationException(name, "Campo não aceito nesta operação.");
      }
    }
    return new RecurringBody(node);
  }

  String text(String name) {
    JsonNode value = node.get(name);
    if (value == null || value.isNull()) {
      return null;
    }
    if (!value.isString()) {
      throw new ValidationException(name, "Informe o campo como texto.");
    }
    return value.stringValue();
  }

  UUID id(String name) {
    String value = text(name);
    if (value == null) {
      return null;
    }
    try {
      return UUID.fromString(value);
    } catch (IllegalArgumentException exception) {
      throw new ValidationException(name, "Identificador inválido.");
    }
  }

  Long number(String name) {
    JsonNode value = node.get(name);
    if (value == null || value.isNull()) {
      return null;
    }
    if (!value.isIntegralNumber() || !value.canConvertToLong()) {
      throw new ValidationException(name, "Informe um número inteiro.");
    }
    return value.longValue();
  }

  /** Somente as chaves presentes entre as pedidas; o valor pode ser nulo. */
  Map<String, String> present(List<String> names) {
    Map<String, String> result = new HashMap<>();
    for (String name : names) {
      if (node.has(name)) {
        result.put(name, text(name));
      }
    }
    return result;
  }
}
