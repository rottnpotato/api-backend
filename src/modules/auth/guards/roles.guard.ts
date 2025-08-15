import {
  Injectable,
  CanActivate,
  ExecutionContext,
  ForbiddenException,
  Logger,
} from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { ROLES_KEY } from '../decorators/roles.decorator';

@Injectable()
export class RolesGuard implements CanActivate {
  private readonly logger = new Logger(RolesGuard.name);

  constructor(private reflector: Reflector) {}

  canActivate(context: ExecutionContext): boolean {
    const requiredRoles = this.reflector.getAllAndOverride<string[]>(
      ROLES_KEY,
      [context.getHandler(), context.getClass()],
    );

    if (!requiredRoles) {
      return true;
    }

    const { user } = context.switchToHttp().getRequest();

    if (!user) {
      this.logger.warn('Access attempt without authentication');
      throw new ForbiddenException('User not authenticated');
    }

    this.logger.debug(
      `Checking if user role "${user.role}" is in required roles: [${requiredRoles.join(
        ', ',
      )}]`,
    );
    
    // Check if user role exists in required roles
    const hasPermission = requiredRoles.some((role) => user.role === role);
    
    if (!hasPermission) {
      this.logger.warn(
        `User ${user.email} with role ${user.role} attempted to access resource requiring roles: [${requiredRoles.join(
          ', ',
        )}]`,
      );
    }
    
    return hasPermission;
  }
}
