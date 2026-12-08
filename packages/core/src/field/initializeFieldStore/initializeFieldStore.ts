import { createId, createSignal, framework } from '../../framework/index.ts';
import type {
  EmptyInput,
  FieldElement,
  InternalFieldStore,
  InternalFormStore,
  Path,
  SchemaNode,
} from '../../types/index.ts';

/**
 * Initializes a field store recursively based on the schema structure. Handles
 * array, object, and value schemas, setting up all necessary signals and
 * children. Supports wrapped schemas and schema options.
 *
 * @param internalFormStore The form store providing the empty input config.
 * @param internalFieldStore The partial field store to initialize.
 * @param schema The schema node defining the field structure.
 * @param initialInput The initial input value.
 * @param path The path to the field in the form.
 * @param nullish Whether the schema is wrapped in a nullish schema.
 */
export function initializeFieldStore(
  internalFormStore: InternalFormStore,
  internalFieldStore: Partial<InternalFieldStore>,
  schema: SchemaNode,
  initialInput: unknown,
  path: Path,
  nullish = false
): void {
  // If schema is unsupported, throw error
  if (schema.kind === 'unsupported') {
    throw new Error(`"${schema.type}" schema is not supported`);

    // Otherwise, if schema is lazy, unwrap and initialize
    // Hint: Qwik serializes the form store, so the schema is passed as a JSON
    // copy that cannot hold the getter of a lazy schema.
  } else if (schema.kind === 'lazy') {
    if (framework === 'qwik') {
      throw new Error('"lazy" schema is not supported');
    }
    initializeFieldStore(
      internalFormStore,
      internalFieldStore,
      schema.getter(),
      initialInput,
      path,
      nullish
    );

    // Otherwise, if schema is nullish wrapper, unwrap and initialize
  } else if (schema.kind === 'nullish') {
    initializeFieldStore(
      internalFormStore,
      internalFieldStore,
      schema.wrapped,
      initialInput === undefined ? schema.getDefault() : initialInput,
      path,
      true
    );

    // Otherwise, if schema has options, initialize for each option
  } else if (schema.kind === 'options') {
    // Initialize field store for each schema option
    // Hint: Options share a single field store per key, so per-branch metadata
    // (`schema`, `kind`, `isNullish`) is approximated last-write-wins. A key
    // that differs across branches (e.g. nullish in one, required in another)
    // is therefore not fully represented. See #95 for the long-term fix.
    for (const schemaOption of schema.options) {
      initializeFieldStore(
        internalFormStore,
        internalFieldStore,
        schemaOption,
        initialInput,
        path,
        nullish
      );
    }

    // Otherwise, initialize as concrete schema
  } else {
    // Set basic properties
    internalFieldStore.schema = schema;
    internalFieldStore.name = JSON.stringify(path);
    // Hint: Each field store receives its own freshly built path array (see the
    // `[...path, key]` calls below), so it can be stored directly.
    internalFieldStore.path = path;

    // Store whether property is nullish so resetting can stay consistent
    internalFieldStore.isNullish = nullish;

    // Initialize elements array
    // Hint: `initialElements` and `elements` start as the same array so that
    // `reset` can restore elements that array methods move between field stores
    // (see `initialElements` in the `InternalBaseStore` interface).
    const initialElements: FieldElement[] = [];
    internalFieldStore.initialElements = initialElements;
    internalFieldStore.elements = initialElements;

    // Initialize common signals
    internalFieldStore.errors = createSignal(null);
    internalFieldStore.isTouched = createSignal(false);
    internalFieldStore.isEdited = createSignal(false);
    internalFieldStore.isDirty = createSignal(false);

    // If schema is array or tuple, initialize as array field
    if (schema.kind === 'array' || schema.kind === 'tuple') {
      // If already initialized as different kind, throw error
      if (internalFieldStore.kind && internalFieldStore.kind !== 'array') {
        throw new Error(
          `Store initialized as "${internalFieldStore.kind}" cannot be reinitialized as "array"`
        );
      }

      // Set kind to array
      internalFieldStore.kind = 'array';

      // Initialize array-specific properties
      if (internalFieldStore.kind === 'array') {
        // Initialize children array if not exists
        internalFieldStore.children ??= [];

        // If schema is dynamic array, initialize children from input
        if (schema.kind === 'array') {
          // If initial input provided, initialize children
          if (initialInput) {
            // Initialize child for each input item
            for (
              let index = 0;
              // @ts-expect-error
              index < initialInput.length;
              index++
            ) {
              // Create empty child object
              // @ts-expect-error
              internalFieldStore.children[index] = {};

              // Initialize field store for child
              initializeFieldStore(
                internalFormStore,
                internalFieldStore.children[index],
                schema.item,
                // @ts-expect-error
                initialInput[index],
                [...path, index]
              );
            }
          }

          // Otherwise, if schema is fixed tuple, initialize children from schema
        } else {
          // Initialize child for each tuple item
          for (let index = 0; index < schema.items.length; index++) {
            // Create empty child object
            // @ts-expect-error
            internalFieldStore.children[index] = {};

            // Initialize field store for child
            initializeFieldStore(
              internalFormStore,
              internalFieldStore.children[index],
              schema.items[index],
              // @ts-expect-error
              initialInput?.[index],
              [...path, index]
            );
          }
        }

        // Set array input (nullish or true)
        const arrayInput =
          nullish && initialInput == null ? initialInput : true;
        internalFieldStore.initialInput = createSignal(arrayInput);
        internalFieldStore.startInput = createSignal(arrayInput);
        internalFieldStore.input = createSignal(arrayInput);

        // Set items with unique IDs for each child
        const initialItems = internalFieldStore.children.map(createId);
        internalFieldStore.initialItems = createSignal(initialItems);
        internalFieldStore.startItems = createSignal(initialItems);
        internalFieldStore.items = createSignal(initialItems);
      }

      // Otherwise, if schema is object, initialize as object field
    } else if (schema.kind === 'object') {
      // If already initialized as different kind, throw error
      if (internalFieldStore.kind && internalFieldStore.kind !== 'object') {
        throw new Error(
          `Store initialized as "${internalFieldStore.kind}" cannot be reinitialized as "object"`
        );
      }

      // Set kind to object
      internalFieldStore.kind = 'object';

      // Initialize object-specific properties
      if (internalFieldStore.kind === 'object') {
        // Initialize children object if not exists
        internalFieldStore.children ??= {};

        // Initialize child for each object entry
        for (const key in schema.entries) {
          // Create empty child object if not exists
          // @ts-expect-error
          internalFieldStore.children[key] ??= {};

          // Initialize field store for child
          initializeFieldStore(
            internalFormStore,
            internalFieldStore.children[key],
            schema.entries[key],
            // @ts-expect-error
            initialInput?.[key],
            [...path, key]
          );
        }

        // Set object input (nullish or true)
        const objectInput =
          nullish && initialInput == null ? initialInput : true;
        internalFieldStore.initialInput = createSignal(objectInput);
        internalFieldStore.startInput = createSignal(objectInput);
        internalFieldStore.input = createSignal(objectInput);
      }

      // Otherwise, initialize as value field (leaf node)
    } else {
      // If already initialized as different kind, throw error
      if (internalFieldStore.kind && internalFieldStore.kind !== 'value') {
        throw new Error(
          `Store initialized as "${internalFieldStore.kind}" cannot be reinitialized as "value"`
        );
      }

      // Set kind to value
      internalFieldStore.kind = 'value';

      // Initialize value-specific properties
      if (internalFieldStore.kind === 'value') {
        // Resolve the empty input for this field's type from the configured map
        // (e.g. `''` for a string), so an untouched empty field matches the DOM
        // and validates with its own message instead of a type mismatch.
        // Optional and nullable fields stay `undefined` as they accept it.
        const valueInput =
          initialInput === undefined && !nullish
            ? internalFormStore.emptyInput[schema.type as keyof EmptyInput]
            : initialInput;

        // Set initial, start and current input
        internalFieldStore.initialInput = createSignal(valueInput);
        internalFieldStore.startInput = createSignal(valueInput);
        internalFieldStore.input = createSignal(valueInput);
      }
    }
  }
}
