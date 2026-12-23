import { redirect } from 'next/navigation';
import { cookies } from 'next/headers';
import { verifySessionCookieValue } from '@/lib/auth';
import { getDefaultPortalRoute, sanitizeAllowedMenus } from '@/lib/menuAccess';

export default async function HomePage() {
  const cookieStore = await cookies();
  const session = cookieStore.get('ggf_session');

  // Jika belum login, arahkan ke halaman login Portal Sulam
  if (!session || !session.value) {
    redirect('/login?callbackUrl=/sulam');
  }

  const parsed = verifySessionCookieValue(session.value);
  if (!parsed) {
    redirect('/login?callbackUrl=/sulam');
  }

  const sessionUser = {
    role: typeof parsed.role === 'string' ? parsed.role : '',
    allowedMenus: sanitizeAllowedMenus(parsed.allowedMenus),
  };

  const dest = getDefaultPortalRoute(sessionUser, 'sulam');
  if (dest) {
    redirect(dest);
  }

  redirect('/login?error=unauthorized');
}

