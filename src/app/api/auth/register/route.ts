import crypto from 'node:crypto';
import { NextResponse } from 'next/server';
import { getDefaultAISettings, mutateDb } from '@/lib/db';
import { hashPassword, setSessionCookie, toSafeUser } from '@/lib/auth';
import type { User } from '@/types/zangrade';

export async function POST(req: Request) {
  try {
    const body = (await req.json()) as {
      name?: string;
      email?: string;
      password?: string;
      institution?: string;
    };
    const name = (body.name || '').trim();
    const email = (body.email || '').trim().toLowerCase();
    const password = body.password || '';
    const institution = (body.institution || '').trim();

    if (!name || !email || password.length < 6) {
      return NextResponse.json(
        { error: 'Nama, email valid, dan password minimal 6 karakter wajib diisi.' },
        { status: 400 }
      );
    }

    const created = await mutateDb((db) => {
      const exists = db.users.some((u) => u.email.toLowerCase() === email);
      if (exists) {
        return null;
      }
      const user: User = {
        id: `usr_${crypto.randomUUID().slice(0, 12)}`,
        name,
        email,
        passwordHash: hashPassword(password),
        role: 'lecturer',
        institution: institution || undefined,
        createdAt: new Date().toISOString(),
      };
      db.users.push(user);
      db.settingsByUser[user.id] = getDefaultAISettings();
      return user;
    });

    if (!created) {
      return NextResponse.json(
        { error: 'Email sudah terdaftar. Silakan masuk.' },
        { status: 409 }
      );
    }

    await setSessionCookie(created.id);
    return NextResponse.json({ user: toSafeUser(created) }, { status: 201 });
  } catch (err) {
    console.error('Register error:', err);
    return NextResponse.json({ error: 'Gagal mendaftar akun.' }, { status: 500 });
  }
}
