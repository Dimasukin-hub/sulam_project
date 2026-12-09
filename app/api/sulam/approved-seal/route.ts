import { promises as fs } from 'fs';
import path from 'path';
import { NextResponse } from 'next/server';

export const dynamic = 'force-static';

/**
 * Serves `Monochrome Pineapple Approved Seal.png` through `/api/sulam/*`
 * so VPS reverse proxies routing `/sulam/*` + `/api/sulam/*` resolve it cleanly without hitting root `/assets/*`.
 */
export async function GET() {
  try {
    const filePath = path.join(
      process.cwd(),
      'public',
      'assets',
      'Monochrome Pineapple Approved Seal.png'
    );
    const buffer = await fs.readFile(filePath);
    return new NextResponse(buffer, {
      status: 200,
      headers: {
        'Content-Type': 'image/png',
        'Cache-Control': 'public, max-age=86400',
      },
    });
  } catch (error) {
    console.error('Error serving approved seal asset:', error);
    return NextResponse.json(
      { success: false, message: 'Seal asset not found' },
      { status: 404 }
    );
  }
}

