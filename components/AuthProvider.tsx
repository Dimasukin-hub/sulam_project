'use client';

import React, { createContext, useContext, useState, useEffect } from 'react';
import { useRouter } from 'next/navigation';
import {
  AllowedMenusMap,
  PortalKey,
  PortalMenuPermissions,
  canEditMenu,
  getEffectivePortalPermissions,
  hasMenuAccess,
  isMenuViewOnly,
} from '@/lib/menuAccess';

export type UserRole =
  | 'super_admin'
  | 'admin'
  | 'senior_manager'
  | 'kasie_tanam'
  | 'kasie_pembibitan'
  | 'kasie_transport_bibit'
  | 'mandor_transport_bibit'
  | 'kepala_bagian_fe'
  | 'manajer_fe'
  | 'manajer_fm'
  | 'manajer_osd'
  | 'kepala_wilayah'
  | 'user_fe'
  | 'user_wilayah'
  | 'user'
  | 'user_planting'
  | 'kasbun_wil'
  | 'ka_bag_planting_pg';

export interface AuthUser {
  id: number;
  name: string;
  email: string;
  username?: string;
  role: UserRole;
  wilayah?: string | null;
  avatar?: string | null;
  allowedMenus?: AllowedMenusMap | null;
}

export function getRoleDisplayName(role: UserRole | string | null | undefined): string {
  switch (role) {
    case 'super_admin':
      return 'Super Admin';
    case 'admin':
      return 'Admin FE';
    case 'senior_manager':
      return 'Senior Manager';
    case 'kasie_tanam':
      return 'Kasie Tanam';
    case 'kasie_pembibitan':
      return 'Kasie Pembibitan';
    case 'kasie_transport_bibit':
      return 'Kasie Transport Bibit';
    case 'mandor_transport_bibit':
      return 'Mandor Transport Bibit';
    case 'kepala_bagian_fe':
      return 'Kepala Bagian FE';
    case 'manajer_fe':
      return 'Manajer FE';
    case 'manajer_fm':
      return 'Manajer FM';
    case 'manajer_osd':
      return 'Manajer OSD';
    case 'kepala_wilayah':
      return 'Kepala Wilayah';
    case 'user_fe':
      return 'Verifikator FE';
    case 'user_wilayah':
    case 'user':
      return 'Mandor Wilayah';
    case 'user_planting':
      return 'User Planting';
    case 'kasbun_wil':
      return 'Kasbun Wil';
    case 'ka_bag_planting_pg':
      return 'Ka Bag Planting PG';
    default:
      return role ? String(role) : 'User';
  }
}

interface AuthContextType {
  user: AuthUser | null;
  role: UserRole | null;
  roleDisplayName: string;
  isSuperAdmin: boolean;
  isAdmin: boolean;
  isAdminFE: boolean;
  isManagement: boolean;
  isKepalaWilayah: boolean;
  isTKVerifikatorFE: boolean;
  isMandorWilayah: boolean;
  isUser: boolean;
  isUserFE: boolean;
  isUserWilayah: boolean;
  isUserPlanting: boolean;
  canAccessMonitor: boolean;
  canAccessControlBoard: boolean;
  canAccessMasterData: boolean;
  canEditOpenCloseStatus: boolean;
  canUploadMasterData: boolean;
  isFormInputViewOnly: boolean;
  canEditMenuAccess: (portal: PortalKey, menuId: string) => boolean;
  isMenuViewOnlyAccess: (portal: PortalKey, menuId: string) => boolean;
  getPortalPermissions: (portal: PortalKey) => Required<PortalMenuPermissions>;
  isLoading: boolean;
  login: (email: string, password: string) => Promise<{ success: boolean; message?: string }>;
  register: (name: string, email: string, password: string, role: UserRole) => Promise<{ success: boolean; message?: string }>;
  logout: () => Promise<void>;
  setUserDirectly: (user: AuthUser | null) => void;
}

