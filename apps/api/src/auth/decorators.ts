import { createParamDecorator, ExecutionContext, SetMetadata } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import type { Request } from 'express';
import type { Role } from '../generated/prisma/client';
import type { SessionPayload } from './session';

export const IS_PUBLIC = 'isPublic';
/** Opens a route to guests. Every other route needs a session (secure by default). */
export const Public = () => SetMetadata(IS_PUBLIC, true);

export const Roles = Reflector.createDecorator<Role[]>();

export type AuthRequest = Request & { user: SessionPayload };

export const CurrentUser = createParamDecorator(
  (_: unknown, ctx: ExecutionContext) => ctx.switchToHttp().getRequest<AuthRequest>().user,
);
