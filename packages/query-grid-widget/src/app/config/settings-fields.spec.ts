import type { FormlyFieldConfig } from '@ngx-formly/core';
import { labelArrayFields } from './settings-fields';

describe('labelArrayFields', () => {
  it('names the fields of array rows, whose visible labels the array template hides', () => {
    const fields: FormlyFieldConfig[] = [
      { key: 'title', type: 'input', props: { label: 'Title' } },
      {
        key: 'values',
        type: 'array',
        fieldArray: {
          fieldGroup: [
            { key: 'value', type: 'input', props: { label: 'Value' } },
            {
              key: 'tone',
              type: 'select',
              props: { label: 'Color', attributes: { 'data-x': '1' } },
            },
          ],
        },
      },
    ];

    const result = labelArrayFields(fields, (text) => `de:${text}`);
    const row = result[1].fieldArray as FormlyFieldConfig;

    expect(row.fieldGroup?.[0].props?.attributes).toEqual({ 'aria-label': 'de:Value' });
    expect(row.fieldGroup?.[1].props?.attributes).toEqual({
      'data-x': '1',
      'aria-label': 'de:Color',
    });
    // outside arrays the visible label names the field
    expect(result[0].props?.attributes).toBeUndefined();
  });
});
