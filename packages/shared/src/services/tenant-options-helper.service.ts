import { inject, Injectable } from '@angular/core';
import { FetchClient } from '@c8y/client';

@Injectable()
export class TenantOptionHelperService {
  private fetchClient = inject(FetchClient);

  /**
   * Fetches all tenant options for the given category and returns them as a
   * typed partial object. String values that are valid JSON are automatically
   * parsed; all others are kept as-is.
   *
   * Throws on a failed fetch, so the caller can decide how to surface it.
   *
   * @param category - The tenant option category to retrieve.
   * @returns A promise resolving to a partial object of type `T` whose keys
   *   correspond to the option keys returned by the platform.
   */
  async getOptionsByCategory<T extends object>(category: string): Promise<Partial<T>> {
    const response = (await (
      await this.fetchClient.fetch(`/tenant/options/${category}`)
    ).json()) as Record<string, string>;

    return this.parseTenantOptions<T>(response);
  }

  /**
   * Parses a flat map of tenant option key/value pairs, converting each string
   * value to its native JSON representation where possible. A value that is not
   * valid JSON (e.g. a plain string) is a valid tenant option, not an error, and
   * is kept unchanged.
   *
   * @param options - Raw key/value map returned by the platform.
   * @returns A partial object of type `T` with parsed values.
   */
  private parseTenantOptions<T extends object>(options: Record<string, string>): Partial<T> {
    const parsed: Record<string, unknown> = {};

    for (const [key, value] of Object.entries(options)) {
      try {
        parsed[key] = JSON.parse(value) as unknown;
      } catch {
        parsed[key] = value;
      }
    }

    return parsed as Partial<T>;
  }
}
