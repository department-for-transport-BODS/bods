import type { NextRequest } from 'next/server';
import { forwardPublishRoute } from '@/lib/publish-route-proxy';
import { isNumericId } from '@/lib/utils/numeric-id';

// Source: transit_odp/timetables/urls.py - ReviewViolationsCSVFileView (URL name `review-pti-csv`),
// linked as "Download validation report" on the timetable review page.
export const dynamic = 'force-dynamic';

type RouteContext = {
  params: Promise<{ orgId: string; datasetId: string }>;
};

async function proxyTimetableValidationReport(request: NextRequest, context: RouteContext): Promise<Response> {
  const { orgId, datasetId } = await context.params;

  if (!isNumericId(orgId) || !isNumericId(datasetId)) {
    return new Response(null, { status: 404 });
  }

  // Django registers `review/pti-csv` without a trailing slash.
  return forwardPublishRoute(request, `/org/${orgId}/dataset/timetable/${datasetId}/review/pti-csv`);
}

export const GET = proxyTimetableValidationReport;
export const HEAD = proxyTimetableValidationReport;
