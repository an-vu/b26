import { AtmosphereParticles } from './atmosphere-particles';

describe('Atmosphere particle fields', () => {
  it('creates particles only for the patterns that draw them', () => {
    const atmosphere = new AtmosphereParticles();
    for (const pattern of ['snow', 'rainfall', 'sakura', 'wave', 'bokeh'] as const) {
      expect(atmosphere.particles(pattern, 'heavy').length, pattern).toBeGreaterThan(0);
    }
    // Canvas patterns and the older CSS-only backgrounds would only get invisible elements.
    for (const pattern of ['none', 'dots', 'diagonal', 'reverse-diagonal', 'stripes', 'checkered', 'grid', 'lava', 'stars'] as const) {
      expect(atmosphere.particles(pattern, 'heavy'), pattern).toHaveLength(0);
    }
    expect(atmosphere.particles('dots', 'light')).toBe(atmosphere.particles('stripes', 'heavy'));
  });

  it('keeps small snow at every intensity while increasing the share of large flakes', () => {
    const atmosphere = new AtmosphereParticles();
    const largeShares = (['light', 'medium', 'heavy'] as const).map(level => {
      const particles = atmosphere.particles('snow', level);
      expect(particles.some(p => p.size < 2.1)).toBe(true);
      expect(particles.some(p => p.size > 2.5 && p.size < 4.6)).toBe(true);
      expect(particles.some(p => p.size >= 6)).toBe(true);
      expect(atmosphere.particles('snow', level)).toBe(particles);
      return particles.filter(p => p.size >= 6).length / particles.length;
    });
    expect(largeShares[1]).toBeGreaterThan(largeShares[0]);
    expect(largeShares[2]).toBeGreaterThan(largeShares[1]);
    expect(largeShares[2]).toBeLessThan(.4);
  });
});
