package com.b26.backend;

import java.util.UUID;
import org.junit.jupiter.api.Test;
import org.springframework.http.MediaType;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.*;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.*;

class AuthApiIntegrationTest extends ApiIntegrationTestSupport {
  @Test
  void signupCreatesAnOwnedPrivateBoardAndUsableSession() throws Exception {
    String email = "new-" + UUID.randomUUID() + "@example.com";
    var result = mockMvc.perform(post("/api/auth/signup")
        .contentType(MediaType.APPLICATION_JSON)
        .content(objectMapper.writeValueAsString(java.util.Map.of(
            "email", email, "password", "test-password-123", "displayName", "New Member"))))
        .andExpect(status().isCreated()).andReturn();
    var session = objectMapper.readTree(result.getResponse().getContentAsString());
    String token = "Bearer " + session.get("accessToken").asText();
    String userId = session.get("user").get("id").asText();
    String username = session.get("user").get("username").asText();
    var boards = boardRepository.findByOwnerUserIdOrderByUpdatedAtDescBoardNameAsc(userId);
    assertEquals(1, boards.size());
    var board = boards.get(0);
    assertEquals("New Member", board.getName());
    assertEquals("private", board.getVisibility());
    assertFalse(board.getBoardUrl().isBlank());
    mockMvc.perform(get(API_USERS_ME_PREFERENCES).header(AUTHORIZATION_HEADER, token))
        .andExpect(status().isOk()).andExpect(jsonPath("$.mainBoardId").value(""));
    mockMvc.perform(get("/api/users/" + username + "/main-board"))
        .andExpect(status().isOk()).andExpect(jsonPath("$.mainBoardUrl").value(""));
    mockMvc.perform(get(API_BOARD + "/" + board.getBoardUrl() + "/permissions")
        .header(AUTHORIZATION_HEADER, token))
        .andExpect(status().isOk()).andExpect(jsonPath("$.canEdit").value(true));
    mockMvc.perform(patch(API_BOARD + "/" + board.getBoardUrl() + "/identity")
        .header(AUTHORIZATION_HEADER, token).contentType(MediaType.APPLICATION_JSON)
        .content("{\"boardName\":\"My first board\",\"boardUrl\":\"" + board.getBoardUrl() + "\"}"))
        .andExpect(status().isOk());
    mockMvc.perform(post("/api/auth/signin").contentType(MediaType.APPLICATION_JSON)
        .content(objectMapper.writeValueAsString(java.util.Map.of("email", email, "password", "test-password-123"))))
        .andExpect(status().isOk());
    assertEquals(1, boardRepository.findByOwnerUserIdOrderByUpdatedAtDescBoardNameAsc(userId).size());
  }

  @Test
  void reservedUsernameIsRejectedWithoutCreatingAnAccount() throws Exception {
    String email = "reserved-" + UUID.randomUUID() + "@example.com";
    mockMvc.perform(post("/api/auth/signup").contentType(MediaType.APPLICATION_JSON)
        .content(objectMapper.writeValueAsString(java.util.Map.of(
            "email", email, "password", "test-password-123", "username", "settings"))))
        .andExpect(status().isBadRequest());
    assertFalse(appUserRepository.existsByEmailIgnoreCase(email));
  }

  @Test
  void signinResponsesDoNotRevealWhetherAnEmailIsRegistered() throws Exception {
    String known = signup();
    String unknown = "unknown-" + UUID.randomUUID() + "@example.com";
    for (String email : new String[]{known, unknown}) {
      mockMvc.perform(signin(email, "short")).andExpect(status().isBadRequest())
          .andExpect(jsonPath("$.errors[0].message").value("password must be between 8 and 72 characters"));
      mockMvc.perform(signin(email, null)).andExpect(status().isBadRequest())
          .andExpect(jsonPath("$.errors[0].message").value("password is required"));
      mockMvc.perform(signin(email, "wrong-password-123")).andExpect(status().isUnauthorized())
          .andExpect(jsonPath("$.message").value("Invalid email or password"));
    }
  }

  @Test
  void repeatedFailedSigninsAreThrottledPerEmail() throws Exception {
    String email = signup();
    for (int i = 0; i < 5; i++) {
      mockMvc.perform(signin(email, "wrong-password-123")).andExpect(status().isUnauthorized());
    }
    mockMvc.perform(signin(email, "test-password-123")).andExpect(status().isTooManyRequests())
        .andExpect(jsonPath("$.message").value("Too many sign-in attempts. Try again later."));
    // Other accounts from a different address are unaffected.
    String other = signup();
    mockMvc.perform(signin(other, "test-password-123").with(request -> {
      request.setRemoteAddr("198.51.100.20");
      return request;
    })).andExpect(status().isOk());
  }

