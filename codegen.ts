import type { CodegenConfig } from '@graphql-codegen/cli';

const config: CodegenConfig = {
  schema: 'schema.graphql',
  documents: ['src/app/**/*.graphql'],
  generates: {
    'src/app/graphql/generated.ts': {
      // Base schema types (inputs, enums, object types) for type-safe use in
      // components that write inline `gql` documents.
      //
      // NOTE: The full typed-operations + Apollo service-class generation
      // (typescript-operations + typescript-apollo-angular) is intentionally
      // deferred: in a single-file output, typescript-operations +
      // typescript-apollo-angular redeclare input types the typescript plugin
      // already emitted (CreateBlogPostInput, UpdateBlogPostInput), which breaks
      // the build. Still true with codegen cli v8 / typescript v7 /
      // typescript-apollo-angular v6. Revisit
      // when the apollo-angular codegen plugin catches up, or split base/operation
      // types into separate files with cross-imports.
      plugins: ['typescript'],
    },
  },
};

export default config;
