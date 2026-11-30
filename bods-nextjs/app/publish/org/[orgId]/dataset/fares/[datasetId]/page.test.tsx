import { render, screen, waitFor, within } from '@testing-library/react';
import mapboxgl from 'mapbox-gl';
import { publishAppPath, wwwPath } from '@/config/client';
import { api } from '@/lib/api-client';
import FaresDatasetDetailPage from './FaresDatasetDetailPageContent';

jest.mock('next/navigation', () => ({
  useParams: () => ({ orgId: '7', datasetId: '42' }),
}));

jest.mock('@/components/auth/ProtectedRoute', () => ({
  ProtectedRoute: ({ children }: { children: React.ReactNode }) => <>{children}</>,
}));

jest.mock('@/lib/api-client', () => {
  const actual = jest.requireActual('@/lib/api-client');
  return { ...actual, api: { get: jest.fn() } };
});

jest.mock('mapbox-gl', () => ({
  Map: jest.fn(() => ({
    on: jest.fn(),
    addControl: jest.fn(),
    addSource: jest.fn(),
    addLayer: jest.fn(),
    fitBounds: jest.fn(),
    getCanvas: jest.fn(() => ({ style: { cursor: '' } })),
    remove: jest.fn(),
  })),
  NavigationControl: jest.fn(),
  Popup: jest.fn(),
  LngLatBounds: jest.fn(),
  accessToken: '',
}));

const mockGet = api.get as jest.Mock;

const detailPayload = {
  datasetId: 42,
  revisionId: 77,
  status: 'live',
  name: 'Fares data set name long',
  description: 'Full description',
  shortDescription: 'Short',
};

const stopsPayload = {
  features: [
    {
      geometry: { type: 'Point', coordinates: [-0.4, 51.9] },
      properties: { id: 1, atco_code: '0200A', common_name: 'High Street' },
    },
  ],
};

function mockApi(detail: Record<string, unknown> = detailPayload) {
  mockGet.mockImplementation(async (url: string) => (url.includes('fare_stops') ? stopsPayload : detail));
}

