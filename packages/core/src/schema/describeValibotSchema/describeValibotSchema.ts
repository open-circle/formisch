import type { Schema, SchemaNode } from '../../types/index.ts';

/**
 * Valibot schema interface with the structural properties that are read while
 * describing a schema.
 */
interface ValibotSchema {
  readonly type: string;
  readonly wrapped?: ValibotSchema;
  readonly getter?: (input: undefined) => ValibotSchema;
  readonly entries?: Record<string, ValibotSchema>;
  readonly item?: ValibotSchema;
  readonly items?: ValibotSchema[];
  readonly options?: ValibotSchema[];
  readonly default?: unknown;
}

/**
 * Cache of already described schemas.
 *
 * Hint: Schemas are usually defined once at module level, so caching avoids
 * describing the same schema again for each form and each decoded request.
 */
const cache = new WeakMap<object, SchemaNode>();

/**
 * Creates the schema node of a Valibot schema without using the cache for the
 * schema itself.
 *
 * @param schema The Valibot schema to describe.
 *
 * @returns The schema node.
 */
function createSchemaNode(schema: ValibotSchema): SchemaNode {
  switch (schema.type) {
    // Objects are described with their entries
    case 'object':
    case 'loose_object':
    case 'strict_object': {
      // Hint: A record without prototype is used so that an entry named
      // `__proto__` is stored as an own property instead of replacing the
      // prototype of the record.
      const entries: Record<string, SchemaNode> = Object.create(null);
      for (const key in schema.entries) {
        entries[key] = describeValibotSchema(schema.entries[key] as Schema);
      }
      return { kind: 'object', entries };
    }

    // Dynamic arrays are described with their item
    case 'array':
      return {
        kind: 'array',
        item: describeValibotSchema(schema.item as Schema),
      };

    // Tuples are described with their fixed items
    case 'tuple':
    case 'loose_tuple':
    case 'strict_tuple':
      return {
        kind: 'tuple',
        items: schema.items!.map((item) =>
          describeValibotSchema(item as Schema)
        ),
      };

    // Wrappers that accept `null` or `undefined` keep their default
    // Hint: The default is copied as is, so a static default stays a value and
    // the node only contains a function if the default itself is one.
    case 'exact_optional':
    case 'nullable':
    case 'nullish':
    case 'optional':
    case 'undefinedable':
      return {
        kind: 'nullish',
        wrapped: describeValibotSchema(schema.wrapped as Schema),
        default: schema.default,
      };

    // Wrappers that reject `null` or `undefined` do not change the structure
    // Hint: An outer nullish wrapper still applies, so for example
    // `v.optional(v.nonOptional(v.string()))` keeps the field at `undefined`.
    case 'non_nullable':
    case 'non_nullish':
    case 'non_optional':
      return describeValibotSchema(schema.wrapped as Schema);

    // Unions, variants and intersections are described with their options
    case 'intersect':
    case 'union':
    case 'variant':
      return {
        kind: 'options',
        options: schema.options!.map((option) =>
          describeValibotSchema(option as Schema)
        ),
      };

    // Lazy schemas are resolved on demand to support recursive schemas
    // Hint: A lazy schema without getter (e.g. in the JSON copy of a schema
    // that Qwik uses) cannot be resolved and is therefore unsupported.
    case 'lazy': {
      const getter = schema.getter;
      if (!getter) {
        return { kind: 'unsupported', type: 'lazy' };
      }
      return {
        kind: 'lazy',
        getter: () => describeValibotSchema(getter(undefined) as Schema),
      };
    }

    // Schemas that cannot be represented by field stores
    case 'object_with_rest':
    case 'record':
    case 'tuple_with_rest':
    case 'promise':
      return { kind: 'unsupported', type: schema.type };

    // Value types that have an empty input or are decoded from form data
    case 'string':
    case 'number':
    case 'boolean':
    case 'date':
    case 'bigint':
      return { kind: 'value', type: schema.type };

    // Every other schema is a value field of unknown type
    default:
      return { kind: 'value', type: 'unknown' };
  }
}

/**
 * Describes the structure of a Valibot schema as a library-independent schema
 * node. The core reads the schema node to initialize field stores and to
 * decode form data.
 *
 * Hint: This is currently the only place where the structure of a Valibot
 * schema is inspected. It is intended to become the Valibot adapter once other
 * schema libraries are supported.
 *
 * @param schema The Valibot schema to describe.
 *
 * @returns The schema node.
 */
// @__NO_SIDE_EFFECTS__
export function describeValibotSchema(schema: Schema): SchemaNode {
  let node = cache.get(schema);
  if (!node) {
    node = createSchemaNode(schema as unknown as ValibotSchema);
    cache.set(schema, node);
  }
  return node;
}
