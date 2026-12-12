package com.b26.backend.auth.api;

import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Size;

public record ChangePasswordRequest(
    @Size(max = 200) String currentPassword,
    @NotBlank(message = "newPassword is required") @Size(max = 200) String newPassword) {}
