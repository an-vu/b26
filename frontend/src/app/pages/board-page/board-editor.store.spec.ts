import { TestBed } from '@angular/core/testing';
import { ActivatedRoute, convertToParamMap, Router } from '@angular/router';
import { BehaviorSubject, of, Subject, throwError } from 'rxjs';
import { vi } from 'vitest';

import type { AuthUser } from '../../models/auth';
import type { Board, BoardEdit } from '../../models/board';
import type { Widget } from '../../models/widget';
import { AuthService } from '../../services/auth.service';
import { BoardStoreService } from '../../services/board-store.service';
import { BoardService } from '../../services/board.service';
import { InsightsService } from '../../services/insights.service';
import { UserStoreService } from '../../services/user-store.service';
import { BoardEditorStore } from './board-editor.store';

const board: Board = { id: 'one', boardUrl: 'my-board', boardName: 'Mine', name: 'Old title', headline: 'Old', version: 7 };
const link: Widget = {
  id: 42, type: 'link', title: 'Social', layout: 'span-1', enabled: true, order: 0,
  config: { url: 'https://instagram.com/me', description: 'Hello', imageUrl: '/me.jpg', followersCount: 12 },
};

function setup() {
  const service = {
    getBoard: vi.fn(() => of(board)),
    getWidgets: vi.fn(() => of([link])),
    getBoardPermissions: vi.fn(() => of({ canEdit: true })),
    saveEditor: vi.fn(() => of<BoardEdit>({ board, widgets: [] })),
    deleteBoard: vi.fn(() => of(undefined)),
    getMyBoards: vi.fn(() => of([board])),
    getHomeAppearance: vi.fn(() => of(null)),
    getMyPreferences: vi.fn(() => of({ userId: 'a', username: 'a', mainBoardId: '', mainBoardUrl: '' })),
    getMyProfile: vi.fn(() => of({ userId: 'a', displayName: 'Alice', username: 'a', email: null })),
  };
  TestBed.configureTestingModule({ providers: [
    BoardEditorStore,
    { provide: BoardService, useValue: service },
    { provide: InsightsService, useValue: { recordView: () => of(undefined) } },
    { provide: AuthService, useValue: { user$: new BehaviorSubject<AuthUser | null>(null) } },
    { provide: ActivatedRoute, useValue: {
      paramMap: of(convertToParamMap({ boardId: 'my-board' })), data: of({}),
      snapshot: { paramMap: convertToParamMap({ boardId: 'my-board' }), data: {} },
    } },
  ] });
  const store = TestBed.inject(BoardEditorStore);
  const navigate = vi.spyOn(TestBed.inject(Router), 'navigateByUrl').mockResolvedValue(true);
  store.startEdit(board, [link]);
  store.headline.set('New description');
  return { store, service, navigate };
}

