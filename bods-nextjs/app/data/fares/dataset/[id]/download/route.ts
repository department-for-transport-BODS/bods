import type { NextRequest } from 'next/server';
import { forwardDataFile } from '@/lib/data-file-proxy';
import { isNumericId } from '@/lib/utils/numeric-id';

// Source: transit_odp/browse/views/fares_views.py - FaresDatasetDownloadView
// (URL name `fares-feed-download`, "Download dataset (.xml)").
export const dynamic = 'force-dynamic';

export async function GET(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> },
): Promise<Response> {
  const { id } = await params;

  if (!isNumericId(id)) {
    return new Response(null, { status: 404 });
  }

  return forwardDataFile(request, `/fares/dataset/${id}/download/`);
}
