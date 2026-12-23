import { NextResponse } from 'next/server';
import { getSessionUserId, toSafeUser } from '@/lib/auth';
import { readDb } from '@/lib/db';

export async function GET() {
  const userId = await getSessionUserId();
  if (!userId) {
    return NextResponse.json({ user: null }, { status: 401 });
  }
  const db = await readDb();
  const user = db.users.find((u) => u.id === userId);
  if (!user) {
    return NextResponse.json({ user: null }, { status: 401 });
  }
  return NextResponse.json({ user: toSafeUser(user) });
}
