import { Component, inject, input } from '@angular/core';
import { WidgetBounceDirective } from '../../directives/widget-bounce';
import { SiteNavigationComponent } from '../../components/site-navigation/site-navigation';
import { SiteThemeService } from '../../services/site-theme.service';
import { BoardStoreService } from '../../services/board-store.service';
import { BoardAtmosphereComponent } from '../../components/board-atmosphere/board-atmosphere';
import type { BoardAppearance } from '../../models/board';

@Component({
  selector: 'app-page-shell', standalone: true,
  imports: [WidgetBounceDirective, SiteNavigationComponent, BoardAtmosphereComponent],
  template: `
    <main class="page app-page" [class.home-page]="home()" [class.visitor-home]="visitorHero()" [attr.data-theme]="theme.themeId()" [attr.data-color-mode]="theme.colorMode()"
      [attr.data-pattern]="appearance()?.pattern" [attr.data-intensity]="appearance()?.patternIntensity">
      @if (appearance(); as appearance) {
        <app-board-atmosphere [appearance]="appearance" [darkInk]="theme.themeId() === 'berry' && theme.colorMode() === 'light' && theme.foreground() === '#30302e'" />
      }
      <section appWidgetBounce class="app-page-content">
        @if (boards.notice(); as notice) {
          <p class="app-page-notice" role="status">{{ notice }} <button class="app-button" type="button" (click)="boards.setNotice('')">Dismiss</button></p>
        }
        <ng-content />
      </section>
      <app-site-navigation [brandAtTop]="home()" [visitorHero]="visitorHero()"><ng-content select="[page-navigation]" /></app-site-navigation>
    </main>`,
  styleUrl: './app-pages.css'
})
export class AppPageShellComponent {
  readonly home = input(false);
  readonly visitorHero = input(false);
  readonly appearance = input<BoardAppearance | null>(null);
  readonly theme = inject(SiteThemeService);
  /** Account-wide notices, such as "Board deleted" after landing here from a deleted board. */
  protected readonly boards = inject(BoardStoreService);
}
