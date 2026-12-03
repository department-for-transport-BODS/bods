import type { NextRequest } from 'next/server';
import { forwardDataFile } from '@/lib/data-file-proxy';
import { isNumericId } from '@/lib/utils/numeric-id';

// Source: transit_odp/browse/views/timetable_views.py - DatasetDownloadView
// (URL name `feed-download`, "Download dataset (.xml)" and "Download previous data").
export const dynamic = 'force-dynamic';

export async function GET(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> },
): Promise<Response> {
  const { id } = await params;

  if (!isNumericId(id)) {
    return new Response(null, { status: 404 });
  }

  // `?get_working=true` (previous working revision) is forwarded as-is.
  return forwardDataFile(request, `/timetable/dataset/${id}/download/`);
}
