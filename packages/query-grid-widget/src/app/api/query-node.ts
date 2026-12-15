/**
 * What a filter type returns: a small query tree, never a query string. The widget checks
 * every node (operators, paths, values, size) before it turns the tree into an inventory
 * query, and always ANDs it with the widget's base query.
 */
export type QueryNode = ComparisonQueryNode | HasQueryNode | GroupQueryNode | NotQueryNode;

export type ComparisonOperator = 'eq' | 'ne' | 'gt' | 'ge' | 'lt' | 'le';

export type QueryValue = string | number | boolean;

export interface ComparisonQueryNode {
  op: ComparisonOperator;
  /** Property path, e.g. `['c8y_Hardware', 'model']`. */
  path: string[];
  /**
   * `eq` / `ne` match strings with `*` as a wildcard. `gt`, `ge`, `lt` and `le` compare
   * numbers, or ISO dates on a date path (`[...path, 'date']`).
   */
  value: QueryValue;
}

/** The property exists. */
export interface HasQueryNode {
  op: 'has';
  path: string[];
}

export interface GroupQueryNode {
  op: 'and' | 'or';
  nodes: QueryNode[];
}

export interface NotQueryNode {
  op: 'not';
  node: QueryNode;
}