  @Test
  void passwordsLongerThanBcryptReadsAreRefusedInsteadOfCrashing() throws Exception {
    // 30 three-byte characters: under 72 characters, over 72 bytes.
    String tooManyBytes = "\u4e2d".repeat(30);
    String email = "bytes-" + UUID.randomUUID() + "@example.com";
    mockMvc.perform(post("/api/auth/signup").contentType(MediaType.APPLICATION_JSON)
        .content(objectMapper.writeValueAsString(java.util.Map.of("email", email, "password", tooManyBytes))))
        .andExpect(status().isBadRequest())
        .andExpect(jsonPath("$.errors[0].field").value("password"));
    assertFalse(appUserRepository.findByEmailIgnoreCase(email).isPresent());
    mockMvc.perform(signin(signup(), tooManyBytes)).andExpect(status().isBadRequest());
    // 24 three-byte characters are exactly 72 bytes and work end to end.
    String atLimit = "\u4e2d".repeat(24);
    mockMvc.perform(post("/api/auth/signup").contentType(MediaType.APPLICATION_JSON)
        .content(objectMapper.writeValueAsString(java.util.Map.of("email", email, "password", atLimit))))
        .andExpect(status().isCreated());
    mockMvc.perform(signin(email, atLimit)).andExpect(status().isOk());
  }

  @Test
  void wrongGuessesFromAnotherAddressDoNotLockTheOwnerOut() throws Exception {
    String email = signup();
    for (int i = 0; i < 6; i++) {
      mockMvc.perform(signin(email, "wrong-password-123").with(request -> {
        request.setRemoteAddr("198.51.100.66");
        return request;
      })).andExpect(i < 5 ? status().isUnauthorized() : status().isTooManyRequests());
    }
    mockMvc.perform(signin(email, "test-password-123")).andExpect(status().isOk());
  }

  @Test
  void signupAttemptsAreLimitedPerAddress() throws Exception {
    for (int i = 0; i < 11; i++) {
      String body = objectMapper.writeValueAsString(java.util.Map.of(
          "email", "flood-" + UUID.randomUUID() + "@example.com", "password", "test-password-123"));
      mockMvc.perform(post("/api/auth/signup").contentType(MediaType.APPLICATION_JSON).content(body)
          .with(request -> { request.setRemoteAddr("198.51.100.77"); return request; }))
          .andExpect(i < 10 ? status().isCreated() : status().isTooManyRequests());
    }
    // Other addresses are unaffected.
    signup();
  }

  @Test
  void passwordChangeNeedsTheCurrentPasswordAndSignsOutOtherSessions() throws Exception {
    String email = signup();
    String here = session(email, "test-password-123");
    String elsewhere = session(email, "test-password-123");
    String change = "{\"currentPassword\":%s,\"newPassword\":%s}";
    mockMvc.perform(post("/api/auth/password").contentType(MediaType.APPLICATION_JSON)
        .content(change.formatted("\"test-password-123\"", "\"new-password-456\""))).andExpect(status().isUnauthorized());
    mockMvc.perform(post("/api/auth/password").header(AUTHORIZATION_HEADER, here).contentType(MediaType.APPLICATION_JSON)
        .content(change.formatted("\"wrong-password-123\"", "\"new-password-456\""))).andExpect(status().isBadRequest())
        .andExpect(jsonPath("$.errors[0].message").value("Current password is incorrect"));
    // Too short, and 25 three-byte characters: over bcrypt's 72 bytes although under 72 characters.
    for (String weak : new String[]{"short", "\u4e2d".repeat(25)}) {
      mockMvc.perform(post("/api/auth/password").header(AUTHORIZATION_HEADER, here).contentType(MediaType.APPLICATION_JSON)
          .content(objectMapper.writeValueAsString(java.util.Map.of("currentPassword", "test-password-123", "newPassword", weak))))
          .andExpect(status().isBadRequest())
          .andExpect(jsonPath("$.errors[0].field").value("newPassword"));
    }
    mockMvc.perform(get("/api/auth/me").header(AUTHORIZATION_HEADER, elsewhere)).andExpect(status().isOk());

    mockMvc.perform(post("/api/auth/password").header(AUTHORIZATION_HEADER, here).contentType(MediaType.APPLICATION_JSON)
        .content(change.formatted("\"test-password-123\"", "\"new-password-456\""))).andExpect(status().isNoContent());
    mockMvc.perform(get("/api/auth/me").header(AUTHORIZATION_HEADER, here)).andExpect(status().isOk());
    mockMvc.perform(get("/api/auth/me").header(AUTHORIZATION_HEADER, elsewhere)).andExpect(status().isUnauthorized());
    mockMvc.perform(signin(email, "test-password-123")).andExpect(status().isUnauthorized());
    mockMvc.perform(signin(email, "new-password-456")).andExpect(status().isOk());
  }

