import { Injectable, CanActivate, ExecutionContext, ForbiddenException, UnauthorizedException } from '@nestjs/common';
import { Reflector } from '@nestjs/core';

@Injectable()
export class PermissionGuard implements CanActivate {
    constructor(private reflector: Reflector) {}

    async canActivate(context: ExecutionContext): Promise<boolean> {
        const request = context.switchToHttp().getRequest();
        const user = request.user;
        
        if (!user) {
            throw new UnauthorizedException('Acesso negado: Usuário não autenticado');
        }

        if (!user.tenantId) {
            throw new ForbiddenException('Acesso negado: Usuário sem Tenant ID associado');
        }

        // Aqui você pode adicionar lógica para verificar permissões específicas do usuário
        // baseadas em roles ou tabelas de permissões do banco de dados.
        // Exemplo: if (user.role !== 'ADMIN') throw new ForbiddenException(...);

        return true;
    }
}
