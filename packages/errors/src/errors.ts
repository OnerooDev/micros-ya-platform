import { status as GrpcStatus } from '@grpc/grpc-js';

/** A domain error that carries a gRPC status code for transport mapping. */
export class ServiceError extends Error {
  constructor(
    public readonly code: number,
    message: string,
  ) {
    super(message);
    this.name = 'ServiceError';
  }
}

export const Errors = {
  unauthenticated: (m = 'unauthenticated') =>
    new ServiceError(GrpcStatus.UNAUTHENTICATED, m),
  permissionDenied: (m = 'permission denied') =>
    new ServiceError(GrpcStatus.PERMISSION_DENIED, m),
  notFound: (m = 'not found') => new ServiceError(GrpcStatus.NOT_FOUND, m),
  alreadyExists: (m = 'already exists') =>
    new ServiceError(GrpcStatus.ALREADY_EXISTS, m),
  invalidArgument: (m = 'invalid argument') =>
    new ServiceError(GrpcStatus.INVALID_ARGUMENT, m),
  internal: (m = 'internal error') =>
    new ServiceError(GrpcStatus.INTERNAL, m),
};
