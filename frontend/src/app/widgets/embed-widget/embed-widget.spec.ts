import { TestBed } from '@angular/core/testing';
import { DomSanitizer } from '@angular/platform-browser';
import { vi } from 'vitest';
import { EmbedWidgetComponent } from './embed-widget';

describe('Embed widget rendering', () => {
  it('reuses the trusted URL and iframe across unrelated edits, but updates changed URLs', () => {
    const fixture = TestBed.createComponent(EmbedWidgetComponent);
    const trust = vi.spyOn(TestBed.inject(DomSanitizer), 'bypassSecurityTrustResourceUrl');
    const widget = { id: 1, type: 'embed', title: 'Video', layout: 'span-1', enabled: true, order: 0,
      config: { embedUrl: 'https://example.com/first' } };
    fixture.componentRef.setInput('widget', widget);
    fixture.detectChanges();
    const frame = fixture.nativeElement.querySelector('iframe');
    const trusted = fixture.componentInstance.safeEmbedUrl;
    fixture.componentRef.setInput('widget', { ...widget, title: 'Renamed', order: 2 });
    fixture.detectChanges();
    expect(fixture.componentInstance.safeEmbedUrl).toBe(trusted);
    expect(fixture.nativeElement.querySelector('iframe')).toBe(frame);
    expect(trust).toHaveBeenCalledTimes(1);
    fixture.componentRef.setInput('widget', { ...widget, config: { embedUrl: 'https://example.com/second' } });
    fixture.detectChanges();
    expect(frame.src).toBe('https://example.com/second');
    expect(trust).toHaveBeenCalledTimes(2);
    fixture.componentRef.setInput('widget', { ...widget, config: {} });
    fixture.detectChanges();
    expect(fixture.nativeElement.querySelector('iframe')).toBeNull();
    expect(fixture.componentInstance.safeEmbedUrl).toBeNull();
  });

  it('sandboxes the frame, sends only the origin as referrer, and names it for screen readers', () => {
    const fixture = TestBed.createComponent(EmbedWidgetComponent);
    const widget = { id: 1, type: 'embed', title: ' Now Playing ', layout: 'span-2', enabled: true, order: 0,
      config: { embedUrl: 'https://example.com/player' } };
    fixture.componentRef.setInput('widget', widget);
    fixture.detectChanges();
    const frame: HTMLIFrameElement = fixture.nativeElement.querySelector('iframe');
    const sandbox = frame.getAttribute('sandbox')!.split(' ');
    expect(sandbox).toEqual(expect.arrayContaining(['allow-scripts', 'allow-same-origin', 'allow-popups']));
    for (const token of sandbox) {
      expect(token).not.toMatch(/^allow-(top-navigation|modals|downloads|pointer-lock|orientation-lock)/);
    }
    expect(frame.getAttribute('referrerpolicy')).toBe('strict-origin-when-cross-origin');
    expect(frame.getAttribute('title')).toBe('Embedded content: Now Playing');
    fixture.componentRef.setInput('widget', { ...widget, title: '' });
    fixture.detectChanges();
    expect(frame.getAttribute('title')).toBe('Embedded content');
  });

  it('frames only http and https URLs', () => {
    const fixture = TestBed.createComponent(EmbedWidgetComponent);
    const widget = { id: 1, type: 'embed', title: 'Video', layout: 'span-1', enabled: true, order: 0, config: {} };
    const rejected = ['javascript:alert(1)', 'data:text/html,<p>x</p>', 'httpx://example.com', 'http', 'ftp://example.com/a',
      '//example.com/a', 'example.com', '', 42, null];
    for (const embedUrl of rejected) {
      fixture.componentRef.setInput('widget', { ...widget, config: { embedUrl } });
      fixture.detectChanges();
      expect(fixture.nativeElement.querySelector('iframe'), String(embedUrl)).toBeNull();
      expect(fixture.nativeElement.textContent).toContain('Embed URL is missing or invalid.');
    }
    for (const embedUrl of ['https://example.com/a', 'http://example.com/a', 'HTTPS://Example.com/a']) {
      fixture.componentRef.setInput('widget', { ...widget, config: { embedUrl } });
      fixture.detectChanges();
      expect(fixture.nativeElement.querySelector('iframe'), embedUrl).not.toBeNull();
    }
  });
});
