import { NextRequest } from 'next/server';
import { verifySessionCookieValue } from './auth';
import { AllowedMenusMap, sanitizeAllowedMenus } from './menuAccess';

export interface SessionUserLite {
  id?: number;
  name?: string;
  role: string;
  allowedMenus: AllowedMenusMap | null;
}

/**
 * Extract authenticated user info (`id`, `name`, `role` & `allowedMenus`) from the `ggf_session` cookie.
 */
export function extractSessionUser(request: NextRequest): SessionUserLite | null {
  const cookieHeader = request.headers.get('cookie') || '';
  const match = cookieHeader.match(/(?:^|;\s*)ggf_session=([^;]+)/);
  if (!match) return null;
  const sessUser = verifySessionCookieValue(match[1]);
  if (!sessUser || typeof sessUser !== 'object') return null;
  return {
    id: typeof sessUser.id === 'number' ? sessUser.id : undefined,
    name: typeof sessUser.name === 'string' ? sessUser.name : undefined,
    role: typeof sessUser.role === 'string' ? sessUser.role : '',
    allowedMenus: sanitizeAllowedMenus(sessUser.allowedMenus),
  };
}

export function extractSessionRole(request: NextRequest): string {
  return extractSessionUser(request)?.role || '';
}
