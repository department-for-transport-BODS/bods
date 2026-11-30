import { render, screen, within } from '@testing-library/react';
import { publishAppPath } from '@/config/client';
import { AvlAttentionContent } from './AvlAttentionContent';

jest.mock('next/navigation', () => ({
  useParams: () => ({ orgId: '123' }),
  useRouter: () => ({ push: jest.fn() }),
  useSearchParams: () => new URLSearchParams(),
  usePathname: () => '/publish/org/123/dataset/avl/attention',
}));

const payload = {
  summary: { available: true, servicesRequiringAttention: 1, totalInScopeInSeasonServices: 4, percentage: 25 },
  rows: [{ licenceNumber: 'PD1', serviceCode: 'PD1/1', lineNumber: '1A' }],
  pagination: { currentPage: 1, totalPages: 1 },
  query: '',
  noResults: false,
};

function mockFetch(body: Record<string, unknown>) {
  global.fetch = jest.fn().mockResolvedValue({ ok: true, status: 200, json: async () => body }) as jest.Mock;
}

describe('AvlAttentionContent breadcrumbs', () => {
  it.each([
    ['an org user', 'Review My Bus Location Data'],
    ['an agent user', 'Review Acme Buses Bus Location Data'],
  ])('shows the ancestor from the API for %s and links it to the AVL feed list', async (_user, ancestor) => {
    mockFetch({ ...payload, ancestor });
    render(<AvlAttentionContent />);

    await screen.findByRole('table');
    const nav = screen.getByRole('navigation', { name: 'Breadcrumb' });
    const crumb = within(nav).getByRole('link', { name: ancestor });
    expect(crumb).toHaveAttribute('href', publishAppPath('/org/123/dataset/avl/'));
    expect(within(nav).getAllByRole('listitem').map((item) => item.textContent)).toEqual([
      'Bus Open Data Service',
      'Publish Bus Open Data',
      ancestor,
      'Service Codes Requiring Attention',
    ]);
  });

  it('falls back to the organisation-user wording while the API response is loading or has no ancestor', async () => {
    mockFetch(payload);
    render(<AvlAttentionContent />);

    expect(
      within(screen.getByRole('navigation', { name: 'Breadcrumb' })).getByRole('link', {
        name: 'Review My Bus Location Data',
      }),
    ).toHaveAttribute('href', publishAppPath('/org/123/dataset/avl/'));
    await screen.findByRole('table');
  });
});

describe('AvlAttentionContent export link', () => {
  it.each([
    ['with results', payload],
    ['with no results', { ...payload, rows: [], noResults: true }],
  ])('links Download detailed export to the Django compliance report %s', async (_case, body) => {
    mockFetch(body);
    render(<AvlAttentionContent />);

    const link = await screen.findByRole('link', { name: 'Download detailed export' });
    expect(link).toHaveAttribute('href', publishAppPath('/org/123/dataset/timetable/compliance-report/'));
  });
});

describe('AvlAttentionContent forbidden users', () => {
  it("shows Django's 403 page when the API answers 403", async () => {
    global.fetch = jest
      .fn()
      .mockResolvedValue({ ok: false, status: 403, json: async () => ({ error: 'Org user access required' }) }) as jest.Mock;
    render(<AvlAttentionContent />);

    expect(
      await screen.findByRole('heading', { name: 'We are sorry but you don’t have permissions to access this.' }),
    ).toBeInTheDocument();
    expect(screen.queryByRole('table')).not.toBeInTheDocument();
    expect(screen.queryByText('Org user access required')).not.toBeInTheDocument();
  });

  it('keeps the generic error for other failures', async () => {
    global.fetch = jest
      .fn()
      .mockResolvedValue({ ok: false, status: 500, json: async () => ({ error: 'Boom' }) }) as jest.Mock;
    render(<AvlAttentionContent />);

    expect(await screen.findByText('Boom')).toBeInTheDocument();
  });
});
