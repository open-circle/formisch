import type {
  LazySchemaNode,
  NullishSchemaNode,
  SchemaNode,
} from '../../types/index.ts';

/**
 * Unwraps nullish and lazy schema nodes until a concrete schema node is
 * reached.
 *
 * @param node The schema node to unwrap.
 *
 * @returns The unwrapped schema node.
 */
// @__NO_SIDE_EFFECTS__
export function unwrapSchemaNode(
  node: SchemaNode
): Exclude<SchemaNode, LazySchemaNode | NullishSchemaNode> {
  if (node.kind === 'nullish') {
    return unwrapSchemaNode(node.wrapped);
  }
  if (node.kind === 'lazy') {
    return unwrapSchemaNode(node.getter());
  }
  return node;
}
