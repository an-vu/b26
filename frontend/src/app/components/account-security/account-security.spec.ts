import { TestBed } from '@angular/core/testing';
import { signal } from '@angular/core';
import { Router } from '@angular/router';
import { Observable, of, Subject, throwError } from 'rxjs';
import { vi } from 'vitest';
import { AccountSecurityComponent } from './account-security';
import { AuthService } from '../../services/auth.service';
import { BoardStoreService } from '../../services/board-store.service';
import { UserStoreService } from '../../services/user-store.service';

describe('Account security', () => {
  function setup(profile: unknown = { userId: 'alice', displayName: 'Alice', username: 'alice', email: 'alice@example.com' }) {
    const done = (): Observable<void> => of(undefined);
    const auth = { changePassword: vi.fn(done), signoutEverywhere: vi.fn(done), deleteAccount: vi.fn(done) };
    const user = { profile: signal(profile), clearProfile: vi.fn() };
    const boards = { clearBoards: vi.fn() };
    const router = { navigateByUrl: vi.fn() };
    TestBed.configureTestingModule({ providers: [
      { provide: AuthService, useValue: auth }, { provide: UserStoreService, useValue: user },
      { provide: BoardStoreService, useValue: boards }, { provide: Router, useValue: router },
    ] });
    const fixture = TestBed.createComponent(AccountSecurityComponent);
    fixture.detectChanges();
    return { fixture, component: fixture.componentInstance, auth, user, boards, router };
  }

  it('renders nothing for visitors', () => {
    const { fixture } = setup(null);
    expect(fixture.nativeElement.textContent.trim()).toBe('');
  });

  it('changes the password with the current one and stays signed in', () => {
    const { fixture, component, auth, user, router } = setup();
    component.currentPassword = 'old-password-123';
    component.newPassword = 'short';
    component.changePassword();
    expect(auth.changePassword).not.toHaveBeenCalled();
    expect(component.error()).toContain('at least 8 characters');
    component.newPassword = 'new-password-456';
    component.changePassword();
    expect(auth.changePassword).toHaveBeenCalledWith('old-password-123', 'new-password-456');
    expect(component.passwordChanged()).toBe(true);
    expect(component.currentPassword).toBe('');
    expect(component.newPassword).toBe('');
    expect(component.error()).toBe('');
    expect(user.clearProfile).not.toHaveBeenCalled();
    expect(router.navigateByUrl).not.toHaveBeenCalled();
    fixture.detectChanges();
    expect(fixture.nativeElement.querySelector('.settings-saved-indicator')).not.toBeNull();
  });

  it('shows the server reason when the current password is wrong and ignores repeat presses while busy', () => {
    const { fixture, component, auth } = setup();
    const response = new Subject<void>();
    auth.changePassword.mockReturnValue(response);
    component.newPassword = 'new-password-456';
    component.changePassword();
    component.changePassword();
    expect(auth.changePassword).toHaveBeenCalledTimes(1);
    response.error({ error: { message: 'Validation failed', errors: [{ field: 'currentPassword', message: 'Current password is incorrect' }] } });
    expect(component.busy()).toBe(false);
    expect(component.passwordChanged()).toBe(false);
    fixture.detectChanges();
    expect(fixture.nativeElement.querySelector('[role="alert"]').textContent).toContain('Current password is incorrect');
  });

  it('signs out everywhere and clears the account from the page', () => {
    const { component, auth, user, boards, router } = setup();
    component.signOutEverywhere();
    expect(auth.signoutEverywhere).toHaveBeenCalled();
    expect(user.clearProfile).toHaveBeenCalled();
    expect(boards.clearBoards).toHaveBeenCalled();
    expect(router.navigateByUrl).toHaveBeenCalledWith('/signin');
  });

  it('deletes the account only after a confirmation step with the password', () => {
    const { fixture, component, auth, user, router } = setup();
    const text = () => fixture.nativeElement.textContent as string;
    expect(text()).not.toContain('cannot be undone');
    component.confirmingDelete.set(true);
    fixture.detectChanges();
    expect(text()).toContain('cannot be undone');
    auth.deleteAccount.mockReturnValueOnce(throwError(() => ({ error: { message: 'Validation failed', errors: [{ message: 'Current password is incorrect' }] } })));
    component.deletePassword = 'wrong';
    component.deleteAccount();
    expect(component.error()).toContain('Current password is incorrect');
    expect(user.clearProfile).not.toHaveBeenCalled();
    component.deletePassword = 'right-password-123';
    component.deleteAccount();
    expect(auth.deleteAccount).toHaveBeenLastCalledWith('right-password-123');
    expect(user.clearProfile).toHaveBeenCalled();
    expect(router.navigateByUrl).toHaveBeenCalledWith('/');
    component.cancelDelete();
    expect(component.deletePassword).toBe('');
  });
});
