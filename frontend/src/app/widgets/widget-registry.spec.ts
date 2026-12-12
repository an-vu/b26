import { getTileLayoutClass, getWidgetFootprint } from '../utils/widget-layout.util';
import { EmbedWidgetComponent } from './embed-widget/embed-widget';
import { UnknownWidgetComponent } from './unknown-widget/unknown-widget';
import { widgetComponentFor } from './widget-registry';

describe('Widget type and layout lookups', () => {
  // Names every JavaScript object inherits; a plain object lookup would "find" them.
  const inherited = ['constructor', 'toString', 'hasOwnProperty', '__proto__', 'valueOf'];

  it('falls back to the unknown widget for types that are not registered', () => {
    expect(widgetComponentFor('embed')).toBe(EmbedWidgetComponent);
    for (const type of ['guestbook', '', ...inherited]) expect(widgetComponentFor(type), type).toBe(UnknownWidgetComponent);
  });

  it('falls back to the 1×1 footprint for layouts that are not known', () => {
    expect(getWidgetFootprint('span-2x2')).toEqual([2, 2]);
    expect(getTileLayoutClass('span-2x2')).toBe('tile-span-2x2');
    for (const layout of ['span-9', '', ...inherited]) {
      expect(getWidgetFootprint(layout), layout).toEqual([1, 1]);
      expect(getTileLayoutClass(layout), layout).toBe('tile-span-1');
    }
  });
});
