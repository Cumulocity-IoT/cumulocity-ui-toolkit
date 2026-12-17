import { sanitizeDisplay } from './sanitize-display';

describe('sanitizeDisplay', () => {
  it('keeps valid models', () => {
    expect(sanitizeDisplay({ kind: 'badge', label: 'On', tone: 'success' })).toEqual({
      kind: 'badge',
      label: 'On',
      tone: 'success',
    });
    expect(sanitizeDisplay({ kind: 'link', text: 'Pump', route: '#/device/42' })).toEqual({
      kind: 'link',
      text: 'Pump',
      route: '#/device/42',
    });
  });

  describe('T6 display model abuse (ASVS V5.1.5)', () => {
    it('renders links to anything but an application route as text', () => {
      for (const route of [
        'javascript:alert(1)',
        'https://evil.example',
        '//evil.example',
        '#/device/1" onmouseover="x',
        'data:text/html,x',
      ]) {
        expect(sanitizeDisplay({ kind: 'link', text: 'x', route }))
          .withContext(route)
          .toEqual({ kind: 'text', text: 'x' });
      }
    });
  });

  it('drops unknown kinds, unknown tones and odd icon names', () => {
    expect(sanitizeDisplay({ kind: 'html', html: '<img>' })).toBeNull();
    expect(sanitizeDisplay({ kind: 'badge', label: 'x', tone: 'red; background:url(x)' })).toEqual({
      kind: 'badge',
      label: 'x',
      tone: 'default',
    });
    expect(sanitizeDisplay({ kind: 'icon', icon: 'x" onclick="y' })).toBeNull();
  });

  it('clamps progress and bounds composites', () => {
    expect(sanitizeDisplay({ kind: 'progress', percent: 250 })).toEqual({
      kind: 'progress',
      percent: 100,
    });

    const deep = {
      kind: 'composite',
      parts: [
        { kind: 'composite', parts: [{ kind: 'composite', parts: [{ kind: 'text', text: 'x' }] }] },
      ],
    };

    expect(sanitizeDisplay(deep)).toBeNull();
  });
});
