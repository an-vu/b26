import { Component, inject, input } from '@angular/core';
import { DomSanitizer, SafeResourceUrl } from '@angular/platform-browser';
import type { Widget } from '../../models/widget';

@Component({
  selector: 'app-embed-widget',
  standalone: true,
  templateUrl: './embed-widget.html',
  styleUrl: './embed-widget.css',
})
export class EmbedWidgetComponent {
  private sanitizer = inject(DomSanitizer);
  private lastEmbedUrl: unknown;
  private trustedEmbedUrl: SafeResourceUrl | null = null;

  readonly widget = input.required<Widget>();

  get safeEmbedUrl(): SafeResourceUrl | null {
    const embedUrl = this.widget()?.config?.['embedUrl'];
    if (embedUrl !== this.lastEmbedUrl) {
      this.lastEmbedUrl = embedUrl;
      this.trustedEmbedUrl = isHttpUrl(embedUrl)
        ? this.sanitizer.bypassSecurityTrustResourceUrl(embedUrl) : null;
    }
    return this.trustedEmbedUrl;
  }

  get frameTitle(): string {
    const title = this.widget()?.title?.trim();
    return title ? `Embedded content: ${title}` : 'Embedded content';
  }
}

function isHttpUrl(value: unknown): value is string {
  if (typeof value !== 'string') return false;
  try {
    const { protocol } = new URL(value);
    return protocol === 'http:' || protocol === 'https:';
  } catch {
    return false;
  }
}
