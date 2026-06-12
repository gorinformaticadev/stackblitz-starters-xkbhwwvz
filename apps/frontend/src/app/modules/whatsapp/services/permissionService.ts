import api from '@/lib/api';
import {
  AvailablePermission,
  ProfilePermissionMatrix,
} from '../types/permission.types';

type BackendAvailablePermission = {
  resource: string;
  name: string;
  description: string;
  actions: Array<{
    action: string;
    name: string;
    description: string;
  }>;
};

const API_BASE = '/api/pluggor-whatsapp/permissions';
const CONFIG_API_BASE = '/api/pluggor-whatsapp/config';

export class PermissionService {
  static async getAvailablePermissions(): Promise<AvailablePermission[]> {
    try {
      const response = await api.get(`${API_BASE}/available`);
      const rawPermissions: BackendAvailablePermission[] = Array.isArray(response.data) ? response.data : [];

      return rawPermissions.map((permission) => ({
        resource: permission.resource,
        resourceLabel: permission.name,
        actions: (permission.actions || []).map((action) => ({
          action: action.action,
          actionLabel: action.name,
          description: action.description,
        })),
      }));
    } catch {
      return [];
    }
  }

  static async checkPermission(resource: string, action: string): Promise<boolean> {
    try {
      const response = await api.get(`${API_BASE}/check/${resource}/${action}`);
      return Boolean(response.data?.hasPermission);
    } catch {
      // Fallback para desenvolvimento: se o endpoint não existir, permite o acesso
      // Isso evita travar o frontend enquanto o backend é portado
      return true;
    }
  }

  static async getProfilePermissions(): Promise<ProfilePermissionMatrix> {
    try {
      const response = await api.get(`${CONFIG_API_BASE}/profile-permissions`);
      return response.data && typeof response.data === 'object'
        ? (response.data as ProfilePermissionMatrix)
        : {};
    } catch {
      return {};
    }
  }

  static async updateProfilePermissions(permissions: ProfilePermissionMatrix): Promise<void> {
    await api.post(`${CONFIG_API_BASE}/profile-permissions`, { permissions });
  }
}
