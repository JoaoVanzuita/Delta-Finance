package com.deltafinance.categories.tags.api;

import com.deltafinance.categories.tags.application.TagService;
import com.deltafinance.categories.tags.application.TagView;
import com.deltafinance.security.AuthenticatedUser;
import jakarta.validation.Valid;
import java.util.UUID;
import org.springframework.http.HttpStatus;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PatchMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequestMapping("/api/v1/tags")
public class TagController {

  private final TagService tagService;
  private final AuthenticatedUser authenticatedUser;

  public TagController(TagService tagService, AuthenticatedUser authenticatedUser) {
    this.tagService = tagService;
    this.authenticatedUser = authenticatedUser;
  }

  @GetMapping
  public TagListResponse list(@RequestParam(defaultValue = "false") boolean includeArchived) {
    return new TagListResponse(
        tagService.list(authenticatedUser.requireId(), includeArchived).stream().toList());
  }

  @PostMapping
  @ResponseStatus(HttpStatus.CREATED)
  public TagView create(@Valid @RequestBody TagRequest request) {
    return tagService.create(authenticatedUser.requireId(), request.name(), request.color());
  }

  @PatchMapping("/{id}")
  public TagView update(@PathVariable UUID id, @Valid @RequestBody TagUpdateRequest request) {
    return tagService.update(
        authenticatedUser.requireId(), id, request.name(), request.color(), request.archived());
  }

  @DeleteMapping("/{id}")
  @ResponseStatus(HttpStatus.NO_CONTENT)
  public void delete(@PathVariable UUID id) {
    tagService.delete(authenticatedUser.requireId(), id);
  }
}
