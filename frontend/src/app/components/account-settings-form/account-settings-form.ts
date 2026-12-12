import { boardRoute } from '../../models/board-route';
import { Component, DestroyRef, computed, effect, inject, input, signal, untracked } from '@angular/core';
import { Router, RouterLink } from '@angular/router';
import { AuthService } from '../../services/auth.service';
import { getApiErrorMessage } from '../../utils/api-error.util';
import { FormsModule } from '@angular/forms';
import { of, Subject, timer } from 'rxjs';
import { catchError, finalize, map, switchMap, takeUntil } from 'rxjs/operators';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import type { Widget } from '../../models/widget';
import { BoardStoreService } from '../../services/board-store.service';
import { BoardService } from '../../services/board.service';
import { UserStoreService } from '../../services/user-store.service';
import { AccountLoadingService } from '../../services/account-loading.service';
import type { UpdateUserProfileRequest, UserProfile } from '../../models/board';

type UserSettingsState = {
  displayName: string;
  username: string;
  email: string;
  profileSavedField: 'displayName' | 'username' | 'email' | null;
  /** Typed to confirm an email change; never stored. */
  emailPassword: string;
  emailSaving: boolean;
  mainBoardId: string;
  saved: boolean;
  errorMessage: string;
  isHydrating: boolean;
};

@Component({
  selector: 'app-account-settings-form',
  standalone: true,
  imports: [FormsModule, RouterLink],
  templateUrl: './account-settings-form.html',
  styleUrl: './account-settings-form.css',
})
export class AccountSettingsFormComponent {
  readonly showMainBoard = input(true);
  readonly boardRoute = boardRoute;
  readonly widget = input<Widget>();

  private readonly destroyRef = inject(DestroyRef);
  private readonly boardStore = inject(BoardStoreService);
  private readonly boardService = inject(BoardService);
  private readonly userStore = inject(UserStoreService);
  private readonly authService = inject(AuthService);
  private readonly router = inject(Router);
  /** While a stored session is still being confirmed, the sign-in prompt would be wrong. */
  readonly restoring = inject(AccountLoadingService).pending;
  isSigningOut = false;
  private readonly state = signal<UserSettingsState>(this.emptyState());
  private readonly accountReset$ = new Subject<void>();
  private accountId: string | null = null;

  private emptyState(): UserSettingsState {
    return {
      displayName: '',
      username: '',
      email: '',
      profileSavedField: null,
      emailPassword: '',
      emailSaving: false,
      mainBoardId: '',
      saved: false,
      errorMessage: '',
      isHydrating: false,
    };
  }
  private readonly saveRequests$ = new Subject<string>();
  private readonly saveProfileRequests$ = new Subject<void>();
  private lastEditedProfileField: 'displayName' | 'username' | 'email' | null = null;
  /** True from a keystroke until a save has answered for exactly what the fields now hold. */
  private profileEditPending = false;
  /** SiteThemeService loads the profile, preferences and boards whenever the account changes. */
  readonly vm = computed(() => {
    const state = this.state(), profile = this.userStore.profile();
    // The email is the sign-in name, so a different one waits for the password instead of autosaving.
    const emailChanged = !!profile && state.email.trim().toLowerCase() !== (profile.email ?? '').trim().toLowerCase();
    return { boards: this.boardStore.boards(), ...state, profile, emailChanged };
  });

  constructor() {
    effect(() => {
      const profile = this.userStore.profile();
      untracked(() => this.hydrate(profile));
    });
    effect(() => {
      const mainBoardId = this.userStore.mainBoardId();
      untracked(() => this.state.update(state => ({ ...state, mainBoardId: this.accountId ? mainBoardId : '' })));
    });

    this.saveRequests$
      .pipe(
        switchMap((mainBoardId) =>
          this.boardService.updateMyPreferences({ mainBoardId }).pipe(
            takeUntil(this.accountReset$),
            map((preferences) => ({ ok: true as const, preferences })),
            catchError((error) => of({ ok: false as const, error }))
          )
        ),
        takeUntilDestroyed(this.destroyRef)
      )
      .subscribe((result) => {
        if (!result.ok) {
          this.state.update(current => ({
            ...current,
            saved: false,
            profileSavedField: null,
            errorMessage: getApiErrorMessage(result.error, 'Unable to save main board'),
          }));
          return;
        }

        this.state.update(current => ({
          ...current,
          profileSavedField: null,
          mainBoardId: result.preferences.mainBoardId,
          saved: true,
          errorMessage: '',
          isHydrating: false,
        }));

        this.userStore.setMainBoardId(result.preferences.mainBoardId);
        this.boardStore.refreshBoards();
        timer(1200)
          .pipe(takeUntil(this.accountReset$), takeUntilDestroyed(this.destroyRef))
          .subscribe(() => {
            if (this.state().saved) this.state.update(current => ({ ...current, saved: false }));
          });
      });

    this.saveProfileRequests$
      .pipe(
        // Keep the request stream alive, but discard a queued edit when its account changes.
        switchMap(() => timer(600).pipe(takeUntil(this.accountReset$))),
        map(() => {
          const { displayName, username } = this.state();
          // Autosave never changes the email: it sends the saved one back.
          const email = this.userStore.profile()?.email ?? '';
          return {
            typed: { displayName, username },
            payload: {
              displayName: displayName.trim(),
              username: username.trim(),
              email: email.trim(),
            } satisfies UpdateUserProfileRequest,
          };
        }),
        switchMap(({ typed, payload }) => {
          const missing = !payload.displayName || !payload.username
            ? 'displayName and username are required' : !payload.email ? 'Email is required' : '';
          if (missing) {
            return of({ ok: false as const, error: { error: { message: missing } } });
          }
          return this.userStore.updateMyProfile(payload).pipe(
            takeUntil(this.accountReset$),
            map((profile) => ({ ok: true as const, profile, sent: typed })),
            catchError((error) => of({ ok: false as const, error }))
          );
        }),
        takeUntilDestroyed(this.destroyRef)
      )
      .subscribe((result) => {
        if (!result.ok) {
          this.state.update(current => ({
            ...current,
            profileSavedField: null,
            errorMessage: getApiErrorMessage(result.error, 'Unable to save profile'),
          }));
          return;
        }

        this.boardStore.refreshBoards();
        // A field edited again while this save was in flight keeps what the user typed; its own
        // save is already queued. Only untouched fields take the server's normalized value.
        const { sent, profile } = result;
        const typed = this.state();
        const untouched = (field: 'displayName' | 'username') => typed[field] === sent[field];
        const settled = untouched('displayName') && untouched('username');
        // An email draft waiting for its password also has to survive the profile being republished.
        this.profileEditPending = !settled || this.vm().emailChanged;
        this.state.update(current => ({
          ...current,
          displayName: untouched('displayName') ? profile.displayName : current.displayName,
          username: untouched('username') ? profile.username : current.username,
          profileSavedField: settled ? this.lastEditedProfileField : null,
          errorMessage: '',
          isHydrating: false,
        }));

        timer(1200)
          .pipe(takeUntil(this.accountReset$), takeUntilDestroyed(this.destroyRef))
          .subscribe(() => {
            if (this.state().profileSavedField) this.state.update(current => ({ ...current, profileSavedField: null }));
          });
      });
  }

