/** @jest-environment node */

import { NextRequest } from 'next/server';
import { GET as getFaresDownload } from '@/app/publish/org/[orgId]/dataset/fares/[datasetId]/download/route';
import {
  GET as getTimetableDownload,
  HEAD as headTimetableDownload,
} from '@/app/publish/org/[orgId]/dataset/timetable/[datasetId]/download/route';
import {
  GET as getTimetableValidationReport,
  HEAD as headTimetableValidationReport,
} from '@/app/publish/org/[orgId]/dataset/timetable/[datasetId]/review/pti-csv/route';
import { GET as getFaresValidationExport } from '@/app/publish/org/[orgId]/dataset/fares-validator/[revisionId]/export/route';
import { GET as getFaresSchemaReport } from '@/app/publish/org/[orgId]/dataset/fares/[datasetId]/review/fares-csv/route';
import { forwardPublishRoute } from '@/lib/publish-route-proxy';

jest.mock('@/lib/publish-route-proxy', () => ({
  forwardPublishRoute: jest.fn(),
}));

const mockForwardPublishRoute = forwardPublishRoute as jest.Mock;

describe('timetable download route proxy', () => {
  const request = new NextRequest('http://publish.localhost:3000/download?is_review=true');
  const proxiedResponse = new Response('<xml/>');

  beforeEach(() => {
    jest.clearAllMocks();
    mockForwardPublishRoute.mockResolvedValue(proxiedResponse);
  });

  it.each([
    ['GET', getTimetableDownload],
    ['HEAD', headTimetableDownload],
  ])('forwards %s to Django feed-download with the trailing slash it requires', async (_method, handler) => {
    const response = await handler(request, {
      params: Promise.resolve({ orgId: '85', datasetId: '89601' }),
    });

    expect(response).toBe(proxiedResponse);
    expect(mockForwardPublishRoute).toHaveBeenCalledWith(
      request,
      '/org/85/dataset/timetable/89601/download/',
    );
  });

  it('does not proxy invalid Django IDs', async () => {
    const response = await getTimetableDownload(request, {
      params: Promise.resolve({ orgId: '85', datasetId: '1/../2' }),
    });

    expect(response.status).toBe(404);
    expect(mockForwardPublishRoute).not.toHaveBeenCalled();
  });
});

describe('timetable validation report route proxy', () => {
  const request = new NextRequest('http://publish.localhost:3000/review/pti-csv');
  const proxiedResponse = new Response('csv');

  beforeEach(() => {
    jest.clearAllMocks();
    mockForwardPublishRoute.mockResolvedValue(proxiedResponse);
  });

  it.each([
    ['GET', getTimetableValidationReport],
    ['HEAD', headTimetableValidationReport],
  ])('forwards %s to Django review-pti-csv without a trailing slash', async (_method, handler) => {
    const response = await handler(request, {
      params: Promise.resolve({ orgId: '85', datasetId: '89601' }),
    });

    expect(response).toBe(proxiedResponse);
    expect(mockForwardPublishRoute).toHaveBeenCalledWith(
      request,
      '/org/85/dataset/timetable/89601/review/pti-csv',
    );
  });

  it('does not proxy invalid Django IDs', async () => {
    const response = await getTimetableValidationReport(request, {
      params: Promise.resolve({ orgId: 'abc', datasetId: '9' }),
    });

    expect(response.status).toBe(404);
    expect(mockForwardPublishRoute).not.toHaveBeenCalled();
  });
});

describe('fares download route proxies', () => {
  const request = new NextRequest('http://publish.localhost:3000/download');
  const proxiedResponse = new Response('download');

  beforeEach(() => {
    jest.clearAllMocks();
    mockForwardPublishRoute.mockResolvedValue(proxiedResponse);
  });

  it('forwards the fares file download to the legacy Django route', async () => {
    const response = await getFaresDownload(request, {
      params: Promise.resolve({ orgId: '1', datasetId: '9' }),
    });

    expect(response).toBe(proxiedResponse);
    expect(mockForwardPublishRoute).toHaveBeenCalledWith(
      request,
      '/org/1/dataset/fares/9/download',
    );
  });

  it('forwards the fares validation export to the legacy Django route', async () => {
    const response = await getFaresValidationExport(request, {
      params: Promise.resolve({ orgId: '1', revisionId: '42' }),
    });

    expect(response).toBe(proxiedResponse);
    expect(mockForwardPublishRoute).toHaveBeenCalledWith(
      request,
      '/org/1/dataset/fares-validator/42/export/',
    );
  });

  it('forwards the schema validation report to the legacy Django route', async () => {
    const response = await getFaresSchemaReport(request, {
      params: Promise.resolve({ orgId: '1', datasetId: '9' }),
    });

    expect(response).toBe(proxiedResponse);
    expect(mockForwardPublishRoute).toHaveBeenCalledWith(
      request,
      '/org/1/dataset/fares/9/review/fares-csv',
    );
  });

  it('does not proxy invalid Django IDs', async () => {
    const response = await getFaresDownload(request, {
      params: Promise.resolve({ orgId: '1/../account', datasetId: '9' }),
    });

    expect(response.status).toBe(404);
    expect(mockForwardPublishRoute).not.toHaveBeenCalled();
  });
});
