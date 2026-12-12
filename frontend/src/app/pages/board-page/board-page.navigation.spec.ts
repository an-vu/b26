import { AsyncPipe } from '@angular/common';
import { Component } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { ActivatedRoute, convertToParamMap, provideRouter, Router } from '@angular/router';
import { RouterTestingHarness } from '@angular/router/testing';
import { of, Subject } from 'rxjs';
import { vi } from 'vitest';
import { pendingBoardChangesGuard, routes } from '../../app.routes';
import { BoardService } from '../../services/board.service';
import { ProfilePageComponent } from '../app-pages/profile-page';
import { BoardPageComponent } from './board-page';

@Component({ standalone: true, template: '' })
class GuardedPage {
  canLeaveBoard() {
    return window.confirm('Discard unsaved board changes?');
  }
}

describe('Unsaved board navigation', () => {
  it.each(['b', 'alice'])('guards navigation between board slugs under /%s', async (owner) => {
    TestBed.configureTestingModule({ providers: [provideRouter([
      { path: ':username/:boardId', component: GuardedPage, canDeactivate: [pendingBoardChangesGuard] },
    ])] });
    const harness = await RouterTestingHarness.create();
    await harness.navigateByUrl(`/${owner}/one`, GuardedPage);
    const confirm = vi.spyOn(window, 'confirm').mockReturnValue(false);
    await harness.navigateByUrl(`/${owner}/two`);
    expect(TestBed.inject(Router).url).toBe(`/${owner}/one`);
    confirm.mockReturnValue(true);
    await harness.navigateByUrl(`/${owner}/two`);
    expect(TestBed.inject(Router).url).toBe(`/${owner}/two`);
    confirm.mockRestore();
  });

  it('guards every route that can show an editable board, including the main board at /:username', () => {
    for (const path of ['b/:boardId', ':username/:boardId', ':username']) {
      expect(routes.find(route => route.path === path)?.canDeactivate, path).toEqual([pendingBoardChangesGuard]);
    }
  });

  it('asks the main board shown on a profile page before leaving it', async () => {
    const canLeaveBoard = vi.fn(() => false);
    @Component({ selector: 'app-board-page', standalone: true, template: '',
      providers: [{ provide: BoardPageComponent, useExisting: BoardPageStub }] })
    class BoardPageStub { canLeaveBoard = canLeaveBoard; }
    @Component({ selector: 'app-page-shell', standalone: true, template: '<ng-content />' })
    class ShellStub {}
    const profile = new Subject<{ username: string; mainBoardUrl: string }>();
    TestBed.configureTestingModule({ providers: [
      { provide: BoardService, useValue: { getUserMainBoard: () => profile } },
      { provide: ActivatedRoute, useValue: { paramMap: of(convertToParamMap({ username: 'alice' })) } },
    ] }).overrideComponent(ProfilePageComponent, { set: { imports: [AsyncPipe, BoardPageStub, ShellStub] } });
    const fixture = TestBed.createComponent(ProfilePageComponent);
    fixture.detectChanges();
    // No board is mounted while the profile loads, or when there is no public main board.
    expect(fixture.componentInstance.canLeaveBoard()).toBe(true);
    profile.next({ username: 'alice', mainBoardUrl: '' }); fixture.detectChanges();
    expect(fixture.componentInstance.canLeaveBoard()).toBe(true);
    profile.next({ username: 'alice', mainBoardUrl: 'main' }); fixture.detectChanges();
    expect(fixture.componentInstance.canLeaveBoard()).toBe(false);
    expect(canLeaveBoard).toHaveBeenCalledOnce();
  });

  it('matches canonical, legacy, main-board, and system routes without collisions', async () => {
    TestBed.configureTestingModule({ providers: [provideRouter(routes.map(route =>
      route.component || route.loadComponent ? { ...route, loadComponent: undefined, component: GuardedPage, canDeactivate: [] } : route
    ))] });
    const harness = await RouterTestingHarness.create();
    for (const [url, params, data] of [
      ['/alice/portfolio', { username: 'alice', boardId: 'portfolio' }, {}],
      ['/b/portfolio', { boardId: 'portfolio' }, {}],
      ['/alice', { username: 'alice' }, { userMainRoute: true }],
      ['/settings', {}, {}],
      ['/signin', {}, {}],
    ] as const) {
      await harness.navigateByUrl(url, GuardedPage);
      const snapshot = TestBed.inject(Router).routerState.snapshot.root.firstChild!;
      expect(snapshot.params).toEqual(params);
      expect(snapshot.data).toMatchObject(data);
    }
    await harness.navigateByUrl('/u/portfolio', GuardedPage);
    expect(TestBed.inject(Router).url).toBe('/b/portfolio');
  });
});
