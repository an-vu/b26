package com.b26.backend.user.api;

import jakarta.validation.constraints.Size;

public record DeleteAccountRequest(@Size(max = 200) String currentPassword) {}
