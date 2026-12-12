import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { of, Subject, throwError } from 'rxjs';
import { vi } from 'vitest';
import { BoardLibraryComponent } from './board-library';
import { BoardService } from '../../services/board.service';
import { BoardStoreService } from '../../services/board-store.service';
import { UserStoreService } from '../../services/user-store.service';
import { AccountLoadingService } from '../../services/account-loading.service';
import { AuthService } from '../../services/auth.service';
import { BehaviorSubject } from 'rxjs';
import type { AuthUser } from '../../models/auth';
import { Board, UserProfile } from '../../models/board';

const board: Board = { id: 'a', boardUrl: 'first', boardName: 'First', name: '', headline: '', version: 3, visibility: 'private' };
function setup(mainId = '', initialProfile: UserProfile | null = {userId: 'alice', username: 'alice', displayName: 'Alice', email: null}) {
  const profile = signal<UserProfile | null>(initialProfile);
  const sessionUser = new BehaviorSubject<AuthUser | null>(null);
  const service = {
    getMyBoards: vi.fn(() => of([board])), getMyPreferences: vi.fn(() => of({mainBoardId: mainId})), getHomeAppearance: vi.fn(() => of(null)),
    updateBoardVisibility: vi.fn(() => of({...board, visibility: 'public'})),
    updateMyPreferences: vi.fn(() => of({mainBoardId: 'a'})),
  };
  TestBed.configureTestingModule({providers: [
    {provide: BoardService, useValue: service}, provideRouter([]),
    {provide: BoardStoreService, useValue: {refreshBoards: vi.fn()}},
    {provide: UserStoreService, useValue: {setMainBoardId: vi.fn(), profile}},
    {provide: AuthService, useValue: {user$: sessionUser}},
  ]});
  const fixture = TestBed.createComponent(BoardLibraryComponent);
  TestBed.tick();
  /** Simulate the user store changing account, then let the component's effect run. */
  const setProfile = (next: UserProfile | null) => { profile.set(next); TestBed.tick(); };
  const setSessionUser = (next: AuthUser | null) => { sessionUser.next(next); TestBed.tick(); };
  return {service, profile, setProfile, setSessionUser, fixture};
}
describe('Board library while the account loads', () => {
  it('shows loading instead of the sign-in prompt until the account is known', () => {
    const {setProfile, fixture} = setup();
    const loading = TestBed.inject(AccountLoadingService);
    loading.checkingSession.set(true);
    setProfile(null); fixture.detectChanges();
    expect(fixture.nativeElement.textContent).toContain('Loading boards…');
    expect(fixture.nativeElement.textContent).not.toContain('Sign in to manage your boards.');
    loading.checkingSession.set(false); loading.loadingProfile.set(true); fixture.detectChanges();
    expect(fixture.nativeElement.textContent).not.toContain('Sign in to manage your boards.');
    loading.loadingProfile.set(false); fixture.detectChanges();
    expect(fixture.nativeElement.textContent).toContain('Sign in to manage your boards.');
  });
});
describe('Board library when the profile cannot be loaded', () => {
  it('still shows the signed-in account its boards instead of asking it to sign in', () => {
    const {service, setSessionUser, fixture} = setup('', null);
    fixture.detectChanges();
    expect(fixture.nativeElement.textContent).toContain('Sign in to manage your boards.');
    setSessionUser({id: 'alice', username: 'alice', displayName: 'Alice', email: null, role: 'USER'});
    fixture.detectChanges();
    expect(fixture.componentInstance.signedIn).toBe(true);
    expect(service.getMyBoards).toHaveBeenCalledTimes(1);
    expect(fixture.nativeElement.textContent).toContain('First');
    expect(fixture.nativeElement.textContent).toContain('Create private board');
    expect(fixture.nativeElement.textContent).not.toContain('Sign in to manage your boards.');
    setSessionUser(null);
    fixture.detectChanges();
    expect(fixture.componentInstance.signedIn).toBe(false);
    expect(fixture.componentInstance.boards).toEqual([]);
  });
  it('does not load the list twice when the profile arrives after the session', () => {
    const {service, setProfile, setSessionUser} = setup('', null);
    setSessionUser({id: 'alice', username: 'alice', displayName: 'Alice', email: null, role: 'USER'});
    setProfile({userId: 'alice', username: 'alice', displayName: 'Alice', email: null});
    expect(service.getMyBoards).toHaveBeenCalledTimes(1);
  });
});
describe('Board visibility and public main selection', () => {
  it('refreshes owner-qualified board links after the account username changes', () => {
    const {service, profile, setProfile, fixture} = setup();
    service.getMyBoards.mockReturnValue(of([{ ...board, ownerUsername: 'new-name' }]));
    setProfile({ ...profile()!, username: 'new-name' });
    expect(service.getMyBoards).toHaveBeenCalledTimes(2);
    expect(fixture.componentInstance.boardRoute(fixture.componentInstance.boards[0])).toBe('/new-name/first');
  });
  it('clears old boards immediately when the account changes and ignores pending responses', () => {
    const {service, setProfile, fixture} = setup('a');
    expect(fixture.componentInstance.boards).toEqual([board]);
    const oldBoards = new Subject<Board[]>();
    service.getMyBoards.mockReturnValue(oldBoards);
    fixture.componentInstance.refresh();
    setProfile(null);
    expect(oldBoards.observed).toBe(false);
    oldBoards.next([board]); oldBoards.complete();
    expect(fixture.componentInstance.boards).toEqual([]);
    expect(fixture.componentInstance.mainId).toBe('');
    expect(fixture.componentInstance.signedIn).toBe(false);
    fixture.componentInstance.changeVisibility(board);
    expect(service.updateBoardVisibility).not.toHaveBeenCalled();
  });

  it('shows a retryable load error without keeping old board controls', () => {
    const {service, fixture} = setup();
    service.getMyBoards.mockReturnValue(throwError(() => new Error('offline')));
    fixture.componentInstance.refresh();
    fixture.detectChanges();
    expect(fixture.componentInstance.boards).toEqual([]);
    expect(fixture.nativeElement.textContent).toContain('Unable to load your boards');
    expect(fixture.nativeElement.textContent).toContain('Retry loading boards');
    expect(fixture.nativeElement.textContent).not.toContain('Sign in to manage');
  });

  it('requires explicit confirmation before publishing a private main board', () => {
    const {service, fixture} = setup();
    const confirm = vi.spyOn(window, 'confirm').mockReturnValue(false);
    fixture.componentInstance.setMain(board);
    expect(service.updateBoardVisibility).not.toHaveBeenCalled();
    expect(service.updateMyPreferences).not.toHaveBeenCalled();
    confirm.mockReturnValue(true);
    fixture.componentInstance.setMain(board);
    expect(service.updateBoardVisibility).toHaveBeenCalledWith('first', 'public', 3);
    expect(service.updateMyPreferences).toHaveBeenCalledWith({mainBoardId: 'a'});
    confirm.mockRestore();
  });
  it('waits for main removal before making the board private', () => {
    const {service, fixture} = setup('a');
    const removed = new Subject<any>();
    service.updateMyPreferences.mockReturnValue(removed);
    const confirm = vi.spyOn(window, 'confirm').mockReturnValue(true);
    fixture.componentInstance.changeVisibility({...board, visibility: 'public'});
    expect(service.updateMyPreferences).toHaveBeenCalledWith({mainBoardId: ''});
    expect(service.updateBoardVisibility).not.toHaveBeenCalled();
    removed.next({mainBoardId: ''}); removed.complete();
    expect(service.updateBoardVisibility).toHaveBeenCalledWith('first', 'private', 3);
    confirm.mockRestore();
  });
});
