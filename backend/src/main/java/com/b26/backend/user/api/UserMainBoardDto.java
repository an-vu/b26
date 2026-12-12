package com.b26.backend.user.api;
/** Public lookup: carries no internal user id. */
public record UserMainBoardDto(String username, String mainBoardId, String mainBoardUrl, String displayName) {}