const AuthContext = createContext<AuthContextType>({
  user: null,
  role: null,
  roleDisplayName: '',
  isSuperAdmin: false,
  isAdmin: false,
  isAdminFE: false,
  isManagement: false,
  isKepalaWilayah: false,
  isTKVerifikatorFE: false,
  isMandorWilayah: false,
  isUser: false,
  isUserFE: false,
  isUserWilayah: false,
  isUserPlanting: false,
  canAccessMonitor: false,
  canAccessControlBoard: false,
  canAccessMasterData: false,
  canEditOpenCloseStatus: false,
  canUploadMasterData: false,
  isFormInputViewOnly: false,
  canEditMenuAccess: () => false,
  isMenuViewOnlyAccess: () => false,
  getPortalPermissions: () => ({ canEditAdminAccounts: false, canEditTransactions: false, canDeleteTransactions: false }),
  isLoading: true,
  login: async () => ({ success: false }),
  register: async () => ({ success: false }),
  logout: async () => {},
  setUserDirectly: () => {},
});

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<AuthUser | null>(null);
  const [isLoading, setIsLoading] = useState<boolean>(true);
  const router = useRouter();

  // Load user session from localStorage & cookie API
  useEffect(() => {
    try {
      const stored = localStorage.getItem('ggf_auth_user');
      if (stored) {
        setUser(JSON.parse(stored));
      }
    } catch (e) {
      console.warn('Failed to parse stored auth user');
    }

    // Verify with server API
    fetch('/api/auth/me')
      .then((res) => res.json())
      .then((data) => {
        if (data.success && data.user) {
          setUser(data.user);
          localStorage.setItem('ggf_auth_user', JSON.stringify(data.user));
        } else {
          const isWaFlow =
            typeof window !== 'undefined' &&
            (window.location.pathname.startsWith('/wa-approval') ||
              new URLSearchParams(window.location.search).has('wa_token'));
          if (!isWaFlow) {
            setUser(null);
            localStorage.removeItem('ggf_auth_user');
          }
        }
      })
      .catch((err) => console.warn('Auth check warning:', err))
      .finally(() => setIsLoading(false));
  }, []);

  const login = async (email: string, password: string) => {
    try {
      const res = await fetch('/api/auth/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email, password }),
      });
      const data = await res.json();
      if (data.success && data.user) {
        setUser(data.user);
        localStorage.setItem('ggf_auth_user', JSON.stringify(data.user));
        return { success: true };
      }
      return { success: false, message: data.message || 'Login gagal.' };
    } catch (err: any) {
      return { success: false, message: 'Koneksi ke server gagal.' };
    }
  };

  const register = async (name: string, email: string, password: string, role: UserRole) => {
    try {
      const res = await fetch('/api/auth/register', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ name, email, password, role }),
      });
      const data = await res.json();
      if (data.success && data.user) {
        setUser(data.user);
        localStorage.setItem('ggf_auth_user', JSON.stringify(data.user));
        return { success: true };
      }
      return { success: false, message: data.message || 'Registrasi gagal.' };
    } catch (err: any) {
      return { success: false, message: 'Koneksi ke server gagal.' };
    }
  };

  const logout = async () => {
    try {
      await fetch('/api/auth/me', { method: 'POST' });
    } catch (e) {
      // ignore
    }
    setUser(null);
    localStorage.removeItem('ggf_auth_user');
    router.push('/');
  };

  const setUserDirectly = (u: AuthUser | null) => {
    setUser(u);
    if (u) {
      localStorage.setItem('ggf_auth_user', JSON.stringify(u));
    } else {
      localStorage.removeItem('ggf_auth_user');
    }
  };

  const role = user?.role || null;
  const roleDisplayName = getRoleDisplayName(role);
  const isSuperAdmin = role === 'super_admin';
  const isAdminFE = role === 'admin';
  const isAdmin = role === 'admin' || role === 'super_admin';
  const isManagement = ['senior_manager', 'kepala_bagian_fe', 'manajer_fe', 'manajer_fm', 'manajer_osd'].includes(role || '');
  const isKepalaWilayah = role === 'kepala_wilayah';
  const isTKVerifikatorFE = role === 'user_fe';
  const isMandorWilayah = role === 'user_wilayah' || role === 'user';
  const isUserFE = isTKVerifikatorFE;
  const isUserWilayah = isMandorWilayah;
  const isUserPlanting = role === 'user_planting';
  const isUser = !isAdmin && !isManagement && !isKepalaWilayah;

  const canAccessMonitor = hasMenuAccess(user, 'gorong_gorong', 'monitor_gorong_gorong');
  // Hak akses menu Control Board: mengikuti default role atau kustomisasi Super Admin
  const canAccessControlBoard = hasMenuAccess(user, 'gorong_gorong', 'control_board');
  const canAccessMasterData = hasMenuAccess(user, 'gorong_gorong', 'master_data');
  const canEditOpenCloseStatus = canEditMenu(user, 'gorong_gorong', 'monitor_gorong_gorong');
  const canUploadMasterData =
    canEditMenu(user, 'sulam', 'master_data') || canEditMenu(user, 'gorong_gorong', 'master_data');
  const isFormInputViewOnly =
    hasMenuAccess(user, 'gorong_gorong', 'form_input') && !canEditMenu(user, 'gorong_gorong', 'form_input');

  const canEditMenuAccess = (portal: PortalKey, menuId: string) => canEditMenu(user, portal, menuId);
  const isMenuViewOnlyAccess = (portal: PortalKey, menuId: string) => isMenuViewOnly(user, portal, menuId);
  const getPortalPermissions = (portal: PortalKey) => getEffectivePortalPermissions(user, portal);

  return (
    <AuthContext.Provider
      value={{
        user,
        role,
        roleDisplayName,
        isSuperAdmin,
        isAdmin,
        isAdminFE,
        isManagement,
        isKepalaWilayah,
        isTKVerifikatorFE,
        isMandorWilayah,
        isUser,
        isUserFE,
        isUserWilayah,
        isUserPlanting,
        canAccessMonitor,
        canAccessControlBoard,
        canAccessMasterData,
        canEditOpenCloseStatus,
        canUploadMasterData,
        isFormInputViewOnly,
        canEditMenuAccess,
        isMenuViewOnlyAccess,
        getPortalPermissions,
        isLoading,
        login,
        register,
        logout,
        setUserDirectly,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  return useContext(AuthContext);
}
