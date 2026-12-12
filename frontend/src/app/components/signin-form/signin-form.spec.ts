import { TestBed } from '@angular/core/testing';
import { ActivatedRoute, convertToParamMap, provideRouter, Router } from '@angular/router';
import { provideHttpClient } from '@angular/common/http';
import { BehaviorSubject, of, throwError } from 'rxjs';
import { vi } from 'vitest';
import { SigninFormComponent } from './signin-form';
import { AuthService } from '../../services/auth.service';
import { BoardService } from '../../services/board.service';

describe('Where sign-in lands', () => {
  function setup(preferences: unknown, boards: unknown) {
    const router = { navigateByUrl: vi.fn() };
    const service = {
      getMyPreferences: vi.fn(() => preferences instanceof Error ? throwError(() => preferences) : of(preferences)),
      getMyBoards: vi.fn(() => boards instanceof Error ? throwError(() => boards) : of(boards)),
    };
    TestBed.configureTestingModule({ providers: [
      { provide: Router, useValue: router },
      { provide: ActivatedRoute, useValue: { snapshot: { queryParamMap: convertToParamMap({}) } } },
      { provide: AuthService, useValue: { signin: vi.fn(() => of({ user: { username: 'alice' } })) } },
      { provide: BoardService, useValue: service },
    ] });
    const component = TestBed.createComponent(SigninFormComponent).componentInstance;
    component.email = 'alice@example.com';
    component.password = 'test-password-123';
    component.onSigninSubmit();
    return { component, router, service };
  }
  const newest = { boardUrl: 'board-1a2b3c4d', ownerUsername: 'alice' };

  it('opens the main board at the username when there is one', () => {
    const { router, service } = setup({ mainBoardId: 'main' }, [newest]);
    expect(router.navigateByUrl).toHaveBeenCalledExactlyOnceWith('/alice');
    expect(service.getMyBoards).not.toHaveBeenCalled();
  });

  it('opens the most recently updated own board when there is no main board', () => {
    const { router } = setup({ mainBoardId: '' }, [newest, { boardUrl: 'older', ownerUsername: 'alice' }]);
    expect(router.navigateByUrl).toHaveBeenCalledExactlyOnceWith('/alice/board-1a2b3c4d');
  });

  it.each([
    ['there are no boards', { mainBoardId: '' }, []],
    ['the main board cannot be looked up', new Error('offline'), []],
    ['the boards cannot be loaded', { mainBoardId: '' }, new Error('offline')],
  ])('falls back to Home when %s, without reporting a sign-in failure', (_case, preferences, boards) => {
    const { component, router } = setup(preferences, boards);
    expect(router.navigateByUrl).toHaveBeenCalledExactlyOnceWith('/');
    expect(component.errorMessage).toBe('');
    expect(component.isSubmitting).toBe(false);
  });
});

describe('Sign-in onboarding', () => {
  it('opens signup and returns to sign-in without leaving the board', () => {
    TestBed.configureTestingModule({
      imports: [SigninFormComponent],
      providers: [provideRouter([]), provideHttpClient()],
    });
    const fixture = TestBed.createComponent(SigninFormComponent);
    fixture.componentRef.setInput('widget', { id: 1, type: 'signin', title: 'Welcome', layout: 'span-2', config: {}, enabled: true, order: 0 });
    fixture.detectChanges();
    const buttons = () => Array.from(fixture.nativeElement.querySelectorAll('button')) as HTMLButtonElement[];
    buttons().find(button => button.textContent?.includes("Don't Have"))!.click();
    fixture.detectChanges();
    expect(fixture.nativeElement.textContent).toContain('Create Account');
    buttons().find(button => button.textContent?.includes('Already Have'))!.click();
    fixture.detectChanges();
    expect(fixture.nativeElement.textContent).toContain('Sign In');
  });
});

describe('Sign-in form', () => {
  function setup(queryParams: BehaviorSubject<ReturnType<typeof convertToParamMap>>) {
    const signin = vi.fn(() => of({ user: { username: '' } }));
    TestBed.configureTestingModule({ providers: [
      { provide: Router, useValue: { navigateByUrl: vi.fn() } },
      { provide: ActivatedRoute, useValue: { snapshot: { queryParamMap: queryParams.value }, queryParamMap: queryParams } },
      { provide: AuthService, useValue: { signin, signup: vi.fn() } },
      { provide: BoardService, useValue: {} },
    ] });
    const fixture = TestBed.createComponent(SigninFormComponent);
    fixture.detectChanges();
    return { fixture, component: fixture.componentInstance, signin };
  }

  it('stops in the form when the email or the password is empty, and accepts any non-empty password', () => {
    const { component, signin } = setup(new BehaviorSubject(convertToParamMap({})));
    component.onSigninSubmit();
    expect(component.errorMessage).toBe('Email is required.');
    component.email = 'alice@example.com';
    component.onSigninSubmit();
    expect(component.errorMessage).toBe('Password is required.');
    expect(signin).not.toHaveBeenCalled();
    component.password = 'x';
    component.onSigninSubmit();
    expect(signin).toHaveBeenCalledExactlyOnceWith({ email: 'alice@example.com', password: 'x' });
    expect(component.errorMessage).toBe('');
  });

  it('follows ?mode=signup when the address changes while the form is open', () => {
    const queryParams = new BehaviorSubject(convertToParamMap({}));
    const { fixture, component } = setup(queryParams);
    expect(component.showSignup).toBe(false);
    queryParams.next(convertToParamMap({ mode: 'signup' }));
    fixture.detectChanges();
    expect(component.showSignup).toBe(true);
    expect(fixture.nativeElement.querySelector('app-signup-form')).not.toBeNull();
    // The buttons inside the form still switch without touching the address.
    component.showSignup = false;
    queryParams.next(convertToParamMap({}));
    expect(component.showSignup).toBe(false);
    queryParams.next(convertToParamMap({ mode: 'signup' }));
    expect(component.showSignup).toBe(true);
    queryParams.next(convertToParamMap({}));
    expect(component.showSignup).toBe(false);
  });
});

