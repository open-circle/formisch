import { describe, expect, test } from 'vitest';
import type { SchemaNode } from '../../types/index.ts';
import { unwrapSchemaNode } from './unwrapSchemaNode.ts';

describe('unwrapSchemaNode', () => {
  const value: SchemaNode = { kind: 'value', type: 'string' };

  test('should return concrete node unchanged', () => {
    expect(unwrapSchemaNode(value)).toBe(value);
    const object: SchemaNode = { kind: 'object', entries: {} };
    expect(unwrapSchemaNode(object)).toBe(object);
  });

  test('should unwrap nullish node', () => {
    expect(
      unwrapSchemaNode({
        kind: 'nullish',
        wrapped: value,
        getDefault: () => undefined,
      })
    ).toBe(value);
  });

  test('should unwrap lazy node', () => {
    expect(unwrapSchemaNode({ kind: 'lazy', getter: () => value })).toBe(value);
  });

  test('should unwrap nested nullish and lazy nodes', () => {
    expect(
      unwrapSchemaNode({
        kind: 'lazy',
        getter: () => ({
          kind: 'nullish',
          wrapped: { kind: 'lazy', getter: () => value },
          getDefault: () => undefined,
        }),
      })
    ).toBe(value);
  });

  test('should not unwrap options node', () => {
    const options: SchemaNode = { kind: 'options', options: [value] };
    expect(unwrapSchemaNode(options)).toBe(options);
  });
});
