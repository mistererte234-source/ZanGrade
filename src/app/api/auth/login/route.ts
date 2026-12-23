import { NextResponse } from 'next/server';
import { readDb } from '@/lib/db';
import { setSessionCookie, toSafeUser, verifyPassword } from '@/lib/auth';

export async function POST(req: Request) {
  try {
    const body = (await req.json()) as { email?: string; password?: string };
    const email = (body.email || '').trim().toLowerCase();
    const password = body.password || '';

    if (!email || !password) {
      return NextResponse.json(
        { error: 'Email dan password wajib diisi.' },
        { status: 400 }
      );
    }

    const db = await readDb();
    const user = db.users.find((u) => u.email.toLowerCase() === email);
    if (!user || !verifyPassword(password, user.passwordHash)) {
      return NextResponse.json(
        { error: 'Email atau password salah.' },
        { status: 401 }
      );
    }

    await setSessionCookie(user.id);
    return NextResponse.json({ user: toSafeUser(user) });
  } catch (err) {
    console.error('Login error:', err);
    return NextResponse.json({ error: 'Gagal memproses login.' }, { status: 500 });
  }
}
