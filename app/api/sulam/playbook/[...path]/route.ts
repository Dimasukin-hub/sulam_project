import { NextRequest, NextResponse } from 'next/server';
import fs from 'fs/promises';
import path from 'path';

const MIME_TYPES: Record<string, string> = {
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.webp': 'image/webp',
  '.svg': 'image/svg+xml',
  '.pdf': 'application/pdf',
};

export async function GET(
  _req: NextRequest,
  context: { params: Promise<{ path: string[] }> }
) {
  try {
    const { path: segments } = await context.params;
    if (!Array.isArray(segments) || segments.length === 0) {
      return NextResponse.json({ error: 'File path is required' }, { status: 400 });
    }

    const baseDir = path.resolve(process.cwd(), 'public', 'playbook');
    const resolved = path.resolve(baseDir, ...segments);

    if (!resolved.startsWith(baseDir + path.sep)) {
      return NextResponse.json({ error: 'Invalid path' }, { status: 403 });
    }

    const ext = path.extname(resolved).toLowerCase();
    const contentType = MIME_TYPES[ext];
    if (!contentType) {
      return NextResponse.json({ error: 'Unsupported file type' }, { status: 404 });
    }

    const stat = await fs.stat(resolved).catch(() => null);
    if (!stat || !stat.isFile()) {
      return NextResponse.json({ error: 'File not found' }, { status: 404 });
    }

    const buffer = await fs.readFile(resolved);
    const headers: Record<string, string> = {
      'Content-Type': contentType,
      'Content-Length': String(buffer.length),
      'Cache-Control': 'public, max-age=3600',
    };

    if (ext === '.pdf') {
      headers['Content-Disposition'] = `attachment; filename="${path.basename(resolved)}"`;
    }

    return new NextResponse(buffer, { status: 200, headers });
  } catch (err) {
    console.error('Error serving sulam playbook asset:', err);
    return NextResponse.json({ error: 'Internal server error' }, { status: 500 });
  }
}
