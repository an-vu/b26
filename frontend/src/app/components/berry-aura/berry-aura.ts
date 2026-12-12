import { Component, computed, inject } from '@angular/core';
import { SiteThemeService } from '../../services/site-theme.service';
import { berryAuraColors } from '../../themes/berry-aura';

/**
 * Berry's wallpaper: four soft color fields that drift slowly behind the page.
 * Layout, strength and motion live in themes/berry.css; this only supplies colors that suit
 * the board color and color mode. Renders nothing for other themes.
 */
@Component({
  selector: 'app-berry-aura', standalone: true, styles: [':host { display: contents; }'],
  template: `
    @if (theme.themeId() === 'berry') {
      <div class="berry-aura" aria-hidden="true" [style.--aura-1]="colors()[0]" [style.--aura-2]="colors()[1]"
        [style.--aura-3]="colors()[2]" [style.--aura-4]="colors()[3]"><span></span><span></span><span></span><span></span></div>
    }`,
})
export class BerryAuraComponent {
  protected readonly theme = inject(SiteThemeService);
  protected readonly colors = computed(() => berryAuraColors(this.theme.background(), this.theme.colorMode() === 'dark'));
}
