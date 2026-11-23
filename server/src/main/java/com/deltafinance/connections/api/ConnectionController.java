package com.deltafinance.connections.api;

import com.deltafinance.connections.application.ConnectionQualityDetail;
import com.deltafinance.connections.application.ConnectionQualityService;
import com.deltafinance.connections.application.ConnectionService;
import com.deltafinance.connections.application.ConnectionView;
import com.deltafinance.connections.application.SyncJobService;
import com.deltafinance.security.AuthenticatedUser;
import jakarta.validation.Valid;
import java.util.UUID;
import org.springframework.http.HttpStatus;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PatchMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequestMapping("/api/v1/connections")
public class ConnectionController {

  private final ConnectionService connectionService;
  private final ConnectionQualityService qualityService;
  private final SyncJobService syncJobService;
  private final AuthenticatedUser authenticatedUser;

  public ConnectionController(
      ConnectionService connectionService,
      ConnectionQualityService qualityService,
      SyncJobService syncJobService,
      AuthenticatedUser authenticatedUser) {
    this.connectionService = connectionService;
    this.qualityService = qualityService;
    this.syncJobService = syncJobService;
    this.authenticatedUser = authenticatedUser;
  }

  @GetMapping
  public ConnectionPageResponse list() {
    return ConnectionPageResponse.last(
        connectionService.list(authenticatedUser.requireId()).stream().toList());
  }

  /**
   * Cadastra um itemId.
   *
   * <p>Sem {@code enqueueInitialImport}, o comportamento síncrono histórico é preservado. Com
   * {@code enqueueInitialImport=true}, a conexão é validada e persistida, a importação inicial é
   * enfileirada na fila durável existente e a resposta não espera a leitura de contas/transações.
   */
  @PostMapping
  @ResponseStatus(HttpStatus.CREATED)
  public ConnectionView add(
      @Valid @RequestBody ConnectionCreateRequest request,
      @RequestParam(name = "enqueueInitialImport", defaultValue = "false")
          boolean enqueueInitialImport) {
    return connectionService.add(
        authenticatedUser.requireId(), request.itemId(), enqueueInitialImport);
  }

  @PatchMapping("/{id}")
  public ConnectionView update(
      @PathVariable UUID id, @Valid @RequestBody ConnectionUpdateRequest request) {
    return connectionService.updateItemId(authenticatedUser.requireId(), id, request.itemId());
  }

  @PutMapping("/{id}/display-name")
  public ConnectionView rename(
      @PathVariable UUID id, @Valid @RequestBody ConnectionDisplayNameRequest request) {
    return connectionService.renameDisplayName(
        authenticatedUser.requireId(), id, request.displayName());
  }

  @DeleteMapping("/{id}/display-name")
  public ConnectionView resetName(@PathVariable UUID id) {
    return connectionService.resetDisplayName(authenticatedUser.requireId(), id);
  }

  @PutMapping("/{id}/reserved-balance-treatment")
  public ConnectionView updateReservedBalanceTreatment(
      @PathVariable UUID id,
      @Valid @RequestBody ConnectionReservedBalanceTreatmentRequest request) {
    return connectionService.updateReservedBalanceTreatment(
        authenticatedUser.requireId(), id, request.treatment());
  }

  @DeleteMapping("/{id}")
  @ResponseStatus(HttpStatus.NO_CONTENT)
  public void remove(
      @PathVariable UUID id, @RequestParam(defaultValue = "false") boolean deleteHistory) {
    connectionService.remove(authenticatedUser.requireId(), id, deleteHistory);
  }

  /**
   * Consulta os dados já disponíveis agora.
   *
   * <p>Não força atualização na instituição de origem; apenas enfileira a leitura e a
   * reconciliação.
   */
  @PostMapping("/{id}/sync")
  @ResponseStatus(HttpStatus.ACCEPTED)
  public SyncAcceptedResponse sync(@PathVariable UUID id) {
    return SyncAcceptedResponse.queued(
        syncJobService.enqueueAvailableData(authenticatedUser.requireId(), id));
  }

  /** Qualidade e cobertura da conexão; operação somente leitura, sem refresh de Item proxy. */
  @GetMapping("/{id}/quality")
  public ConnectionQualityDetail quality(@PathVariable UUID id) {
    return qualityService.detail(authenticatedUser.requireId(), id);
  }
}