  @Test
  void signOutEverywhereEndsEverySessionOfTheAccountOnly() throws Exception {
    String email = signup();
    String here = session(email, "test-password-123");
    String elsewhere = session(email, "test-password-123");
    String someoneElse = session(signup(), "test-password-123");
    mockMvc.perform(post("/api/auth/signout-all")).andExpect(status().isUnauthorized());
    mockMvc.perform(post("/api/auth/signout-all").header(AUTHORIZATION_HEADER, here)).andExpect(status().isNoContent());
    mockMvc.perform(get("/api/auth/me").header(AUTHORIZATION_HEADER, here)).andExpect(status().isUnauthorized());
    mockMvc.perform(get("/api/auth/me").header(AUTHORIZATION_HEADER, elsewhere)).andExpect(status().isUnauthorized());
    mockMvc.perform(get("/api/auth/me").header(AUTHORIZATION_HEADER, someoneElse)).andExpect(status().isOk());
  }

  @Test
  void deletingAnAccountNeedsThePasswordAndRemovesEverythingItOwns() throws Exception {
    String email = signup();
    String token = session(email, "test-password-123");
    String bystander = session(signup(), "test-password-123");
    String userId = appUserRepository.findByEmailIgnoreCase(email).orElseThrow().getId();
    mockMvc.perform(post(API_BOARD).header(AUTHORIZATION_HEADER, token)).andExpect(status().isCreated());
    var boards = boardRepository.findByOwnerUserIdOrderByUpdatedAtDescBoardNameAsc(userId);
    assertEquals(2, boards.size());
    String boardId = boards.get(0).getId();
    createLink(boardId);
    mockMvc.perform(post("/api/insights/view").header(AUTHORIZATION_HEADER, token).contentType(MediaType.APPLICATION_JSON)
        .content("{\"boardId\":\"" + boardId + "\",\"source\":\"direct\"}")).andExpect(status().isNoContent());
    assertEquals(1, viewEventRepository.count());
    long boardsBefore = boardRepository.count(), usersBefore = appUserRepository.count();

    mockMvc.perform(post("/api/users/me/delete").contentType(MediaType.APPLICATION_JSON).content("{}"))
        .andExpect(status().isUnauthorized());
    for (String wrong : new String[]{"{}", "{\"currentPassword\":\"wrong-password-123\"}"}) {
      mockMvc.perform(post("/api/users/me/delete").header(AUTHORIZATION_HEADER, token)
          .contentType(MediaType.APPLICATION_JSON).content(wrong)).andExpect(status().isBadRequest())
          .andExpect(jsonPath("$.errors[0].message").value("Current password is incorrect"));
    }
    assertEquals(usersBefore, appUserRepository.count());

    mockMvc.perform(post("/api/users/me/delete").header(AUTHORIZATION_HEADER, token)
        .contentType(MediaType.APPLICATION_JSON).content("{\"currentPassword\":\"test-password-123\"}"))
        .andExpect(status().isNoContent());
    assertFalse(appUserRepository.findById(userId).isPresent());
    assertEquals(usersBefore - 1, appUserRepository.count());
    assertEquals(boardsBefore - 2, boardRepository.count());
    assertEquals(0, boardRepository.findByOwnerUserIdOrderByUpdatedAtDescBoardNameAsc(userId).size());
    assertEquals(0, widgetRepository.findAll().stream().filter(widget -> widget.getBoard().getId().equals(boardId)).count());
    assertEquals(0, viewEventRepository.count());
    assertEquals(0, authSessionRepository.findAll().stream().filter(s -> s.getUserId().equals(userId)).count());
    mockMvc.perform(get("/api/auth/me").header(AUTHORIZATION_HEADER, token)).andExpect(status().isUnauthorized());
    mockMvc.perform(signin(email, "test-password-123")).andExpect(status().isUnauthorized());
    // Nobody else is touched.
    mockMvc.perform(get("/api/auth/me").header(AUTHORIZATION_HEADER, bystander)).andExpect(status().isOk());
    mockMvc.perform(get(API_BOARD_DEFAULT)).andExpect(status().isOk());
  }

