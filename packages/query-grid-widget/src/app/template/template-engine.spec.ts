import {
  intlFormatters,
  parseTemplate,
  readPath,
  renderTemplate,
  TemplateError,
} from './template-engine';

describe('template engine', () => {
  const formatters = intlFormatters('en-US');
  const row = {
    id: '42',
    name: 'Pump <b>7</b>',
    status: 'ok',
    c8y_Battery: { level: 89.456, unit: '%' },
    lastUpdated: '2026-03-04T05:06:07.000Z',
  };
  const render = (template: string, options?: { encodeValues?: boolean }) =>
    renderTemplate(template, row, formatters, options);

  it('fills in nested properties and formatters', () => {
    expect(render('{c8y_Battery.level|number:1} {c8y_Battery.unit}')).toBe('89.5 %');
    expect(render('{status|upper}')).toBe('OK');
    expect(render('{missing|default:"–"}')).toBe('–');
    expect(render('{status|map:{"ok":"Running","err":"Stopped"}}')).toBe('Running');
    expect(render('{lastUpdated|date:short}')).toContain('3/4/26');
  });

  it('keeps literal braces', () => {
    expect(render('{{id}} = {id}')).toBe('{id} = 42');
  });

  it('T1 stored XSS (ASVS V5.3.3): returns markup in values as plain text', () => {
    // the result is bound with text interpolation, never as HTML
    expect(render('{name}')).toBe('Pump <b>7</b>');
  });

  it('percent-encodes values for routes', () => {
    expect(render('#/device/{name}', { encodeValues: true })).toBe(
      '#/device/Pump%20%3Cb%3E7%3C%2Fb%3E'
    );
  });

  it('reads own properties only', () => {
    expect(readPath({}, ['constructor'])).toBeUndefined();
    expect(readPath({ a: { b: 1 } }, ['a', 'b'])).toBe(1);
  });

  it('rejects broken templates, unknown formatters and odd paths', () => {
    expect(() => parseTemplate('{name')).toThrowError(TemplateError);
    expect(() => parseTemplate('name}')).toThrowError(TemplateError);
    expect(() => parseTemplate('{name|script}')).toThrowError(TemplateError, /Unknown formatter/);
    expect(() => parseTemplate('{__proto__.x}')).toThrowError(TemplateError);
    expect(() => parseTemplate('{a b}')).toThrowError(TemplateError);
    expect(() => parseTemplate('{x|map:[1]}')).toThrowError(TemplateError);
  });
});