describe('Board editor saving', () => {
  it('sends metadata, widgets, and the loaded revision in one request', () => {
    const { store, service } = setup();
    store.boardName.set('New title');
    store.addDraft('embed');
    store.saveEdit();
    expect(service.saveEditor).toHaveBeenCalledExactlyOnceWith('my-board', expect.objectContaining({
      version: 7, name: 'New title', headline: 'New description', ownerDisplayName: 'Old title',
      widgets: [expect.objectContaining({ id: 42, order: 0 }), expect.objectContaining({ type: 'embed', order: 1 })],
    }));
    expect(store.editing()).toBe(false);
  });

  it('saves the remaining widgets as the full list after a deletion', () => {
    const { store, service } = setup();
    store.deleteDraft(store.drafts()[0]);
    expect(store.hasUnsavedChanges()).toBe(true);
    store.saveEdit();
    expect(service.saveEditor).toHaveBeenCalledWith('my-board', expect.objectContaining({ widgets: [] }));
  });

  it('saves with an empty Bio: only the Name is required', () => {
    const { store, service } = setup();
    store.headline.set('   ');
    store.saveEdit();
    expect(service.saveEditor).toHaveBeenCalledExactlyOnceWith('my-board', expect.objectContaining({ headline: '', name: 'Old title' }));
    expect(store.widgetError()).toBe('');
  });

  it('never blocks on the board title, which has no field: a missing one takes the Name', () => {
    const { store, service } = setup();
    store.boardName.set(' ');
    store.profileName.set('Alice');
    store.saveEdit();
    expect(service.saveEditor).toHaveBeenCalledExactlyOnceWith('my-board', expect.objectContaining({ name: 'Alice', ownerDisplayName: 'Alice' }));
    // A changed display name reloads the signed-in profile, so the rest of the app shows it.
    expect(service.getMyProfile).toHaveBeenCalledOnce();
  });

  it('names the field the editor shows when something is missing or too long', () => {
    const { store, service } = setup();
    store.profileName.set(' ');
    store.saveEdit();
    expect(store.widgetError()).toBe('Enter a name of 1–255 characters.');
    store.profileName.set('Alice');
    store.headline.set('x'.repeat(256));
    store.saveEdit();
    expect(store.widgetError()).toBe('The Bio must be at most 255 characters.');
    expect(store.widgetError()).not.toMatch(/title|description/i);
    expect(service.saveEditor).not.toHaveBeenCalled();
  });

  it('preserves drafts and displays a conflict without claiming success', () => {
    const { store, service } = setup();
    service.saveEditor.mockReturnValue(throwError(() => ({ status: 409, error: { message: 'Board changed in another tab.' } })));
    store.updateDraft(store.drafts()[0], { title: 'Kept' });
    store.saveEdit();
    expect(store.editing()).toBe(true);
    expect(store.drafts()[0].title).toBe('Kept');
    expect(store.widgetError()).toBe('Board changed in another tab.');
    expect(store.widgetsSaving()).toBe(false);
    expect(store.hasUnsavedChanges()).toBe(true);
  });

  it('highlights invalid URLs and clears the highlight once the field is edited', () => {
    const { store, service } = setup();
    store.updateDraft(store.drafts()[0], { linkUrl: 'javascript:alert(1)' });
    store.saveEdit();
    expect(service.saveEditor).not.toHaveBeenCalled();
    expect(store.draftError(store.drafts()[0])).toBe('Enter a valid HTTP or HTTPS URL.');
    store.updateDraft(store.drafts()[0], { linkUrl: 'example.com' });
    expect(store.draftError(store.drafts()[0])).toBe('');
    expect(store.widgetError()).toBe('');
  });

  it('saves a normalized website and rejects unsafe protocols', () => {
    const { store, service } = setup();
    store.website.set('google.com');
    store.saveEdit();
    expect(service.saveEditor).toHaveBeenLastCalledWith('my-board', expect.objectContaining({ website: 'https://google.com/' }));
    service.saveEditor.mockClear();
    store.startEdit(board, [link]);
    store.website.set('javascript:alert(1)');
    store.saveEdit();
    expect(service.saveEditor).not.toHaveBeenCalled();
  });

  it('treats a type change as unsaved and keeps link metadata when the change is reverted', () => {
    const { store, service } = setup();
    store.headline.set(board.headline);
    expect(store.hasUnsavedChanges()).toBe(false);
    store.changeDraftType(store.drafts()[0], 'map');
    expect(store.hasUnsavedChanges()).toBe(true);
    store.changeDraftType(store.drafts()[0], 'link');
    expect(store.hasUnsavedChanges()).toBe(false);
    store.saveEdit();
    expect(service.saveEditor).toHaveBeenCalledWith('my-board', expect.objectContaining({
      widgets: [expect.objectContaining({ type: 'link', config: link.config })],
    }));
  });
});

describe('Leaving and deleting boards', () => {
  it('blocks leaving while saving and asks before discarding drafts', () => {
    const { store, service } = setup();
    service.saveEditor.mockReturnValue(new Subject());
    store.saveEdit();
    expect(store.canLeave()).toBe(false);
    expect(store.widgetError()).toContain('Wait for the current operation');
    expect(store.blocksUnload()).toBe(true);
    store.cancelEdit();
    const confirm = vi.spyOn(window, 'confirm').mockReturnValue(false);
    expect(store.canLeave()).toBe(true);
    store.settings.name.set('Unsaved');
    expect(store.canLeave()).toBe(false);
    expect(confirm).toHaveBeenCalledOnce();
    confirm.mockRestore();
  });

  it('deletes the active board, refreshes the account and navigates to the fallback', () => {
    const { store, service, navigate } = setup();
    store.requestBoardDelete('my-board');
    store.confirmBoardDelete();
    expect(service.deleteBoard).toHaveBeenCalledWith('my-board');
    expect(TestBed.inject(BoardStoreService).notice()).toBe('Board "Mine" deleted.');
    expect(service.getMyBoards).toHaveBeenCalled();
    expect(service.getMyPreferences).toHaveBeenCalled();
    expect(store.editing()).toBe(false);
    expect(navigate).toHaveBeenCalledWith('/');
  });

  it('keeps the current route when deleting another board', () => {
    const { store, navigate } = setup();
    store.requestBoardDelete('other');
    store.confirmBoardDelete();
    expect(store.editing()).toBe(true);
    expect(navigate).not.toHaveBeenCalled();
  });

  it('reports a failed delete without refreshing or navigating', () => {
    const { store, service, navigate } = setup();
    service.deleteBoard.mockReturnValue(throwError(() => ({ message: 'nope' })));
    store.requestBoardDelete('my-board');
    store.confirmBoardDelete();
    expect(store.deletingBoard()).toBe(false);
    expect(store.boardDeleteError()).toBe('Unable to delete board.');
    expect(store.accountActionError()).toBe('Unable to delete board.');
    expect(service.getMyBoards).not.toHaveBeenCalled();
    expect(navigate).not.toHaveBeenCalled();
  });

  it('does not refetch account data that the site theme service already loads', () => {
    const { service } = setup();
    expect(service.getMyBoards).not.toHaveBeenCalled();
    expect(service.getMyPreferences).not.toHaveBeenCalled();
    expect(TestBed.inject(UserStoreService).profile()).toBeNull();
  });
});

