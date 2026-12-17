import type { FormlyFieldConfig } from '@ngx-formly/core';

/**
 * The SDK's Formly `array` template shows the labels of a row's fields once, as column
 * titles, and hides them on the fields: screen readers then find unnamed inputs. This gives
 * every field inside an array its translated label as `aria-label`, for the built-in types
 * and those of other plugins alike. Returns new field configs; the input is not changed.
 */
export function labelArrayFields(
  fields: FormlyFieldConfig[],
  translate: (text: string) => string,
  inArray = false
): FormlyFieldConfig[] {
  return fields.map((field) => {
    const copy: FormlyFieldConfig = { ...field };
    const label = field.props?.label;

    if (inArray && typeof label === 'string' && label) {
      copy.props = {
        ...field.props,
        attributes: { ...(field.props?.attributes ?? {}), 'aria-label': translate(label) },
      };
    }

    if (field.fieldGroup) {
      copy.fieldGroup = labelArrayFields(field.fieldGroup, translate, inArray);
    }

    if (field.fieldArray && typeof field.fieldArray === 'object') {
      [copy.fieldArray] = labelArrayFields([field.fieldArray], translate, true);
    }

    return copy;
  });
}
