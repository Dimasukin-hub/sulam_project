import { NextResponse } from 'next/server';
import { getAuthenticatedUser, setSessionCookie } from '@/lib/auth';

export async function GET(req: Request) {
  try {
    const freshUser = await getAuthenticatedUser(req);
    if (!freshUser) {
      const response = NextResponse.json({ success: false, user: null });
      if (req.headers.get('cookie')?.includes('ggf_session=')) {
        response.cookies.delete('ggf_session');
      }
      return response;
    }

    const response = NextResponse.json({ success: true, user: freshUser });
    setSessionCookie(response, freshUser, req);
    return response;
  } catch (error) {
    return NextResponse.json({ success: false, user: null });
  }
}

export async function POST() {
  const response = NextResponse.json({ success: true, message: 'Logout berhasil.' });
  response.cookies.delete('ggf_session');
  return response;
}
