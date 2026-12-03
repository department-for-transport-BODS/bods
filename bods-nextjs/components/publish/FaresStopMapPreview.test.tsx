import { act, render, screen, waitFor } from '@testing-library/react';
import mapboxgl from 'mapbox-gl';
import { api } from '@/lib/api-client';
import { FaresStopMapPreview } from './FaresStopMapPreview';

jest.mock('@/lib/api-client', () => {
  const actual = jest.requireActual('@/lib/api-client');
  return { ...actual, api: { get: jest.fn() } };
});

const mockMapOn = jest.fn();
const mockMapRemove = jest.fn();

jest.mock('mapbox-gl', () => ({
  Map: jest.fn(),
  NavigationControl: jest.fn(),
  Popup: jest.fn(),
  LngLatBounds: jest.fn(),
  accessToken: '',
}));

const mockGet = api.get as jest.Mock;
const MockMap = mapboxgl.Map as unknown as jest.Mock;

const stops = {
  features: [
    {
      geometry: { type: 'Point', coordinates: [-0.4, 51.9] },
      properties: { id: 1, atco_code: '0200A', common_name: 'High Street' },
    },
  ],
};

describe('FaresStopMapPreview', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    mockMapOn.mockReset();
    mockGet.mockResolvedValue(stops);
    MockMap.mockImplementation(() => ({
      on: mockMapOn,
      addControl: jest.fn(),
      remove: mockMapRemove,
    }));
  });

  it('does not request stops until a revision id is known', () => {
    render(<FaresStopMapPreview mapboxToken="pk.test" />);

    expect(mockGet).not.toHaveBeenCalled();
    expect(screen.getByText('Map preview unavailable')).toBeInTheDocument();
  });

  it('shows the unavailable message when Mapbox fails before the style loads', async () => {
    render(<FaresStopMapPreview revisionId={5} mapboxToken="pk.bad" />);

    await waitFor(() => expect(MockMap).toHaveBeenCalled());
    const onError = mockMapOn.mock.calls.find(([event]) => event === 'error')?.[1];
    expect(onError).toBeDefined();
    act(() => onError({ error: new Error('401') }));

    expect(await screen.findByText('Map preview unavailable')).toBeInTheDocument();
    expect(screen.queryByRole('region', { name: 'Map preview of fare stop points' })).not.toBeInTheDocument();
    expect(mockMapRemove).toHaveBeenCalled();
  });

  it('keeps the map when a tile error happens after the style has loaded', async () => {
    mockMapOn.mockImplementation((event: string, handler: () => void) => {
      if (event === 'load') handler();
    });
    MockMap.mockImplementation(() => ({
      on: mockMapOn,
      addControl: jest.fn(),
      addSource: jest.fn(),
      addLayer: jest.fn(),
      fitBounds: jest.fn(),
      remove: mockMapRemove,
    }));
    (mapboxgl.LngLatBounds as unknown as jest.Mock).mockImplementation(() => ({
      extend: jest.fn(),
      isEmpty: () => true,
    }));
    render(<FaresStopMapPreview revisionId={5} mapboxToken="pk.test" />);

    await waitFor(() => expect(MockMap).toHaveBeenCalled());
    const onError = mockMapOn.mock.calls.find(([event]) => event === 'error')?.[1];
    onError({ error: new Error('tile 404') });

    expect(screen.getByRole('region', { name: 'Map preview of fare stop points' })).toBeInTheDocument();
  });

  it('shows the unavailable message when Mapbox cannot be initialised', async () => {
    MockMap.mockImplementation(() => {
      throw new Error('Failed to initialize WebGL');
    });
    render(<FaresStopMapPreview revisionId={5} mapboxToken="pk.test" />);

    expect(await screen.findByText('Map preview unavailable')).toBeInTheDocument();
  });

  it('retries map initialisation when revisionId or mapboxToken changes after a failure', async () => {
    const { rerender } = render(<FaresStopMapPreview revisionId={5} mapboxToken="pk.bad" />);

    await waitFor(() => expect(MockMap).toHaveBeenCalledTimes(1));
    const onError = mockMapOn.mock.calls.find(([event]) => event === 'error')?.[1];
    act(() => onError({ error: new Error('401') }));
    expect(await screen.findByText('Map preview unavailable')).toBeInTheDocument();

    rerender(<FaresStopMapPreview revisionId={6} mapboxToken="pk.good" />);

    await waitFor(() => expect(MockMap).toHaveBeenCalledTimes(2));
    expect(screen.getByRole('region', { name: 'Map preview of fare stop points' })).toBeInTheDocument();
  });

  it('omits bottom margin on the placeholder when withBottomMargin is false', () => {
    const { container } = render(<FaresStopMapPreview mapboxToken="pk.test" withBottomMargin={false} />);

    const placeholder = container.querySelector('.review-map-placeholder');
    expect(placeholder).toBeInTheDocument();
    expect(placeholder).not.toHaveClass('govuk-!-margin-bottom-5');
  });
});
