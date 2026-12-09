import { type CallHandler, type ExecutionContext, Injectable, type NestInterceptor, SetMetadata } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import type { Response } from 'express';
import { tap } from 'rxjs';

const CACHE_MAX_AGE = 'cache-max-age';

/** Sets `Cache-Control: public, max-age=<seconds>` on successful responses only (errors are never cached). */
export const CacheMaxAge = (seconds: number) => SetMetadata(CACHE_MAX_AGE, seconds);

@Injectable()
export class CacheControlInterceptor implements NestInterceptor {
  constructor(private readonly reflector: Reflector) {}

  intercept(context: ExecutionContext, next: CallHandler) {
    const maxAge = this.reflector.get<number | undefined>(CACHE_MAX_AGE, context.getHandler());
    const res = context.switchToHttp().getResponse<Response>();
    return next.handle().pipe(
      tap(() => {
        res.setHeader('Cache-Control', maxAge ? `public, max-age=${maxAge}` : 'no-store');
      }),
    );
  }
}
