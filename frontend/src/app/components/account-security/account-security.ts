import { Component, DestroyRef, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormsModule } from '@angular/forms';
import { Router } from '@angular/router';
import { finalize } from 'rxjs';
import { AuthService } from '../../services/auth.service';
import { BoardStoreService } from '../../services/board-store.service';
import { UserStoreService } from '../../services/user-store.service';
import { getApiErrorMessage } from '../../utils/api-error.util';

/** Password change, sign out everywhere, and account deletion for the signed-in account. */
@Component({
  selector: 'app-account-security',
  standalone: true,
  imports: [FormsModule],
  templateUrl: './account-security.html',
  styles: ':host { display: block; }',
})
export class AccountSecurityComponent {
  private readonly auth = inject(AuthService);
  private readonly userStore = inject(UserStoreService);
  private readonly boardStore = inject(BoardStoreService);
  private readonly router = inject(Router);
  private readonly destroyRef = inject(DestroyRef);

  readonly profile = this.userStore.profile;
  readonly busy = signal(false);
  readonly error = signal('');
  readonly passwordChanged = signal(false);
  readonly confirmingDelete = signal(false);
  currentPassword = '';
  newPassword = '';
  deletePassword = '';

  changePassword(): void {
    if (this.busy()) return;
    if (this.newPassword.length < 8) {
      this.error.set('New password must be at least 8 characters.');
      return;
    }
    this.start();
    this.auth.changePassword(this.currentPassword, this.newPassword).pipe(this.finish()).subscribe({
      next: () => {
        this.currentPassword = '';
        this.newPassword = '';
        this.passwordChanged.set(true);
      },
      error: error => this.error.set(getApiErrorMessage(error, 'Unable to change password')),
    });
  }

  signOutEverywhere(): void {
    if (this.busy()) return;
    this.start();
    this.auth.signoutEverywhere().pipe(this.finish()).subscribe({
      next: () => this.leave('/signin'),
      error: error => this.error.set(getApiErrorMessage(error, 'Unable to sign out everywhere')),
    });
  }

  deleteAccount(): void {
    if (this.busy()) return;
    this.start();
    this.auth.deleteAccount(this.deletePassword).pipe(this.finish()).subscribe({
      next: () => this.leave('/'),
      error: error => this.error.set(getApiErrorMessage(error, 'Unable to delete account')),
    });
  }

  cancelDelete(): void {
    this.deletePassword = '';
    this.confirmingDelete.set(false);
    this.error.set('');
  }

  private start(): void {
    this.busy.set(true);
    this.error.set('');
    this.passwordChanged.set(false);
  }

  private finish<T>() {
    return (source: import('rxjs').Observable<T>) =>
      source.pipe(takeUntilDestroyed(this.destroyRef), finalize(() => this.busy.set(false)));
  }

  /** The session is gone: drop everything loaded for the account, as signing out does. */
  private leave(url: string): void {
    this.userStore.clearProfile();
    this.boardStore.clearBoards();
    void this.router.navigateByUrl(url);
  }
}
