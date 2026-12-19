// src/core/auth/session.guard.ts
import {
  CanActivate,
  ExecutionContext,
  Injectable,
  UnauthorizedException,
} from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import * as jwt from 'jsonwebtoken';
import { IS_PUBLIC_KEY } from './public.decorator';

/**
 * Valida la MISMA sesión que emite piensa3ro/back: JWT Bearer firmado con el
 * JWT_SECRET compartido. Basta con una sesión válida (sin permisos propios).
 * Es global: toda ruta exige sesión salvo las marcadas con @Public().
 */
@Injectable()
export class SessionGuard implements CanActivate {
  constructor(private readonly reflector: Reflector) {}

  canActivate(context: ExecutionContext): boolean {
    const publica = this.reflector.getAllAndOverride<boolean>(IS_PUBLIC_KEY, [
      context.getHandler(),
      context.getClass(),
    ]);
    if (publica) return true;

    const secret = process.env.JWT_SECRET;
    if (!secret)
      throw new UnauthorizedException('Auth no configurada (JWT_SECRET)');

    const req = context.switchToHttp().getRequest();
    const [tipo, token] = String(req.headers['authorization'] ?? '').split(' ');
    if (tipo !== 'Bearer' || !token) {
      throw new UnauthorizedException('Token no enviado');
    }

    try {
      const payload = jwt.verify(token, secret) as jwt.JwtPayload;
      if (!payload?.sub) throw new Error('sin sub');
      req.user = { id: payload.sub, email: payload.email, role: payload.role };
      return true;
    } catch {
      throw new UnauthorizedException('Token inválido o expirado');
    }
  }
}
