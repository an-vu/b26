import { inject, Injectable } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { Observable } from 'rxjs';
import type { InsightsSummary } from '../models/insights';

@Injectable({ providedIn: 'root' })
export class InsightsService {
  private readonly http = inject(HttpClient);

  recordView(boardId: string, source = 'direct'): Observable<void> {
    return this.http.post<void>(`/api/insights/view`, { boardId, source });
  }

  recordWidgetClick(boardId: string, widgetId: number): Observable<void> {
    return this.http.post<void>(`/api/insights/widgets/${widgetId}/click`, { boardId });
  }

  getSummary(boardId: string): Observable<InsightsSummary> {
    return this.http.get<InsightsSummary>(`/api/insights/${encodeURIComponent(boardId)}/summary`);
  }
}
