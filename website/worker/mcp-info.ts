/**
 * Constants of our MCP server that are shared between the Worker runtime and
 * our build scripts (e.g. the generation of the MCP server card). This module
 * is intentionally free of imports so that build scripts can use it without
 * pulling in runtime dependencies.
 */

// Modern protocol versions supported by our MCP server with the latest one
// first. These are stateless and carry the protocol version and the client
// capabilities as metadata on every request.
export const MODERN_VERSIONS = ['2026-07-28'] as const;

// Legacy protocol versions supported by our MCP server with the latest one
// first. These negotiate the protocol version with an `initialize` handshake.
export const LEGACY_VERSIONS = [
  '2025-11-25',
  '2025-06-18',
  '2025-03-26',
] as const;
export const LATEST_LEGACY_VERSION = LEGACY_VERSIONS[0];

// All protocol versions supported by our MCP server with the latest one first
export const SUPPORTED_VERSIONS = [
  ...MODERN_VERSIONS,
  ...LEGACY_VERSIONS,
] as const;
export const LATEST_VERSION = SUPPORTED_VERSIONS[0];

// Public URL and transport type of our MCP server endpoint
export const MCP_URL = 'https://formisch.dev/mcp';
export const TRANSPORT_TYPE = 'streamable-http';

// Capabilities of our MCP server
export const CAPABILITIES = { tools: { listChanged: false } } as const;

// Info about our MCP server shared with clients and our MCP server card
export const SERVER_INFO = {
  name: 'formisch-docs',
  title: 'Formisch Documentation',
  version: '1.0.0',
} as const;

// Instructions to help clients use our MCP server effectively
export const INSTRUCTIONS =
  'Formisch is the schema-based, headless and fully type-safe form library for Angular, HonoX, Preact, Qwik, React, React Native, Solid, Svelte and Vue. Its API is framework-specific: every framework provides a primitive to create a form (`useForm` for HonoX, Preact, React, React Native and Vue, `createForm` for Solid and Svelte, `useForm$` for Qwik and `injectForm` for Angular), the `useField` and `useFieldArray` primitives (`injectField` and `injectFieldArray` in Angular) and the `Form`, `Field` and `FieldArray` components (the `[formischForm]`, `*formischField`, `*formischFieldArray` and `[formischControl]` directives in Angular; React Native has no `Form` component and triggers submission with the `handleSubmit` method instead). The form methods (e.g. `focus`, `insert`, `reset` and `validate`) and core types are shared across all frameworks and live under the paths `methods/api` and `core/api`. Form values and validation are defined with Valibot schemas. The documentation is organized by framework (`{framework}/guides` and `{framework}/api`); set the `framework` parameter of `search_docs` and `list_docs` to scope results to one framework plus the shared methods and core types. Use `search_docs` to find relevant pages, `get_doc` to read a page and `list_docs` for a complete overview. Blog posts are included as well, but prefer the guides and API reference for how to use the library, as older posts may describe previous versions of the API.';
