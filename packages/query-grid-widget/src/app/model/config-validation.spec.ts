import { validateConfig } from './config-validation';
import { defaultConfig } from './query-grid-config';

describe('validateConfig', () => {
  it('accepts the default configuration', () => {
    const { config, errors } = validateConfig(defaultConfig());

    expect(errors).toEqual([]);
    expect(config?.columns.length).toBe(3);
  });

  it('applies defaults to a minimal configuration', () => {
    const { config } = validateConfig({
      baseQuery: "type eq 'x'",
      columns: [{ id: 'name', header: 'Name', path: ['name'], type: 'text' }],
    });

    expect(config).toEqual(
      jasmine.objectContaining({ assetScope: 'none', pageSize: 25, showSearch: true })
    );
    expect(config?.columns[0]).toEqual(
      jasmine.objectContaining({ config: {}, sortable: true, searchable: false })
    );
  });

  it('rejects a base query that does not parse or uses has() on a standard property', () => {
    expect(validateConfig({ ...defaultConfig(), baseQuery: "type eq 'x" }).errors).toContain(
      'The base query cannot be parsed.'
    );
    expect(validateConfig({ ...defaultConfig(), baseQuery: 'has(type)' }).errors[0]).toMatch(
      /has\(type\)/
    );
  });

  it('rejects invalid paths, duplicate ids and bad page sizes', () => {
    const config = defaultConfig();

    config.columns[1].path = ["name') or (x"];
    config.columns[2].id = config.columns[0].id;
    config.pageSize = 5000;

    const { errors } = validateConfig(config);

    expect(errors.some((e) => e.includes('property path'))).toBeTrue();
    expect(errors.some((e) => e.includes('repeats the id'))).toBeTrue();
    expect(errors.some((e) => e.includes('page size'))).toBeTrue();
  });

  it('T5 (OWASP API4): rejects oversized settings at save and at load', () => {
    const config = defaultConfig();

    config.columns[1].filter = {
      type: 'select',
      config: { options: Array.from({ length: 200 }, (_, i) => ({ value: `v${i}` })) },
    };

    expect(
      validateConfig(config).errors.some((e) => e.includes('more than 50 entries'))
    ).toBeTrue();
    expect(validateConfig(config).config).toBeNull();
  });

  it('accepts only the page sizes the data grid offers', () => {
    // c8y-data-grid resets any other page size to 25
    expect(validateConfig({ ...defaultConfig(), pageSize: 50 }).errors).toEqual([]);
    expect(validateConfig({ ...defaultConfig(), pageSize: 10 }).errors[0]).toMatch(/25, 50 or 100/);
  });

  it('rejects settings that are not plain JSON', () => {
    const config = defaultConfig();

    config.columns[0].config = { fn: () => 1 };

    expect(validateConfig(config).errors.some((e) => e.includes('not JSON'))).toBeTrue();
  });
});
