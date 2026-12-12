package com.b26.backend.insights.api;

import jakarta.validation.constraints.NotBlank;

public record RecordViewRequest(
    @NotBlank(message = "boardId is required") String boardId,
    @jakarta.validation.constraints.Size(max = 255, message = "source must be at most 255 characters") String source) {}
