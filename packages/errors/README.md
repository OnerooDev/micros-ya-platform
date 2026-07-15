# @micros-ya/errors

A domain error type that carries a gRPC status code, plus factory helpers. Throw
these in business logic; map them to transport responses at the edge.

```bash
pnpm add @micros-ya/errors @grpc/grpc-js
```

## API

```ts
import { Errors, ServiceError } from '@micros-ya/errors';

throw Errors.notFound('user not found');
throw Errors.invalidArgument('email required');
throw Errors.alreadyExists('email taken');
throw Errors.unauthenticated();
throw Errors.permissionDenied('not the owner');
throw Errors.internal();

// each returns a ServiceError { code: <grpc status>, message }
```

`ServiceError` extends `Error` and exposes `.code` (a `@grpc/grpc-js` status
number). At an HTTP/GraphQL edge, map `.code` to an HTTP status; over gRPC the
NestJS/grpc layer already understands the code.

```ts
import { status as GrpcStatus } from '@grpc/grpc-js';
if (err instanceof ServiceError && err.code === GrpcStatus.NOT_FOUND) { /* 404 */ }
```

Available factories: `unauthenticated`, `permissionDenied`, `notFound`,
`alreadyExists`, `invalidArgument`, `internal`.
