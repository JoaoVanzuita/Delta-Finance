package com.deltafinance.categories.tags.api;

import com.deltafinance.categories.tags.application.TagView;
import java.util.List;

public record TagListResponse(List<TagView> tags) {}
