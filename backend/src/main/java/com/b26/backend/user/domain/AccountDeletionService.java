package com.b26.backend.user.domain;

import com.b26.backend.auth.domain.AuthService;
import com.b26.backend.board.persistence.BoardEntity;
import com.b26.backend.board.persistence.BoardRepository;
import com.b26.backend.common.api.AuthException;
import com.b26.backend.common.api.BadRequestException;
import com.b26.backend.insights.persistence.ClickEventRepository;
import com.b26.backend.insights.persistence.ViewEventRepository;
import com.b26.backend.user.persistence.AppUserEntity;
import com.b26.backend.user.persistence.AppUserRepository;
import java.util.List;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

/** Removes an account with everything it owns: boards, their widgets and events, preferences and sessions. */
@Service
public class AccountDeletionService {
  private final AppUserRepository appUserRepository;
  private final BoardRepository boardRepository;
  private final ClickEventRepository clickEventRepository;
  private final ViewEventRepository viewEventRepository;
  private final AuthService authService;

  public AccountDeletionService(AppUserRepository appUserRepository, BoardRepository boardRepository,
      ClickEventRepository clickEventRepository, ViewEventRepository viewEventRepository, AuthService authService) {
    this.appUserRepository = appUserRepository;
    this.boardRepository = boardRepository;
    this.clickEventRepository = clickEventRepository;
    this.viewEventRepository = viewEventRepository;
    this.authService = authService;
  }

  @Transactional
  public void deleteAccount(AppUserEntity sessionUser, String currentPassword, String sourceIp) {
    AppUserEntity user = appUserRepository.lockById(sessionUser.getId())
        .orElseThrow(() -> AuthException.unauthorized("Session user no longer exists"));
    authService.requireCurrentPassword(user, currentPassword, sourceIp);
    if ("ADMIN".equals(user.getRole()) && appUserRepository.countByRole("ADMIN") <= 1) {
      throw new BadRequestException("account", "The last admin account cannot be deleted.");
    }

    List<BoardEntity> boards = boardRepository.findByOwnerUserIdOrderByUpdatedAtDescBoardNameAsc(user.getId());
    List<String> boardIds = boards.stream().map(BoardEntity::getId).toList();
    if (!boardIds.isEmpty()) {
      clickEventRepository.deleteByBoardIdIn(boardIds);
      viewEventRepository.deleteByBoardIdIn(boardIds);
    }
    // Widgets go with their boards, and preferences and sessions go with the user, by database cascade.
    boardRepository.deleteAll(boards);
    boardRepository.flush();
    appUserRepository.delete(user);
    appUserRepository.flush();
  }
}