describe('Board editor: untouched boards stay untouched', () => {
  it('opening and cancelling a widget keeps saved order numbers, so gaps do not look like edits', () => {
    const { store } = setup();
    const gappy: Widget[] = [{ ...link, id: 1, order: 0 }, { ...link, id: 2, order: 4 }, { ...link, id: 3, order: 9 }];
    store.startEdit(board, gappy);
    expect(store.hasUnsavedChanges()).toBe(false);
    const opened = store.drafts()[1];
    store.selectDraft(opened);
    store.updateDraft(opened, { linkUrl: 'https://example.com/typed' });
    expect(store.hasUnsavedChanges()).toBe(true);
    store.restoreDraft(opened, 1);
    expect(store.drafts().map(draft => draft.order)).toEqual([0, 4, 9]);
    expect(store.drafts().map(draft => draft.id)).toEqual([1, 2, 3]);
    expect(store.hasUnsavedChanges()).toBe(false);
  });

  it('keeps Edit available while the same board refreshes, and still obeys the new answer', () => {
    const { store, service } = setup();
    store.cancelEdit();
    expect(store.canEdit()).toBe(true);
    const answer = new Subject<{ canEdit: boolean }>();
    service.getBoardPermissions.mockReturnValue(answer);
    store.reload();
    expect(service.getBoardPermissions).toHaveBeenCalledTimes(2);
    expect(store.canEdit()).toBe(true);
    answer.next({ canEdit: false });
    expect(store.canEdit()).toBe(false);
  });
});

describe('Board settings saves', () => {
  function settingsSetup() {
    const context = setup();
    context.store.cancelEdit();
    const updateBoardIdentity = vi.fn((_slug: string, payload: { boardName: string; boardUrl: string }) =>
      of<Board>({ ...board, boardName: payload.boardName, boardUrl: payload.boardUrl, ownerUsername: 'alice', version: 8 }));
    (context.service as Record<string, unknown>)['updateBoardIdentity'] = updateBoardIdentity;
    return { ...context, updateBoardIdentity };
  }

  it('stays on an old /b/ link after a save, and only moves when the URL itself is renamed', () => {
    const { store, navigate, updateBoardIdentity } = settingsSetup();
    store.settings.name.set('Renamed');
    store.saveSettings();
    expect(updateBoardIdentity).toHaveBeenCalledTimes(1);
    expect(navigate).not.toHaveBeenCalled();
    store.settings.slug.set('new-url');
    store.saveSettings();
    expect(navigate).toHaveBeenCalledExactlyOnceWith('/alice/new-url');
  });

  it('does not treat padding or URL letter case as unsaved work, and shows the saved text again', () => {
    const { store, updateBoardIdentity } = settingsSetup();
    store.settings.name.set('  Mine ');
    store.settings.slug.set('My-Board');
    expect(store.settings.changed()).toBe(false);
    expect(store.hasUnsavedChanges()).toBe(false);
    expect(store.settingsFeedback()).not.toBe('Unsaved board settings');
    store.saveSettings();
    expect(updateBoardIdentity).not.toHaveBeenCalled();
    expect(store.settings.name()).toBe('Mine');
    expect(store.settings.slug()).toBe('my-board');
    // Real edits, including an unusable URL, still count.
    store.settings.name.set('mine');
    expect(store.settings.changed()).toBe(true);
    store.settings.name.set('Mine');
    store.settings.slug.set('not a url!');
    expect(store.settings.changed()).toBe(true);
    store.settings.slug.set('');
    expect(store.settings.changed()).toBe(true);
  });
});

