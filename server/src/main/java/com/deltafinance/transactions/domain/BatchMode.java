package com.deltafinance.transactions.domain;

/** Modo de criação de um lote de categorização. */
public enum BatchMode {
  SIMILAR,
  SELECTION,
  ALL_FILTER,
  RULE,
  SET_EXCLUDED,
  ADD_TAG,
  REMOVE_TAG
}
