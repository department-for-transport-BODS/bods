import type { NextRequest } from 'next/server';
import { forwardPublishRoute } from '@/lib/publish-route-proxy';
import { isNumericId } from '@/lib/utils/numeric-id';

// Source: transit_odp/publish/views/timetable/download.py - DatasetDownloadView
// (URL name `feed-download`, linked as "Download .xml (TxC)" / "Publisher URL").
export const dynamic = 'force-dynamic';

type RouteContext = {
  params: Promise<{ orgId: string; datasetId: string }>;
};

async function proxyTimetableDownload(request: NextRequest, context: RouteContext): Promise<Response> {
  const { orgId, datasetId } = await context.params;

  if (!isNumericId(orgId) || !isNumericId(datasetId)) {
    return new Response(null, { status: 404 });
  }

  // Django only serves the trailing-slash URL; `?is_review` and `?get_working` are forwarded as-is.
  return forwardPublishRoute(request, `/org/${orgId}/dataset/timetable/${datasetId}/download/`);
}

export const GET = proxyTimetableDownload;
export const HEAD = proxyTimetableDownload;
