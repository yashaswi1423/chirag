/**
 * Express 4 does not catch errors thrown by async route handlers: a rejected promise
 * becomes an unhandled rejection and Node exits, taking the whole API down.
 *
 * Importing this module (before any router is built) wraps every route handler so a
 * rejection is passed to next(err) and answered by the global error handler with a 500.
 */
import type { NextFunction, Request, Response } from 'express';

// eslint-disable-next-line @typescript-eslint/no-var-requires
const Route = require('express/lib/router/route') as { prototype: Record<string, unknown> };

type Handler = (req: Request, res: Response, next: NextFunction) => unknown;

function wrap(fn: unknown): unknown {
  // Leave non-functions and error handlers (4 args) untouched
  if (typeof fn !== 'function' || fn.length === 4) return fn;
  const handler = fn as Handler;
  return function asyncSafe(req: Request, res: Response, next: NextFunction) {
    try {
      const result = handler(req, res, next);
      if (result && typeof (result as Promise<unknown>).catch === 'function') {
        (result as Promise<unknown>).catch(next);
      }
    } catch (err) {
      next(err);
    }
  };
}

const PATCHED = Symbol.for('ayuverify.asyncErrorsPatched');
if (!Route.prototype[PATCHED as unknown as string]) {
  for (const method of ['get', 'post', 'put', 'patch', 'delete', 'all']) {
    const original = Route.prototype[method] as (...h: unknown[]) => unknown;
    Route.prototype[method] = function patched(this: unknown, ...handlers: unknown[]) {
      return original.apply(this, handlers.flat(Infinity).map(wrap));
    };
  }
  Route.prototype[PATCHED as unknown as string] = true;
}