describe('FaresDatasetDetailPage', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    mockApi();
  });

  it.each(['live', 'expired', 'inactive'])(
    'shows the live revision stop map above the table when the data set is %s',
    async (status) => {
      mockApi({ ...detailPayload, status });
      render(<FaresDatasetDetailPage mapboxToken="pk.test" />);

      const map = await screen.findByRole('region', { name: 'Map preview of fare stop points' });
      expect(mockGet).toHaveBeenCalledWith('/api/data/app/fare_stops/?revision=77');
      await waitFor(() => expect(mapboxgl.Map).toHaveBeenCalled());
      expect(mapboxgl.accessToken).toBe('pk.test');
      expect(map.querySelector('#map')).toBeInTheDocument();
      expect(map.querySelector('#map')).not.toHaveClass('govuk-!-margin-bottom-5');
      expect(map.compareDocumentPosition(screen.getByRole('table')) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
      expect(screen.queryByText('Map preview')).not.toBeInTheDocument();
    },
  );

  it.each(['warning', 'expiring', 'error'])(
    'does not render a map for a %s data set, like Django show_map',
    async (status) => {
      mockApi({ ...detailPayload, status });
      const { container } = render(<FaresDatasetDetailPage mapboxToken="pk.test" />);

      await screen.findByRole('heading', { level: 1, name: 'Fares data set name long' });
      expect(screen.queryByRole('region', { name: 'Map preview of fare stop points' })).not.toBeInTheDocument();
      expect(container.querySelector('.review-map-placeholder')).not.toBeInTheDocument();
      expect(mockGet).not.toHaveBeenCalledWith(expect.stringContaining('fare_stops'));
      expect(mapboxgl.Map).not.toHaveBeenCalled();
    },
  );

  it('explains that the map is unavailable when there is no Mapbox token', async () => {
    render(<FaresDatasetDetailPage mapboxToken="" />);

    expect(await screen.findByText('Map preview unavailable: Mapbox token is missing')).toBeInTheDocument();
    expect(mapboxgl.Map).not.toHaveBeenCalled();
  });

  it('explains that the map is unavailable when the fare stops cannot be loaded', async () => {
    mockGet.mockImplementation(async (url: string) => {
      if (url.includes('fare_stops')) throw new Error('boom');
      return detailPayload;
    });
    render(<FaresDatasetDetailPage mapboxToken="pk.test" />);

    expect(await screen.findByText('Map preview unavailable')).toBeInTheDocument();
    expect(mapboxgl.Map).not.toHaveBeenCalled();
  });

  it('links to the Django targets for editing, updating and help', async () => {
    render(<FaresDatasetDetailPage mapboxToken="pk.test" />);
    const datasetUrl = publishAppPath('/org/7/dataset/fares/42');

    const editLinks = await screen.findAllByRole('link', { name: 'Edit' });
    expect(editLinks.map((link) => link.getAttribute('href'))).toEqual([
      `${datasetUrl}/dataset-edit/`,
      `${datasetUrl}/dataset-edit/`,
    ]);
    expect(screen.getByText('Full description').closest('td')).toContainElement(editLinks[0]);
    expect(screen.getByText('Short').closest('td')).toContainElement(editLinks[1]);

    expect(screen.getByRole('link', { name: 'Update data set' })).toHaveAttribute('href', `${datasetUrl}/update/`);
    expect(screen.getByRole('link', { name: 'Deactivate data set' })).toHaveAttribute(
      'href',
      `${datasetUrl}/deactivate/`,
    );
    expect(screen.getByText('Fares data set name...')).toHaveAttribute('aria-current', 'page');
    expect(screen.getByRole('link', { name: 'View our guidelines here' })).toHaveAttribute(
      'href',
      publishAppPath('/guidance/operator-requirements'),
    );
    expect(screen.getByRole('link', { name: 'Contact support desk' })).toHaveAttribute('href', wwwPath('/contact'));
    expect(document.title).toBe('Data set detail');
  });

  it('labels the property table rows in the same order and wording as Django property_table.html', async () => {
    render(<FaresDatasetDetailPage mapboxToken="pk.test" />);

    await screen.findByRole('table');
    expect(screen.getAllByRole('rowheader').map((header) => header.textContent)).toEqual([
      'Name',
      'Data set ID',
      'Description',
      'Short description',
      'Status',
      'Owner',
      'NeTEx Version',
      'URL link',
      'Download NeTEx',
      'Last updated',
      'Number of fare zones',
      'Number of lines',
      'Number of sales offer packages',
      'Number of fare products',
      'Number of user types',
      'Earliest start date',
      'Earliest end date',
    ]);
    expect(screen.queryByText('Number of user profiles')).not.toBeInTheDocument();
  });

  describe('BODS Compliant data row (is_fares_validator_active)', () => {
    const rowHeaders = () => screen.getAllByRole('rowheader').map((header) => header.textContent);

    it('is not rendered when the fares validator flag is off', async () => {
      mockApi({ ...detailPayload, isFaresValidatorActive: false, isCompliantError: true, showReportLink: true });
      render(<FaresDatasetDetailPage mapboxToken="pk.test" />);

      await screen.findByRole('table');
      expect(screen.queryByText('BODS Compliant data')).not.toBeInTheDocument();
    });

    it('sits between Status and Owner and says Compliant without a report link', async () => {
      mockApi({ ...detailPayload, isFaresValidatorActive: true, isCompliantError: false, showReportLink: true });
      render(<FaresDatasetDetailPage mapboxToken="pk.test" />);

      await screen.findByRole('table');
      const headers = rowHeaders();
      expect(headers.indexOf('BODS Compliant data')).toBe(headers.indexOf('Status') + 1);
      expect(headers.indexOf('Owner')).toBe(headers.indexOf('BODS Compliant data') + 1);

      const cell = screen.getByText('BODS Compliant data').closest('tr')!.querySelector('td')!;
      expect(cell).toHaveAttribute('colspan', '2');
      expect(cell.querySelector('.item__value')).toHaveTextContent('Compliant');
      expect(cell).not.toHaveTextContent('Non compliant');
      expect(within(cell).queryByRole('link')).not.toBeInTheDocument();
    });

    it('shows the Non compliant warning with the Django report link when there is a validation result', async () => {
      mockApi({ ...detailPayload, isFaresValidatorActive: true, isCompliantError: true, showReportLink: true });
      render(<FaresDatasetDetailPage mapboxToken="pk.test" />);

      await screen.findByRole('table');
      const cell = screen.getByText('BODS Compliant data').closest('tr')!.querySelector('td')!;
      expect(cell.querySelector('.govuk-warning-text.stacked.govuk-\\!-margin-bottom-0')).toBeInTheDocument();
      expect(cell.querySelector('.govuk-warning-text__icon')).toHaveAttribute('aria-hidden', 'true');
      expect(cell.querySelector('.app-step-nav-related_white-top-border')).toHaveTextContent('Non compliant');
      const link = within(cell).getByRole('link', { name: 'Download validation report' });
      expect(link).toHaveClass('govuk-link', 'govuk-!-margin-left-6');
      expect(link).toHaveAttribute('href', publishAppPath('/org/7/dataset/fares-validator/77/export/'));
    });

    it('shows Non compliant without a report link when no validation result exists', async () => {
      mockApi({ ...detailPayload, isFaresValidatorActive: true, isCompliantError: true, showReportLink: false });
      render(<FaresDatasetDetailPage mapboxToken="pk.test" />);

      await screen.findByRole('table');
      const cell = screen.getByText('BODS Compliant data').closest('tr')!.querySelector('td')!;
      expect(cell).toHaveTextContent('Non compliant');
      expect(within(cell).queryByRole('link')).not.toBeInTheDocument();
    });
  });

  it('links the Last updated row to the change log with a trailing slash like Django', async () => {
    render(<FaresDatasetDetailPage mapboxToken="pk.test" />);

    const link = await screen.findByRole('link', { name: 'View change log' });
    expect(link).toHaveAttribute('href', `${publishAppPath('/org/7/dataset/fares/42')}/changelog/`);
    expect(link.closest('tr')).toHaveTextContent('Last updated');
  });

  describe('URL link and Download NeTEx rows', () => {
    const feedDownload = publishAppPath('/org/7/dataset/fares/42/download');

    it('without a publisher URL links both rows to the feed download, with the query strings Django renders', async () => {
      mockApi({ ...detailPayload, urlLink: '' });
      const { container } = render(<FaresDatasetDetailPage mapboxToken="pk.test" />);

      const publisher = await screen.findByRole('link', { name: 'Publisher URL' });
      expect(publisher).toHaveAttribute('href', `${feedDownload}?is_review=false`);
      expect(publisher).toHaveClass('govuk-link');
      expect(publisher.parentElement).toHaveClass('right-justify', 'no-wrap');
      expect(publisher.parentElement).toHaveAttribute('id', 'id-publish-review-url-link');
      expect(publisher.closest('tr')).toHaveTextContent('URL link');

      const download = screen.getByRole('link', { name: 'Download .xml' });
      expect(download).toHaveAttribute('href', `${feedDownload}?is_review=true`);
      expect(download.parentElement).toHaveClass('right-justify', 'no-wrap');
      expect(download.closest('tr')).toHaveTextContent('Download NeTEx');
      expect(container.querySelectorAll('a[href*="/download"]')).toHaveLength(2);
    });

    it('with a publisher URL links Publisher URL to it and appends is_review=true to the download link', async () => {
      mockApi({ ...detailPayload, urlLink: 'https://publisher.example/fares.xml' });
      render(<FaresDatasetDetailPage mapboxToken="pk.test" />);

      expect(await screen.findByRole('link', { name: 'Publisher URL' })).toHaveAttribute(
        'href',
        'https://publisher.example/fares.xml',
      );
      expect(screen.getByRole('link', { name: 'Download .xml' })).toHaveAttribute(
        'href',
        'https://publisher.example/fares.xml?is_review=true',
      );
    });

    it('appends is_review=true with & when the publisher URL already has query parameters', async () => {
      mockApi({ ...detailPayload, urlLink: 'https://publisher.example/fares.xml?token=abc' });
      render(<FaresDatasetDetailPage mapboxToken="pk.test" />);

      expect(await screen.findByRole('link', { name: 'Download .xml' })).toHaveAttribute(
        'href',
        'https://publisher.example/fares.xml?token=abc&is_review=true',
      );
    });

    it('still shows the Publisher URL link when the API has no urlLink at all', async () => {
      render(<FaresDatasetDetailPage mapboxToken="pk.test" />);

      expect(await screen.findByRole('link', { name: 'Publisher URL' })).toHaveAttribute(
        'href',
        `${feedDownload}?is_review=false`,
      );
    });
  });
});
