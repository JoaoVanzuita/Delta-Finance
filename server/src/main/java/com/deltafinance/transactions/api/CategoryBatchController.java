package com.deltafinance.transactions.api;

import com.deltafinance.security.AuthenticatedUser;
import com.deltafinance.shared.pagination.CursorPage;
import com.deltafinance.shared.pagination.PageRequest;
import com.deltafinance.transactions.application.CategoryBatchService;
import java.util.UUID;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

/** Preview, aplicação e undo de lotes de categorização, sempre escopados ao titular. */
@RestController
@RequestMapping("/api/v1/transactions/category-batches")
public class CategoryBatchController {

  private final CategoryBatchService batchService;
  private final AuthenticatedUser authenticatedUser;

  public CategoryBatchController(
      CategoryBatchService batchService, AuthenticatedUser authenticatedUser) {
    this.batchService = batchService;
    this.authenticatedUser = authenticatedUser;
  }

  @PostMapping("/preview")
  public CategoryBatchView preview(@RequestBody CategoryBatchPreviewRequest request) {
    return batchService.preview(authenticatedUser.requireId(), request);
  }

  @GetMapping("/{id}")
  public CategoryBatchView get(@PathVariable UUID id) {
    return batchService.get(authenticatedUser.requireId(), id);
  }

  @GetMapping("/{id}/items")
  public CursorPage<CategoryBatchView.Item> items(
      @PathVariable UUID id,
      @RequestParam(required = false) String cursor,
      @RequestParam(defaultValue = "50") int limit) {
    return batchService.items(authenticatedUser.requireId(), id, PageRequest.of(limit, cursor));
  }

  @PostMapping("/{id}/apply")
  public CategoryBatchView apply(@PathVariable UUID id) {
    return batchService.apply(authenticatedUser.requireId(), id);
  }

  @PostMapping("/{id}/undo")
  public CategoryBatchView undo(@PathVariable UUID id) {
    return batchService.undo(authenticatedUser.requireId(), id);
  }
}
