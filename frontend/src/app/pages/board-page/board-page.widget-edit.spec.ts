import { describe, expect, it } from 'vitest';
import {
  buildWidgetPayload,
  getWidgetValidationMessage,
  hasDraftChanged,
  toWidgetDraft,
  withWidgetType,
} from './board-page.widget-edit';

const config = { url: 'https://example.com/', imageUrl: '/photo.jpg', description: 'A favorite place' };
const widget = { id: 1, type: 'link', title: 'Trip', layout: 'span-1', config, enabled: true, order: 0 };

describe('Widget drafts', () => {
  it('preserves link images and descriptions through editing while applying URL edits', () => {
    const draft = toWidgetDraft(widget);
    expect(buildWidgetPayload(draft).config).toEqual(config);
    draft.linkUrl = 'https://example.org/';
    expect(buildWidgetPayload(draft).config).toEqual({ ...config, url: 'https://example.org/' });
    draft.linkUrl = '';
    expect(buildWidgetPayload(draft).config).toEqual({ imageUrl: '/photo.jpg', description: 'A favorite place' });
    expect(buildWidgetPayload(withWidgetType(draft, 'map')).config).toEqual({ places: [] });
  });

  it('restores the saved config when a type change is reverted, so nothing is lost on save', () => {
    const original = toWidgetDraft(widget);
    const originals = new Map([[1, original]]);
    const reverted = withWidgetType(withWidgetType(original, 'map', original), 'link', original);
    expect(hasDraftChanged(reverted, originals)).toBe(false);
    expect(buildWidgetPayload(reverted).config).toEqual(config);
  });

  it('requires https for embeds while links may still use http', () => {
    const embed = { ...toWidgetDraft({ ...widget, type: 'embed', config: {} }), embedUrl: 'http://example.com/player' };
    expect(getWidgetValidationMessage(embed)).toBe('Embeds need an https:// URL.');
    expect(getWidgetValidationMessage({ ...embed, embedUrl: 'HTTP://Example.com' })).toBe('Embeds need an https:// URL.');
    expect(getWidgetValidationMessage({ ...embed, embedUrl: 'https://example.com/player' })).toBe('');
    expect(getWidgetValidationMessage({ ...embed, embedUrl: 'example.com/player' })).toBe('');
    expect(getWidgetValidationMessage({ ...embed, embedUrl: '  ' })).toBe('');
    expect(getWidgetValidationMessage({ ...embed, embedUrl: 'javascript:alert(1)' })).toBe('Enter a valid HTTP or HTTPS URL.');
    expect(getWidgetValidationMessage({ ...toWidgetDraft(widget), linkUrl: 'http://example.com/' })).toBe('');
  });

  it('counts a config-only difference as a change', () => {
    const original = toWidgetDraft(widget);
    const originals = new Map([[1, original]]);
    expect(hasDraftChanged({ ...original, config: {} }, originals)).toBe(true);
    expect(hasDraftChanged({ ...original, config: { ...config } }, originals)).toBe(false);
  });
});
