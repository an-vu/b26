import { computed, Injectable, signal } from '@angular/core';

/**
 * True while the app is still finding out who is signed in after a page load: the stored session
 * is being confirmed, or the account's profile is on its way. Pages wait for it before showing
 * visitor content, so a signed-in user does not see a signed-out page first.
 */
@Injectable({ providedIn: 'root' })
export class AccountLoadingService {
  /** Set by SiteThemeService while it confirms a stored session. */
  readonly checkingSession = signal(false);
  /** Set by UserStoreService while a profile request is in flight. */
  readonly loadingProfile = signal(false);
  readonly pending = computed(() => this.checkingSession() || this.loadingProfile());
}
