package com.b26.backend.board.api;

import com.b26.backend.widget.api.UpsertWidgetWithIdRequest;
import jakarta.validation.Valid;
import jakarta.validation.constraints.*;
import java.util.List;

public record SaveBoardEditRequest(
    @NotNull @Min(0) Long version,
    @NotBlank(message = "Name is required") @Size(max = 255) String name,
    /** The bio; may be empty. */
    @NotNull(message = "Bio is required") @Size(max = 255) String headline,
    @NotNull @Size(max = 100, message = "A board can hold at most 100 widgets")
    List<@NotNull @Valid UpsertWidgetWithIdRequest> widgets,
    @Size(max = 2048) @Pattern(regexp = "(?i)^(https?://[^\\s]+)?$", message = "Website must be an http or https URL") String website,
    @Size(max = 255) @Pattern(regexp = "(?s).*\\S.*", message = "Name is required") String ownerDisplayName) {}