  private hydrate(profile: UserProfile | null) {
    const id = profile?.userId ?? null;
    const changed = id !== this.accountId;
    if (changed || !profile) {
      this.accountReset$.next();
      this.accountId = id;
      this.lastEditedProfileField = null;
      this.profileEditPending = false;
      this.state.set(this.emptyState());
    }
    if (!profile) return;
    // The store also republishes the profile after each save; never let that replace newer typing.
    if (this.profileEditPending) return;
    this.state.update(current => ({
      ...current,
      displayName: profile.displayName,
      username: profile.username,
      email: profile.email ?? '',
      isHydrating: false,
    }));
    if (changed) this.userStore.refreshMyPreferences();
  }

  signOut(): void {
    if (this.isSigningOut) return;
    this.isSigningOut = true;
    this.state.update(current => ({ ...current, errorMessage: '' }));
    this.authService.signout().pipe(
      takeUntilDestroyed(this.destroyRef), finalize(() => { this.isSigningOut = false; })
    ).subscribe({
      next: () => {
        this.isSigningOut = false;
        this.userStore.clearProfile();
        this.boardStore.clearBoards();
        void this.router.navigateByUrl('/signin');
      },
      error: (error) => {
        this.isSigningOut = false;
        this.state.update(current => ({
          ...current,
          errorMessage: getApiErrorMessage(error, 'Unable to sign out. Please try again.'),
        }));
      },
    });
  }

  onMainBoardChanged(mainBoardId: string) {
    if (!this.accountId) return;
    const current = this.state();
    this.state.set({ ...current, mainBoardId, saved: false, errorMessage: '' });

    if (current.isHydrating) {
      return;
    }
    this.saveRequests$.next(mainBoardId);
  }

  onProfileFieldChanged(field: 'displayName' | 'username' | 'email', value: string) {
    if (!this.accountId) return;
    this.profileEditPending = true;
    const current = this.state();
    this.state.set({
      ...current,
      [field]: value,
      profileSavedField: null,
      errorMessage: '',
    });
    // A new email is saved by confirmEmailChange, with the password.
    if (field === 'email') return;
    this.lastEditedProfileField = field;
    if (current.isHydrating) {
      return;
    }
    this.saveProfileRequests$.next();
  }

  onEmailPasswordChanged(emailPassword: string) {
    this.state.update(current => ({ ...current, emailPassword, errorMessage: '' }));
  }

  confirmEmailChange(): void {
    const profile = this.userStore.profile();
    const { email, emailPassword, emailSaving } = this.state();
    if (!profile || emailSaving || !this.vm().emailChanged) return;
    if (!email.trim()) {
      this.state.update(current => ({ ...current, errorMessage: 'Email is required' }));
      return;
    }
    this.state.update(current => ({ ...current, emailSaving: true, errorMessage: '' }));
    // Only the email changes here; name and username keep autosaving on their own.
    this.userStore.updateMyProfile({
      displayName: profile.displayName, username: profile.username, email: email.trim(), currentPassword: emailPassword,
    }).pipe(takeUntil(this.accountReset$), takeUntilDestroyed(this.destroyRef)).subscribe({
      next: saved => {
        const typed = this.state();
        this.profileEditPending = typed.displayName !== saved.displayName || typed.username !== saved.username;
        this.state.update(current => ({
          ...current, email: saved.email ?? '', emailPassword: '', emailSaving: false, profileSavedField: 'email', errorMessage: '',
        }));
        timer(1200).pipe(takeUntil(this.accountReset$), takeUntilDestroyed(this.destroyRef)).subscribe(() => {
          if (this.state().profileSavedField) this.state.update(current => ({ ...current, profileSavedField: null }));
        });
      },
      error: error => this.state.update(current => ({
        ...current, emailSaving: false, errorMessage: getApiErrorMessage(error, 'Unable to change email'),
      })),
    });
  }

  cancelEmailChange(): void {
    const typed = this.state(), profile = this.userStore.profile();
    this.profileEditPending = !!profile && (typed.displayName !== profile.displayName || typed.username !== profile.username);
    this.state.update(current => ({ ...current, email: profile?.email ?? '', emailPassword: '', errorMessage: '' }));
  }
}
