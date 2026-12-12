import { foregroundColor, hexChannels } from './appearance-values';

describe('Text color for a background', () => {
  it('reads every hex notation, with or without transparency', () => {
    expect(hexChannels('#3185fc')).toEqual([0x31, 0x85, 0xfc]);
    expect(hexChannels('#3185FC80')).toEqual([0x31, 0x85, 0xfc]);
    expect(hexChannels('#abc')).toEqual([0xaa, 0xbb, 0xcc]);
    expect(hexChannels('#abcd')).toEqual([0xaa, 0xbb, 0xcc]);
    for (const other of ['', '#12', '#12345', 'rgb(0, 0, 0)', 'black', '#gggggg']) expect(hexChannels(other), other).toBeNull();
  });

  it('picks light text on dark backgrounds and dark text on light ones in any notation', () => {
    expect(foregroundColor('#000000')).toBe('#f9f8f6');
    expect(foregroundColor('#000')).toBe('#f9f8f6');
    expect(foregroundColor('#00000080')).toBe('#f9f8f6');
    expect(foregroundColor('#ffffff')).toBe('#30302e');
    expect(foregroundColor('#FFF')).toBe('#30302e');
    expect(foregroundColor('#3185fc')).toBe('#f9f8f6');
  });

  it('uses the default paper, and so dark text, for a color it cannot read', () => {
    for (const other of ['', 'black', 'rgb(0, 0, 0)']) expect(foregroundColor(other), other).toBe('#30302e');
  });
});
