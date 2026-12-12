import { HttpErrorResponse } from '@angular/common/http';
import { ChangeDetectorRef, Component, inject, input } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute, Router } from '@angular/router';
import { catchError, map, Observable, of, switchMap } from 'rxjs';
import { boardRoute } from '../../models/board-route';
import type { Widget } from '../../models/widget';
import { SignupFormComponent } from '../signup-form/signup-form';
import { AuthService } from '../../services/auth.service';
import { BoardService } from '../../services/board.service';

@Component({
  selector: 'app-signin-form',
  standalone: true,
  imports: [FormsModule, SignupFormComponent],
  templateUrl: './signin-form.html',
  styleUrl: './signin-form.css',
})
export class SigninFormComponent {
  readonly widget = input<Widget>();

  private readonly route = inject(ActivatedRoute);
  showSignup = this.route.snapshot.queryParamMap?.get('mode') === 'signup';
  private readonly cdr = inject(ChangeDetectorRef);
  private readonly authService = inject(AuthService);
  private readonly boardService = inject(BoardService);
  private readonly router = inject(Router);

  email = '';
  password = '';
  isSubmitting = false;
  errorMessage = '';

  constructor() {
    // A link to ?mode=signup (or back to plain /signin) can arrive while this form is already open.
    this.route.queryParamMap?.pipe(takeUntilDestroyed()).subscribe((params) => {
      const signup = params.get('mode') === 'signup';
      if (signup === this.showSignup) return;
      this.showSignup = signup;
      this.errorMessage = '';
      this.cdr.markForCheck();
    });
  }

  onSigninSubmit(): void {
    if (this.isSubmitting) {
      return;
    }

    this.errorMessage = '';

    const email = this.email.trim().toLowerCase();
    const password = this.password;

    if (!email) {
      this.errorMessage = 'Email is required.';
      return;
    }
    if (!password) {
      this.errorMessage = 'Password is required.';
      return;
    }

    this.isSubmitting = true;

    this.authService.signin({ email, password }).pipe(
      switchMap((session) => this.landingRoute(session.user.username?.trim() ?? '')),
    ).subscribe({
      next: (target) => {
        void this.router.navigateByUrl(target);
      },
      error: (error: unknown) => {
        this.errorMessage = this.resolveErrorMessage(error);
        this.isSubmitting = false;
        this.cdr.markForCheck();
      },
      complete: () => {
        this.isSubmitting = false;
        this.cdr.markForCheck();
      },
    });
  }

  /**
   * /username shows the main board. An account without one would land on an empty profile there,
   * so it opens its most recently updated board instead; Home is the fallback.
   */
  private landingRoute(username: string): Observable<string> {
    if (!username) return of('/');
    return this.boardService.getMyPreferences().pipe(
      switchMap((preferences) => preferences.mainBoardId
        ? of(`/${username}`)
        : this.boardService.getMyBoards().pipe(map((boards) => boards[0] ? boardRoute(boards[0]) : '/'))),
      catchError(() => of('/')),
    );
  }

  onSignupClick(): void {
    this.errorMessage = '';
    this.showSignup = true;
  }

  private resolveErrorMessage(error: unknown): string {
    if (error instanceof HttpErrorResponse) {
      const message = (error.error as { message?: string } | null)?.message;
      if (typeof message === 'string' && message.trim()) {
        return message;
      }
      if (error.status === 401) {
        return 'Invalid email or password.';
      }
    }
    return 'Unable to sign in right now.';
  }
}
