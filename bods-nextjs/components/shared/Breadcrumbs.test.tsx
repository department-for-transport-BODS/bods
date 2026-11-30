import { act, render, screen } from '@testing-library/react';
import { Breadcrumbs, type BreadcrumbItem } from './Breadcrumbs';

// jsdom serves tests from http://localhost.
const HOME = { label: 'Home', href: 'http://localhost/' };

function renderAt(path: string, items: BreadcrumbItem[]) {
  window.history.pushState({}, '', path);
  render(<Breadcrumbs items={items} />);
}

describe('Breadcrumbs', () => {
  it('renders the current page crumb as plain text with aria-current', () => {
    renderAt('/account/', [HOME, { label: 'My account', href: 'http://localhost/account/' }]);

    expect(screen.queryByRole('link', { name: 'My account' })).not.toBeInTheDocument();
    expect(screen.getByText('My account')).toHaveAttribute('aria-current', 'page');
    expect(screen.getByRole('link', { name: 'Home' })).not.toHaveAttribute('aria-current');
  });

  it('ignores trailing slash, query and hash when matching the current page', () => {
    renderAt('/account', [{ label: 'My account', href: 'http://localhost/account/?x=1#top' }]);

    expect(screen.getByText('My account')).toHaveAttribute('aria-current', 'page');
  });

  it('keeps ancestor crumbs linked', () => {
    renderAt('/org/1/dataset/2/review', [HOME, { label: 'Dataset', href: 'http://localhost/org/1/dataset/2' }]);

    expect(screen.getByRole('link', { name: 'Dataset' })).toBeInTheDocument();
    expect(document.querySelector('[aria-current]')).toBeNull();
  });

  it('does not treat a same-path crumb on another host as current', () => {
    renderAt('/account/', [{ label: 'My account', href: 'https://publish.example.test/account/' }]);

    expect(screen.getByRole('link', { name: 'My account' })).toBeInTheDocument();
  });

  it('never treats "#" crumbs as current', () => {
    renderAt('/', [{ label: 'Pending', href: '#' }]);

    expect(screen.getByRole('link', { name: 'Pending' })).toBeInTheDocument();
  });

  it('renders an explicit current crumb as plain text even with an href', () => {
    renderAt('/', [HOME, { label: 'Guidance', href: 'http://localhost/guidance', current: true }]);

    expect(screen.queryByRole('link', { name: 'Guidance' })).not.toBeInTheDocument();
    expect(screen.getByText('Guidance')).toHaveAttribute('aria-current', 'page');
  });

  it('renders crumbs without an href as plain text', () => {
    renderAt('/', [{ label: 'Here' }]);

    expect(screen.queryByRole('link')).not.toBeInTheDocument();
    expect(screen.getByText('Here')).toBeInTheDocument();
  });

  it('uses <a> for absolute URLs and next/link for relative ones', () => {
    renderAt('/elsewhere', [
      { label: 'External', href: 'https://elsewhere.test/x' },
      { label: 'Relative', href: '/other' },
    ]);

    expect(screen.getByRole('link', { name: 'External' })).toHaveAttribute('href', 'https://elsewhere.test/x');
    expect(screen.getByRole('link', { name: 'Relative' })).toHaveAttribute('href', '/other');
  });

  it('truncates long labels', () => {
    renderAt('/', [{ label: 'A very long dataset name', href: 'https://elsewhere.test/', truncateAt: 10 }]);

    expect(screen.getByRole('link', { name: 'A very lo...' })).toBeInTheDocument();
  });

  it('updates the current crumb on browser history popstate', () => {
    renderAt('/account/', [HOME, { label: 'My account', href: 'http://localhost/account/' }]);
    expect(screen.getByText('My account')).toHaveAttribute('aria-current', 'page');

    act(() => {
      window.history.pushState({}, '', '/');
      window.dispatchEvent(new PopStateEvent('popstate'));
    });

    expect(screen.getByText('Home')).toHaveAttribute('aria-current', 'page');
    expect(screen.getByRole('link', { name: 'My account' })).toBeInTheDocument();
  });
});
