package com.b26.backend.user.api;

import com.b26.backend.user.domain.UserPreferencesService;
import com.b26.backend.user.domain.UserProfileService;
import com.b26.backend.common.config.ApiAccess;
import com.b26.backend.common.config.CurrentUser;
import com.b26.backend.user.persistence.AppUserEntity;
import static com.b26.backend.common.config.ApiAccess.Policy.*;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.validation.Valid;
import org.springframework.http.HttpStatus;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestHeader;
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PatchMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

@RestController
@ApiAccess(AUTHENTICATED)
@RequestMapping("/api/users")
public class UserPreferencesController {
  private final UserPreferencesService userPreferencesService;
  private final UserProfileService userProfileService;
  private final com.b26.backend.user.domain.AccountDeletionService accountDeletionService;

  public UserPreferencesController(
      UserPreferencesService userPreferencesService,
      UserProfileService userProfileService,
      com.b26.backend.user.domain.AccountDeletionService accountDeletionService) {
    this.userPreferencesService = userPreferencesService;
    this.userProfileService = userProfileService;
    this.accountDeletionService = accountDeletionService;
  }

  @GetMapping("/me")
  public UserProfileDto getMyProfile(
      @CurrentUser AppUserEntity user) {
    return userProfileService.getMyProfile(user);
  }

  @PatchMapping("/me")
  public UserProfileDto updateMyProfile(
      @CurrentUser AppUserEntity user,
      @Valid @RequestBody UpdateUserProfileRequest request,
      @RequestHeader(name = "Authorization", required = false) String authorizationHeader,
      HttpServletRequest servletRequest) {
    return userProfileService.updateMyProfile(user.getId(), request, authorizationHeader, sourceIp(servletRequest));
  }

  /** POST, not DELETE, so the password travels in a body every proxy forwards. */
  @PostMapping("/me/delete")
  @ResponseStatus(HttpStatus.NO_CONTENT)
  public void deleteMyAccount(
      @CurrentUser AppUserEntity user,
      @Valid @RequestBody DeleteAccountRequest request,
      HttpServletRequest servletRequest) {
    accountDeletionService.deleteAccount(user, request.currentPassword(), sourceIp(servletRequest));
  }

  private static String sourceIp(HttpServletRequest request) {
    return request.getRemoteAddr() == null ? "unknown" : request.getRemoteAddr();
  }

  @GetMapping("/me/preferences")
  public UserPreferencesDto getMyPreferences(
      @CurrentUser AppUserEntity user) {
    return userPreferencesService.getMyPreferences(user);
  }

  @PatchMapping("/me/preferences")
  public UserPreferencesDto updateMyPreferences(
      @CurrentUser AppUserEntity user,
      @Valid @RequestBody UpdateUserPreferencesRequest request) {
    return userPreferencesService.updateMyPreferences(user, request);
  }

  @GetMapping("/{username}/main-board")
  @ApiAccess(PUBLIC)
  public UserMainBoardDto getUserMainBoard(@PathVariable String username) {
    return userPreferencesService.getMainBoardByUsername(username);
  }

  @GetMapping("/me/preferences/home")
  public HomeAppearanceDto getHomeAppearance(
      @CurrentUser AppUserEntity user) {
    return userPreferencesService.getHomeAppearance(user.getId());
  }

  @PutMapping("/me/preferences/home")
  public HomeAppearanceDto updateHomeAppearance(
      @CurrentUser AppUserEntity user,
      @Valid @RequestBody HomeAppearanceDto request) {
    return userPreferencesService.updateHomeAppearance(user.getId(), request);
  }
}
