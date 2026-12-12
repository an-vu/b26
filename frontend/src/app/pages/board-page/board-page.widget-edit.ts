import type { UpsertWidgetRequest, Widget } from '../../models/widget';

export type WidgetType =
  | 'embed'
  | 'map'
  | 'link'
  | 'user-settings'
  | 'admin-settings'
  | 'signin'
  | 'signup';

export type WidgetDraft = {
  id?: number;
  type: WidgetType;
  title: string;
  layout: string;
  enabled: boolean;
  order: number;
  embedUrl: string;
  linkUrl: string;
  placesText: string;
  config?: Widget['config'];
};

export function toWidgetDraft(widget: Widget): WidgetDraft {
  const places = Array.isArray(widget.config['places'])
    ? (widget.config['places'] as unknown[]).filter((place): place is string => typeof place === 'string')
    : [];

  return {
    id: widget.id,
    config: { ...widget.config },
    type: normalizeWidgetType(widget.type),
    title: widget.title,
    layout: widget.layout,
    enabled: widget.enabled,
    order: widget.order,
    embedUrl: typeof widget.config['embedUrl'] === 'string' ? widget.config['embedUrl'] : '',
    linkUrl: typeof widget.config['url'] === 'string' ? widget.config['url'] : '',
    placesText: places.join('\n'),
  };
}

export function createEmptyWidgetDraft(): WidgetDraft {
  return {
    type: 'embed',
    title: '',
    layout: 'span-1',
    enabled: true,
    order: 0,
    embedUrl: '',
    linkUrl: '',
    placesText: '',
  };
}

export function buildWidgetPayload(draft: WidgetDraft): UpsertWidgetRequest {
  const base: Omit<UpsertWidgetRequest, 'config'> = {
    type: draft.type,
    title: draft.title.trim(),
    layout: draft.layout.trim(),
    enabled: draft.enabled,
    order: draft.order,
  };

  const config = { ...draft.config };
  delete config['embedUrl']; delete config['url']; delete config['places'];

  if (draft.type === 'embed') {
    const url = normalizeHttpUrl(draft.embedUrl);
    return {
      ...base,
      config: { ...config, ...(url ? { embedUrl: url } : {}) },
    };
  }

  if (draft.type === 'link') {
    const url = normalizeHttpUrl(draft.linkUrl);
    return {
      ...base,
      config: { ...config, ...(url ? { url } : {}) },
    };
  }

  if (
    draft.type === 'user-settings' ||
    draft.type === 'admin-settings' ||
    draft.type === 'signin' ||
    draft.type === 'signup'
  ) {
    return {
      ...base,
      config: {},
    };
  }

  const places = draft.placesText
    .split('\n')
    .map((line) => line.trim())
    .filter((line) => line.length > 0);

  return {
    ...base,
    config: { ...config, places },
  };
}

/**
 * Switch a draft's type. Returning to the saved type restores its saved settings (including
 * server metadata such as descriptions or images); any other switch starts from a clean config.
 */
export function withWidgetType<T extends WidgetDraft>(
  draft: T,
  type: WidgetType,
  original?: WidgetDraft,
): T {
  if (original && original.type === type) {
    const { config, embedUrl, linkUrl, placesText } = original;
    return { ...draft, type, config: { ...config }, embedUrl, linkUrl, placesText };
  }
  return {
    ...draft,
    type,
    config: {},
    embedUrl: type === 'embed' ? draft.embedUrl : '',
    linkUrl: type === 'link' ? draft.linkUrl : '',
    placesText: type === 'map' ? draft.placesText : '',
  };
}

export function withNormalizedOrder<T extends WidgetDraft>(drafts: T[]): T[] {
  return drafts.map((draft, index) => ({ ...draft, order: index }));
}

/** New drafts always count as changed; existing ones are compared field by field, config included. */
export function hasDraftChanged(
  draft: WidgetDraft,
  originals: ReadonlyMap<number, WidgetDraft>,
): boolean {
  const original = typeof draft.id === 'number' ? originals.get(draft.id) : undefined;
  if (!original) return true;
  return (
    draft.type !== original.type ||
    draft.title !== original.title ||
    draft.layout !== original.layout ||
    draft.enabled !== original.enabled ||
    draft.order !== original.order ||
    draft.embedUrl !== original.embedUrl ||
    draft.linkUrl !== original.linkUrl ||
    draft.placesText !== original.placesText ||
    JSON.stringify(draft.config ?? {}) !== JSON.stringify(original.config ?? {})
  );
}

export function toWidgetPreview(draft: WidgetDraft, index: number): Widget {
  return {
    id: draft.id ?? -(index + 1),
    type: draft.type,
    title: draft.title,
    layout: draft.layout,
    config: buildWidgetPayload(draft).config,
    enabled: draft.enabled,
    order: draft.order,
  };
}

export function getWidgetValidationMessage(draft: WidgetDraft): string {
  if (!draft.layout.trim()) {
    return 'Widget layout is required.';
  }
  if (draft.title.length > 255) {
    return 'Widget title must be at most 255 characters.';
  }
  const url = draft.type === 'embed' ? draft.embedUrl : draft.type === 'link' ? draft.linkUrl : '';
  const normalized = url.trim() ? normalizeHttpUrl(url) : '';
  if (normalized === null) {
    return 'Enter a valid HTTP or HTTPS URL.';
  }
  // Browsers refuse to frame plain http on an https page, and the server rejects it.
  if (draft.type === 'embed' && normalized.startsWith('http:')) {
    return 'Embeds need an https:// URL.';
  }
  return '';
}

export function normalizeWidgetType(type: string): WidgetType {
  if (
    type === 'embed' ||
    type === 'map' ||
    type === 'link' ||
    type === 'user-settings' ||
    type === 'admin-settings' ||
    type === 'signin' ||
    type === 'signup'
  ) {
    return type;
  }
  return 'embed';
}

export function normalizeHttpUrl(raw: string): string | null {
  const trimmed = raw.trim();
  if (trimmed.length === 0) {
    return null;
  }

  const hasScheme = /^[a-zA-Z][a-zA-Z0-9+.-]*:/.test(trimmed);
  const candidate = hasScheme ? trimmed : `https://${trimmed}`;

  try {
    const parsed = new URL(candidate);
    if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
      return null;
    }
    return parsed.toString();
  } catch {
    return null;
  }
}
