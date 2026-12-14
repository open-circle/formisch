import * as v from 'valibot';
import { describe, expect, test } from 'vitest';
import type { Schema } from '../../types/index.ts';
import { findFunctionPaths } from '../../vitest/index.ts';
import { describeValibotSchema } from './describeValibotSchema.ts';

describe('describeValibotSchema', () => {
  describe('object schemas', () => {
    test('should describe object entries', () => {
      const node = describeValibotSchema(
        v.object({ name: v.string(), age: v.number() })
      );
      expect(node).toStrictEqual({
        kind: 'object',
        entries: Object.assign(Object.create(null), {
          name: { kind: 'value', type: 'string' },
          age: { kind: 'value', type: 'number' },
        }),
      });
    });

    test('should describe loose and strict objects', () => {
      expect(
        describeValibotSchema(v.looseObject({ name: v.string() })).kind
      ).toBe('object');
      expect(
        describeValibotSchema(v.strictObject({ name: v.string() })).kind
      ).toBe('object');
    });

    test('should keep entry order', () => {
      const node = describeValibotSchema(
        v.object({ b: v.string(), a: v.string(), c: v.string() })
      );
      expect(node.kind === 'object' && Object.keys(node.entries)).toStrictEqual(
        ['b', 'a', 'c']
      );
    });

    test('should not resolve inherited properties as entries', () => {
      const node = describeValibotSchema(v.object({ name: v.string() }));
      expect(node.kind === 'object' && node.entries.constructor).toBe(
        undefined
      );
      expect(node.kind === 'object' && node.entries.toString).toBe(undefined);
    });

    test('should store a `__proto__` entry as own entry', () => {
      const node = describeValibotSchema(
        v.object({ ['__proto__']: v.string() })
      );
      expect(node.kind).toBe('object');
      if (node.kind === 'object') {
        expect(Object.keys(node.entries)).toStrictEqual(['__proto__']);
        expect(Object.getPrototypeOf(node.entries)).toBe(null);
      }
    });
  });

  describe('array and tuple schemas', () => {
    test('should describe array item', () => {
      expect(describeValibotSchema(v.array(v.string()))).toStrictEqual({
        kind: 'array',
        item: { kind: 'value', type: 'string' },
      });
    });

    test('should describe tuple items', () => {
      const expected = {
        kind: 'tuple',
        items: [
          { kind: 'value', type: 'string' },
          { kind: 'value', type: 'number' },
        ],
      };
      expect(
        describeValibotSchema(v.tuple([v.string(), v.number()]))
      ).toStrictEqual(expected);
      expect(
        describeValibotSchema(v.looseTuple([v.string(), v.number()]))
      ).toStrictEqual(expected);
      expect(
        describeValibotSchema(v.strictTuple([v.string(), v.number()]))
      ).toStrictEqual(expected);
    });
  });

  describe('value schemas', () => {
    test('should describe known value types', () => {
      expect(describeValibotSchema(v.string())).toStrictEqual({
        kind: 'value',
        type: 'string',
      });
      expect(describeValibotSchema(v.number())).toStrictEqual({
        kind: 'value',
        type: 'number',
      });
      expect(describeValibotSchema(v.boolean())).toStrictEqual({
        kind: 'value',
        type: 'boolean',
      });
      expect(describeValibotSchema(v.date())).toStrictEqual({
        kind: 'value',
        type: 'date',
      });
      expect(describeValibotSchema(v.bigint())).toStrictEqual({
        kind: 'value',
        type: 'bigint',
      });
    });

    test('should describe piped schema by its base type', () => {
      expect(
        describeValibotSchema(v.pipe(v.string(), v.email()))
      ).toStrictEqual({ kind: 'value', type: 'string' });
    });

    test('should describe other schemas as unknown value', () => {
      expect(describeValibotSchema(v.picklist(['a', 'b']))).toStrictEqual({
        kind: 'value',
        type: 'unknown',
      });
      expect(describeValibotSchema(v.literal('a'))).toStrictEqual({
        kind: 'value',
        type: 'unknown',
      });
      expect(describeValibotSchema(v.file())).toStrictEqual({
        kind: 'value',
        type: 'unknown',
      });
    });
  });

  describe('wrapper schemas', () => {
    test('should describe nullish wrappers', () => {
      for (const schema of [
        v.exactOptional(v.string()),
        v.nullable(v.string()),
        v.nullish(v.string()),
        v.optional(v.string()),
        v.undefinedable(v.string()),
      ]) {
        const node = describeValibotSchema(schema);
        expect(node.kind).toBe('nullish');
        if (node.kind === 'nullish') {
          expect(node.wrapped).toStrictEqual({ kind: 'value', type: 'string' });
          expect(node.default).toBeUndefined();
        }
      }
    });

    test('should store static default as value', () => {
      expect(
        describeValibotSchema(v.optional(v.string(), 'foo'))
      ).toStrictEqual({
        kind: 'nullish',
        wrapped: { kind: 'value', type: 'string' },
        default: 'foo',
      });
    });

    test('should keep dynamic default as function', () => {
      const getDefault = (): number => 1;
      const node = describeValibotSchema(v.optional(v.number(), getDefault));
      expect(node.kind === 'nullish' && node.default).toBe(getDefault);
    });

    test('should omit non-nullish wrappers', () => {
      const expected = { kind: 'value', type: 'string' };
      expect(describeValibotSchema(v.nonNullable(v.string()))).toStrictEqual(
        expected
      );
      expect(describeValibotSchema(v.nonNullish(v.string()))).toStrictEqual(
        expected
      );
      expect(describeValibotSchema(v.nonOptional(v.string()))).toStrictEqual(
        expected
      );
    });

    test('should keep outer nullish wrapper of non-nullish wrapper', () => {
      const node = describeValibotSchema(v.optional(v.nonOptional(v.string())));
      expect(node.kind).toBe('nullish');
      expect(node.kind === 'nullish' && node.wrapped).toStrictEqual({
        kind: 'value',
        type: 'string',
      });
    });
  });

  describe('option schemas', () => {
    test('should describe union, variant and intersect options', () => {
      const a = v.object({ type: v.literal('a'), a: v.string() });
      const b = v.object({ type: v.literal('b'), b: v.number() });
      for (const schema of [
        v.union([a, b]),
        v.variant('type', [a, b]),
        v.intersect([a, b]),
      ]) {
        expect(describeValibotSchema(schema)).toStrictEqual({
          kind: 'options',
          options: [describeValibotSchema(a), describeValibotSchema(b)],
        });
      }
    });
  });

  describe('lazy schemas', () => {
    test('should resolve lazy schema on demand', () => {
      const node = describeValibotSchema(v.lazy(() => v.string()));
      expect(node.kind).toBe('lazy');
      expect(node.kind === 'lazy' && node.getter()).toStrictEqual({
        kind: 'value',
        type: 'string',
      });
    });

    test('should describe recursive schema without infinite recursion', () => {
      type Node = { children: Node[] };
      const NodeSchema: v.GenericSchema<Node> = v.object({
        children: v.array(v.lazy(() => NodeSchema)),
      });
      const node = describeValibotSchema(
        NodeSchema as v.GenericSchema<Record<string, unknown>>
      );
      if (node.kind !== 'object') throw new Error('Expected object');
      const children = node.entries.children;
      if (children.kind !== 'array') throw new Error('Expected array');
      if (children.item.kind !== 'lazy') throw new Error('Expected lazy');
      expect(children.item.getter()).toBe(node);
    });
  });

  describe('unsupported schemas', () => {
    test('should describe unsupported schemas', () => {
      expect(
        describeValibotSchema(v.record(v.string(), v.string()))
      ).toStrictEqual({ kind: 'unsupported', type: 'record' });
      expect(
        describeValibotSchema(v.objectWithRest({}, v.string()))
      ).toStrictEqual({ kind: 'unsupported', type: 'object_with_rest' });
      expect(
        describeValibotSchema(v.tupleWithRest([], v.string()))
      ).toStrictEqual({ kind: 'unsupported', type: 'tuple_with_rest' });
      expect(describeValibotSchema(v.promise())).toStrictEqual({
        kind: 'unsupported',
        type: 'promise',
      });
    });
  });

  describe('caching', () => {
    test('should return same node for same schema', () => {
      const schema = v.object({ name: v.string() });
      expect(describeValibotSchema(schema)).toBe(describeValibotSchema(schema));
    });

    test('should share nodes of shared child schemas', () => {
      const child = v.object({ name: v.string() });
      const node = describeValibotSchema(v.object({ a: child, b: child }));
      expect(node.kind === 'object' && node.entries.a).toBe(
        node.kind === 'object' && node.entries.b
      );
    });
  });

  describe('JSON copy of schema', () => {
    // Hint: Qwik passes a JSON copy of the schema to the form store, which
    // keeps the structure and static defaults but drops functions.
    test('should describe structure and static default of JSON copy', () => {
      const schema = JSON.parse(
        JSON.stringify(
          v.object({
            name: v.optional(v.string(), 'foo'),
            tags: v.array(v.string()),
          })
        )
      ) as Schema;
      const node = describeValibotSchema(schema);
      if (node.kind !== 'object') throw new Error('Expected object');
      const name = node.entries.name;
      expect(name.kind === 'nullish' && name.default).toBe('foo');
      expect(node.entries.tags).toStrictEqual({
        kind: 'array',
        item: { kind: 'value', type: 'string' },
      });
    });

    test('should describe lazy schema of JSON copy as unsupported', () => {
      const schema = JSON.parse(
        JSON.stringify(v.object({ name: v.lazy(() => v.string()) }))
      ) as Schema;
      const node = describeValibotSchema(schema);
      expect(node.kind === 'object' && node.entries.name).toStrictEqual({
        kind: 'unsupported',
        type: 'lazy',
      });
    });

    test('should describe JSON copy without functions', () => {
      // Hint: Qwik cannot serialize plain functions, so the schema nodes that
      // the form store keeps must be plain data
      const schema = JSON.parse(
        JSON.stringify(
          v.object({
            name: v.optional(v.string(), 'foo'),
            date: v.optional(v.date(), () => new Date()),
            user: v.nullish(v.object({ age: v.optional(v.number()) })),
            items: v.array(
              v.lazy(() => v.object({ label: v.optional(v.string()) }))
            ),
            option: v.union([v.string(), v.optional(v.number(), 1)]),
          })
        )
      ) as Schema;
      expect(findFunctionPaths(describeValibotSchema(schema))).toStrictEqual(
        []
      );
    });
  });
});
