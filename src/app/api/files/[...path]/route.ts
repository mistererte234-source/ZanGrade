import { NextResponse } from 'next/server';
import { getSessionUserId } from '@/lib/auth';
import { readDb } from '@/lib/db';
import { readPrivateFile } from '@/lib/storage';

export async function GET(
  _req: Request,
  context: { params: Promise<{ path: string[] }> }
) {
  const userId = await getSessionUserId();
  if (!userId) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }

  const { path: segments } = await context.params;
  if (!segments || segments.length < 3 || segments[0] !== 'exams') {
    return NextResponse.json({ error: 'Not found' }, { status: 404 });
  }

  const examId = segments[1];
  const db = await readDb();
  const exam = db.exams.find((e) => e.id === examId && e.userId === userId);
  if (!exam) {
    return NextResponse.json({ error: 'Forbidden' }, { status: 403 });
  }

  const file = await readPrivateFile(segments);
  if (!file) {
    return NextResponse.json({ error: 'File not found' }, { status: 404 });
  }

  return new NextResponse(new Uint8Array(file.buffer), {
    status: 200,
    headers: {
      'Content-Type': file.mimeType,
      'Cache-Control': 'private, max-age=3600',
    },
  });
}
