package com.b26.backend;

import org.junit.jupiter.api.Test;
import org.springframework.http.MediaType;

import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.patch;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.put;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

class UserApiIntegrationTest extends ApiIntegrationTestSupport {

  @org.junit.jupiter.params.ParameterizedTest
  @org.junit.jupiter.params.provider.ValueSource(strings = {"kiwi", "valencia"})
  void homeAppearance_isPersistedForViewerWithoutChangingMainBoard(String family) throws Exception {
    selectDefault();
    mockMvc.perform(authJson(put(API_USERS_ME_PREFERENCES + "/home"), "{\"radiusStep\":5,\"spacingStep\":1,\"themeFamily\":\"%s\",\"theme\":\"dark\",\"backgroundColor\":\"#3185fc\",\"pattern\":\"snow\",\"patternIntensity\":\"heavy\"}".formatted(family)))
        .andExpect(status().isOk());
    mockMvc.perform(auth(get(API_USERS_ME_PREFERENCES + "/home")))
        .andExpect(status().isOk()).andExpect(jsonPath("$.radiusStep").value(5))
        .andExpect(jsonPath("$.spacingStep").value(1))
        .andExpect(jsonPath("$.themeFamily").value(family))
        .andExpect(jsonPath("$.theme").value("dark"))
        .andExpect(jsonPath("$.backgroundColor").value("#3185fc"))
        .andExpect(jsonPath("$.pattern").value("snow"))
        .andExpect(jsonPath("$.patternIntensity").value("heavy"));
    mockMvc.perform(auth(get(API_USERS_ME_PREFERENCES)))
        .andExpect(status().isOk()).andExpect(jsonPath("$.mainBoardId").value("default"));
    mockMvc.perform(get(API_USERS_ME_PREFERENCES + "/home")
            .header(AUTHORIZATION_HEADER, issueAuthTokenForUser("home-other")))
        .andExpect(status().isOk()).andExpect(jsonPath("$.radiusStep").value(2))
        .andExpect(jsonPath("$.spacingStep").value(2))
        .andExpect(jsonPath("$.themeFamily").value("berry"));
  }

  @org.junit.jupiter.params.ParameterizedTest
  @org.junit.jupiter.params.provider.CsvSource({"default,berry", "frutiger-aero,aero", "omahakase,omakase", "lofi,valencia"})
  void homeAppearance_savesLegacyThemeFamilyIdsAsCurrentIds(String legacy, String current) throws Exception {
    mockMvc.perform(authJson(put(API_USERS_ME_PREFERENCES + "/home"),
            "{\"radiusStep\":2,\"spacingStep\":2,\"themeFamily\":\"%s\"}".formatted(legacy)))
        .andExpect(status().isOk()).andExpect(jsonPath("$.themeFamily").value(current));
    mockMvc.perform(auth(get(API_USERS_ME_PREFERENCES + "/home")))
        .andExpect(status().isOk()).andExpect(jsonPath("$.themeFamily").value(current));
  }

  @Test
  void homeAppearance_rejectsSignedOutAndInvalidSizes() throws Exception {
    mockMvc.perform(get(API_USERS_ME_PREFERENCES + "/home")).andExpect(status().isUnauthorized());
    mockMvc.perform(put(API_USERS_ME_PREFERENCES + "/home").contentType(MediaType.APPLICATION_JSON)
        .content("{\"radiusStep\":2,\"spacingStep\":2}")).andExpect(status().isUnauthorized());
    for (String payload : new String[] { "{\"radiusStep\":6,\"spacingStep\":2}",
        "{\"radiusStep\":2,\"spacingStep\":0}", "{\"spacingStep\":2}",
        "{\"radiusStep\":2,\"spacingStep\":2,\"themeFamily\":\"invalid\"}",
        "{\"radiusStep\":2,\"spacingStep\":2,\"backgroundColor\":\"red\"}" }) {
      mockMvc.perform(authJson(put(API_USERS_ME_PREFERENCES + "/home"), payload))
          .andExpect(status().isBadRequest());
    }
  }

  @Test
  void getMyUserPreferences_returns200() throws Exception {
    selectDefault();
    mockMvc
        .perform(auth(get(API_USERS_ME_PREFERENCES)))
        .andExpect(status().isOk())
        .andExpect(jsonPath("$.userId").value("anvu"))
        .andExpect(jsonPath("$.username").value("anvu"))
        .andExpect(jsonPath("$.mainBoardId").isNotEmpty())
        .andExpect(jsonPath("$.mainBoardUrl").isNotEmpty());
  }

  @Test
  void getMyUserProfile_returns200() throws Exception {
    mockMvc
        .perform(auth(get(API_USERS_ME)))
        .andExpect(status().isOk())
        .andExpect(jsonPath("$.userId").value("anvu"))
        .andExpect(jsonPath("$.displayName").isNotEmpty())
        .andExpect(jsonPath("$.username").value("anvu"));
  }

  @Test
  void patchMyUserProfile_valid_returns200() throws Exception {
    String authHeader = authAnvu();
    String payload =
        """
        {
          "displayName": "An Vu",
          "username": "anvu",
          "email": "anvu@local"
        }
        """;

    mockMvc
        .perform(
            patch(API_USERS_ME)
                .header(AUTHORIZATION_HEADER, authHeader)
                .contentType(MediaType.APPLICATION_JSON)
                .content(payload))
        .andExpect(status().isOk())
        .andExpect(jsonPath("$.displayName").value("An Vu"))
        .andExpect(jsonPath("$.username").value("anvu"))
        .andExpect(jsonPath("$.email").value("anvu@local"));
  }

