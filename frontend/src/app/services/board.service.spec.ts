import { TestBed } from '@angular/core/testing';
import { provideHttpClient } from '@angular/common/http';
import { provideHttpClientTesting, HttpTestingController } from '@angular/common/http/testing';

import { BoardService } from './board.service';

describe('BoardService', () => {
  let service: BoardService;
  let httpMock: HttpTestingController;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [provideHttpClient(), provideHttpClientTesting(), BoardService],
    });

    service = TestBed.inject(BoardService);
    httpMock = TestBed.inject(HttpTestingController);
  });

  afterEach(() => {
    httpMock.verify();
  });

  it('should call backend GET board endpoint', () => {
    service.getBoard('default').subscribe();

    const req = httpMock.expectOne('/api/board/default');
    expect(req.request.method).toBe('GET');
    req.flush({ id: 'default', boardName: 'Default', boardUrl: 'default', name: 'An', headline: 'H' });
  });

  it('should call backend GET boards endpoint', () => {
    service.getBoards().subscribe();

    const req = httpMock.expectOne('/api/board?page=0&size=20');
    expect(req.request.method).toBe('GET');
    req.flush({ items: [], page: 0, size: 20, totalElements: 0, totalPages: 0 });
  });

  it('should call backend GET widgets endpoint', () => {
    service.getWidgets('default').subscribe();

    const req = httpMock.expectOne('/api/board/default/widgets');
    expect(req.request.method).toBe('GET');
    req.flush([]);
  });

  it('should call backend PATCH board identity endpoint', () => {
    service.updateBoardIdentity('default', { boardName: 'Berkshire', boardUrl: 'berkshire' }).subscribe();

    const req = httpMock.expectOne('/api/board/default/identity');
    expect(req.request.method).toBe('PATCH');
    req.flush({
      id: 'default',
      boardName: 'Berkshire',
      boardUrl: 'berkshire',
      name: 'An',
      headline: 'H',
    });
  });

  it('encodes board URLs and usernames wherever they are placed in a request path', () => {
    const odd = 'a/b?c#d';
    const encoded = 'a%2Fb%3Fc%23d';
    const requests: [() => void, string, string][] = [
      [() => service.getBoard(odd).subscribe(), 'GET', `/api/board/${encoded}`],
      [() => service.getEditor(odd).subscribe(), 'GET', `/api/board/${encoded}/editor`],
      [() => service.saveEditor(odd, { version: 1, name: 'n', headline: '', widgets: [] }).subscribe(), 'PUT', `/api/board/${encoded}/editor`],
      [() => service.getBoardForUsername(odd, odd).subscribe(), 'GET', `/api/board/by-owner/${encoded}/${encoded}`],
      [() => service.deleteBoard(odd).subscribe(), 'DELETE', `/api/board/${encoded}`],
      [() => service.updateBoardIdentity(odd, { boardName: 'n', boardUrl: 'u' }).subscribe(), 'PATCH', `/api/board/${encoded}/identity`],
      [() => service.updateBoardVisibility(odd, 'public', 1).subscribe(), 'PATCH', `/api/board/${encoded}/visibility`],
      [() => service.getBoardPermissions(odd).subscribe(), 'GET', `/api/board/${encoded}/permissions`],
      [() => service.getWidgets(odd).subscribe(), 'GET', `/api/board/${encoded}/widgets`],
      [() => service.getUserMainBoard(odd).subscribe(), 'GET', `/api/users/${encoded}/main-board`],
    ];
    for (const [send, method, url] of requests) {
      send();
      const request = httpMock.expectOne(url);
      expect(request.request.method).toBe(method);
      request.flush({});
    }
  });

  it('treats any success status as success when a board is created', () => {
    let created: unknown;
    service.createBoard().subscribe(board => created = board);
    httpMock.expectOne('/api/board').flush({ id: 'new', boardUrl: 'board-1' }, { status: 201, statusText: 'Created' });
    expect(created).toEqual({ id: 'new', boardUrl: 'board-1' });
  });
});
