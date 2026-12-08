/**
 * Value type of a value schema node.
 *
 * Hint: The value type is used to look up the empty input of a required field
 * and to decode form data. Every other schema type (e.g. a picklist or file)
 * is described as `unknown`.
 */
export type SchemaValueType =
  | 'string'
  | 'number'
  | 'boolean'
  | 'date'
  | 'bigint'
  | 'unknown';

/**
 * Object schema node interface.
 */
export interface ObjectSchemaNode {
  /**
   * The kind of schema node.
   */
  readonly kind: 'object';
  /**
   * The entries of the object, keyed by property name.
   *
   * Hint: The record has no prototype, so property names like `__proto__` or
   * `constructor` never resolve to inherited values.
   */
  readonly entries: Readonly<Record<string, SchemaNode>>;
}

/**
 * Array schema node interface. Describes a dynamic array whose items share a
 * single item schema.
 */
export interface ArraySchemaNode {
  /**
   * The kind of schema node.
   */
  readonly kind: 'array';
  /**
   * The schema node of each item.
   */
  readonly item: SchemaNode;
}

/**
 * Tuple schema node interface. Describes an array with a fixed number of
 * items, each with its own schema.
 */
export interface TupleSchemaNode {
  /**
   * The kind of schema node.
   */
  readonly kind: 'tuple';
  /**
   * The schema nodes of the items.
   */
  readonly items: readonly SchemaNode[];
}

/**
 * Value schema node interface. Describes a leaf field.
 */
export interface ValueSchemaNode {
  /**
   * The kind of schema node.
   */
  readonly kind: 'value';
  /**
   * The value type of the field.
   */
  readonly type: SchemaValueType;
}

/**
 * Nullish schema node interface. Describes a wrapper that accepts `null` or
 * `undefined` (e.g. optional or nullable) and may provide a default.
 */
export interface NullishSchemaNode {
  /**
   * The kind of schema node.
   */
  readonly kind: 'nullish';
  /**
   * The schema node of the wrapped schema.
   */
  readonly wrapped: SchemaNode;
  /**
   * The default value, or `undefined` if there is none. A function is called
   * to compute a dynamic default (e.g. the current date) each time a field is
   * initialized.
   *
   * Hint: A static default is stored as a value instead of a function, so that
   * schema nodes stay serializable. Qwik serializes the form store and cannot
   * serialize plain functions.
   */
  readonly default?: unknown;
}

/**
 * Options schema node interface. Describes a union, variant or intersection,
 * whose options share a single field store per key.
 */
export interface OptionsSchemaNode {
  /**
   * The kind of schema node.
   */
  readonly kind: 'options';
  /**
   * The schema nodes of the options.
   */
  readonly options: readonly SchemaNode[];
}

/**
 * Lazy schema node interface. Describes a recursive schema whose structure is
 * only resolved on demand.
 *
 * Hint: The getter is a function, so a lazy node cannot be serialized. A lazy
 * schema without getter (e.g. in the JSON copy of a schema that Qwik uses) is
 * described as unsupported instead.
 */
export interface LazySchemaNode {
  /**
   * The kind of schema node.
   */
  readonly kind: 'lazy';
  /**
   * Returns the schema node of the resolved schema.
   */
  readonly getter: () => SchemaNode;
}

/**
 * Unsupported schema node interface. Describes a schema that cannot be used
 * as a form field (e.g. a record), so that an error is only thrown when a
 * field store is initialized for it.
 */
export interface UnsupportedSchemaNode {
  /**
   * The kind of schema node.
   */
  readonly kind: 'unsupported';
  /**
   * The name of the unsupported schema type, used in the error message.
   */
  readonly type: string;
}

/**
 * Schema node type.
 *
 * A schema node is a library-independent description of a schema's structure.
 * The core reads it to initialize field stores and to decode form data, so it
 * never has to inspect schemas of a specific library.
 */
export type SchemaNode =
  | ObjectSchemaNode
  | ArraySchemaNode
  | TupleSchemaNode
  | ValueSchemaNode
  | NullishSchemaNode
  | OptionsSchemaNode
  | LazySchemaNode
  | UnsupportedSchemaNode;