  @Test
  void patchMyUserProfile_invalidUsername_returns400() throws Exception {
    String authHeader = authAnvu();
    String payload =
        """
        {
          "displayName": "An Vu",
          "username": "An Vu",
          "email": "anvu@local"
        }
        """;

    mockMvc
        .perform(
            patch(API_USERS_ME)
                .header(AUTHORIZATION_HEADER, authHeader)
                .contentType(MediaType.APPLICATION_JSON)
                .content(payload))
        .andExpect(status().isBadRequest())
        .andExpect(jsonPath("$.message").value("Validation failed"));
  }

  @Test
  void patchMyUserProfile_takenUsernameIsAConflictLikeAtSignup() throws Exception {
    issueAuthTokenForUser("name-holder");
    mockMvc.perform(authJson(patch(API_USERS_ME),
            "{\"displayName\":\"An Vu\",\"username\":\"name-holder\",\"email\":\"anvu@local\"}"))
        .andExpect(status().isConflict())
        .andExpect(jsonPath("$.message").value("username already in use"));
    org.junit.jupiter.api.Assertions.assertEquals("anvu", appUserRepository.findById("anvu").orElseThrow().getUsername());
  }

  @Test
  void patchMyUserProfile_requiresAnUnusedEmail() throws Exception {
    issueAuthTokenForUser("email-owner");
    String profile = "{\"displayName\":\"An Vu\",\"username\":\"anvu\",\"email\":%s}";
    for (String blank : new String[]{"null", "\"\""}) {
      mockMvc.perform(authJson(patch(API_USERS_ME), profile.formatted(blank)))
          .andExpect(status().isBadRequest())
          .andExpect(jsonPath("$.errors[0].message").value("email is required"));
    }
    mockMvc.perform(authJson(patch(API_USERS_ME), profile.formatted("\"EMAIL-OWNER@local\"")))
        .andExpect(status().isConflict())
        .andExpect(jsonPath("$.message").value("email already in use"));
    // Changing the sign-in email needs the account password; the same email in other letter case does not.
    var anvu = appUserRepository.findById("anvu").orElseThrow();
    anvu.setPasswordHash(new org.springframework.security.crypto.bcrypt.BCryptPasswordEncoder(4).encode("admin-password-123"));
    appUserRepository.saveAndFlush(anvu);
    try {
      mockMvc.perform(authJson(patch(API_USERS_ME), profile.formatted("\"ANVU@local\""))).andExpect(status().isOk());
      String withPassword = "{\"displayName\":\"An Vu\",\"username\":\"anvu\",\"email\":%s,\"currentPassword\":%s}";
      mockMvc.perform(authJson(patch(API_USERS_ME), profile.formatted("\"An.Vu@Example.com\"")))
          .andExpect(status().isBadRequest())
          .andExpect(jsonPath("$.errors[0].field").value("currentPassword"))
          .andExpect(jsonPath("$.errors[0].message").value("Current password is incorrect"));
      mockMvc.perform(authJson(patch(API_USERS_ME), withPassword.formatted("\"An.Vu@Example.com\"", "\"wrong-password-123\"")))
          .andExpect(status().isBadRequest());
      org.junit.jupiter.api.Assertions.assertEquals("anvu@local", appUserRepository.findById("anvu").orElseThrow().getEmail());

      String elsewhere = authAnvu();
      String here = authAnvu();
      mockMvc.perform(patch(API_USERS_ME).header(AUTHORIZATION_HEADER, here).contentType(MediaType.APPLICATION_JSON)
              .content(withPassword.formatted("\"An.Vu@Example.com\"", "\"admin-password-123\"")))
          .andExpect(status().isOk())
          .andExpect(jsonPath("$.email").value("an.vu@example.com"));
      // Every other session of the account is signed out; the one that made the change stays.
      mockMvc.perform(get(API_USERS_ME).header(AUTHORIZATION_HEADER, elsewhere)).andExpect(status().isUnauthorized());
      mockMvc.perform(get(API_USERS_ME).header(AUTHORIZATION_HEADER, here)).andExpect(status().isOk());
      mockMvc.perform(patch(API_USERS_ME).header(AUTHORIZATION_HEADER, here).contentType(MediaType.APPLICATION_JSON)
              .content(withPassword.formatted("\"anvu@local\"", "\"admin-password-123\"")))
          .andExpect(status().isOk());
    } finally {
      anvu = appUserRepository.findById("anvu").orElseThrow();
      anvu.setPasswordHash(null);
      appUserRepository.saveAndFlush(anvu);
    }
  }

  @Test
  void patchMyUserPreferences_valid_returns200() throws Exception {
    String authHeader = authAnvu();
    String payload =
        """
        {
          "mainBoardId": "default"
        }
        """;

    mockMvc
        .perform(
            patch(API_USERS_ME_PREFERENCES)
                .header(AUTHORIZATION_HEADER, authHeader)
                .contentType(MediaType.APPLICATION_JSON)
                .content(payload))
        .andExpect(status().isOk())
        .andExpect(jsonPath("$.userId").value("anvu"))
        .andExpect(jsonPath("$.mainBoardId").value("default"));
  }

  @Test
  void getUserMainBoardByUsername_returns200() throws Exception {
    selectDefault();
    mockMvc
        .perform(get("/api/users/anvu/main-board"))
        .andExpect(status().isOk())
        .andExpect(jsonPath("$.userId").doesNotExist())
        .andExpect(jsonPath("$.username").value("anvu"))
        .andExpect(jsonPath("$.mainBoardId").isNotEmpty())
        .andExpect(jsonPath("$.mainBoardUrl").isNotEmpty());
  }
  private void selectDefault() throws Exception {
    mockMvc.perform(authJson(patch(API_USERS_ME_PREFERENCES), "{\"mainBoardId\":\"default\"}"))
        .andExpect(status().isOk());
  }
}