  @Test
  void theLastAdminAccountCannotBeDeleted() throws Exception {
    var anvu = appUserRepository.findById("anvu").orElseThrow();
    anvu.setPasswordHash(new org.springframework.security.crypto.bcrypt.BCryptPasswordEncoder(4).encode("admin-password-123"));
    appUserRepository.saveAndFlush(anvu);
    try {
      assertEquals(1, appUserRepository.countByRole("ADMIN"));
      mockMvc.perform(authJson(post("/api/users/me/delete"), "{\"currentPassword\":\"admin-password-123\"}"))
          .andExpect(status().isBadRequest())
          .andExpect(jsonPath("$.errors[0].message").value("The last admin account cannot be deleted."));
      assertEquals(true, appUserRepository.findById("anvu").isPresent());
    } finally {
      anvu = appUserRepository.findById("anvu").orElseThrow();
      anvu.setPasswordHash(null);
      appUserRepository.saveAndFlush(anvu);
    }
  }

  private String session(String email, String password) throws Exception {
    var result = mockMvc.perform(signin(email, password)).andExpect(status().isOk()).andReturn();
    return "Bearer " + objectMapper.readTree(result.getResponse().getContentAsString()).get("accessToken").asText();
  }

  @Test
  void repeatedFailedSigninsAreThrottledPerAddress() throws Exception {
    String email = signup();
    for (int i = 0; i < 20; i++) {
      mockMvc.perform(signin("probe-" + i + "@example.com", "wrong-password-123")).andExpect(status().isUnauthorized());
    }
    mockMvc.perform(signin(email, "test-password-123")).andExpect(status().isTooManyRequests());
  }

  @org.springframework.beans.factory.annotation.Autowired
  com.b26.backend.auth.domain.AuthService authService;

  @Test
  void scheduledPurgeRemovesOnlyExpiredAndRevokedSessions() throws Exception {
    issueAuthTokenForUser("purge-user");
    issueAuthTokenForUser("purge-user");
    var sessions = authSessionRepository.findAll().stream()
        .filter(session -> session.getUserId().equals("purge-user")).toList();
    sessions.get(0).setExpiresAt(java.time.Instant.now().minusSeconds(1));
    sessions.get(1).setRevokedAt(java.time.Instant.now());
    authSessionRepository.saveAllAndFlush(sessions);
    String active = issueAuthTokenForUser("purge-user");
    authService.purgeInactiveSessions();
    assertEquals(1, authSessionRepository.findAll().stream()
        .filter(session -> session.getUserId().equals("purge-user")).count());
    mockMvc.perform(get("/api/auth/me").header(AUTHORIZATION_HEADER, active)).andExpect(status().isOk());
  }

  private String signup() throws Exception {
    String email = "signin-" + UUID.randomUUID() + "@example.com";
    mockMvc.perform(post("/api/auth/signup").contentType(MediaType.APPLICATION_JSON)
        .content(objectMapper.writeValueAsString(java.util.Map.of("email", email, "password", "test-password-123"))))
        .andExpect(status().isCreated());
    return email;
  }

  private org.springframework.test.web.servlet.request.MockHttpServletRequestBuilder signin(String email, String password)
      throws Exception {
    var body = new java.util.HashMap<String, String>();
    body.put("email", email);
    if (password != null) body.put("password", password);
    return post("/api/auth/signin").contentType(MediaType.APPLICATION_JSON).content(objectMapper.writeValueAsString(body));
  }

  @Test
  void derivedUsernameAvoidsSystemRoutes() throws Exception {
    mockMvc.perform(post("/api/auth/signup").contentType(MediaType.APPLICATION_JSON)
        .content("{\"email\":\"signin@example.com\",\"password\":\"test-password-123\"}"))
        .andExpect(status().isCreated())
        .andExpect(jsonPath("$.user.username").value(org.hamcrest.Matchers.startsWith("signin-user")));
  }
}
