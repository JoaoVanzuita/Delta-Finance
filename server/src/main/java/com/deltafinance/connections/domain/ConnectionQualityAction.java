package com.deltafinance.connections.domain;

/** Próxima ação apresentada ao usuário para um estado de qualidade. */
public enum ConnectionQualityAction {
  NONE,
  COMPLETE_CONNECTION,
  REAUTHORIZE_MEU_PLUGGY,
  UPDATE_ITEM_ID,
  CHECK_CREDENTIALS,
  AUTHORIZE_AT_BANK,
  WAIT_AUTOMATIC_RETRY,
  WAIT_IMPORT,
  CHECK_AVAILABLE_DATA
}
