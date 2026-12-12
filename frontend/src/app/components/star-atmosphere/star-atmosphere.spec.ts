import { TestBed } from '@angular/core/testing';
import { vi } from 'vitest';
import { StarAtmosphereComponent } from './star-atmosphere';
import { StarSky } from './star-sky';

describe('Stars pattern', () => {
  it('applies level, light/dark and theme changes made after it has loaded', async () => {
    const configure = vi.spyOn(StarSky.prototype, 'configure');
    const fixture = TestBed.createComponent(StarAtmosphereComponent);
    fixture.detectChanges();
    await fixture.whenStable();
    expect(configure).toHaveBeenLastCalledWith({ level: 'light', dark: false, themeId: 'berry' });
    configure.mockClear();
    fixture.componentRef.setInput('intensity', 'heavy');
    fixture.detectChanges();
    expect(configure).toHaveBeenLastCalledWith({ level: 'heavy', dark: false, themeId: 'berry' });
    fixture.componentRef.setInput('dark', true);
    fixture.componentRef.setInput('themeId', 'kiwi');
    fixture.detectChanges();
    expect(configure).toHaveBeenLastCalledWith({ level: 'heavy', dark: true, themeId: 'kiwi' });
    configure.mockRestore();
  });
});
