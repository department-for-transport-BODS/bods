'use client';

import { useSyncExternalStore } from 'react';
import Link from 'next/link';

export interface BreadcrumbItem {
  label: string;
  href?: string;
  current?: boolean;
  truncateAt?: number;
}

interface BreadcrumbsProps {
  items: BreadcrumbItem[];
}

function formatLabel(label: string, truncateAt?: number) {
  if (!truncateAt || label.length <= truncateAt) {
    return label;
  }

  return `${label.slice(0, truncateAt - 1)}...`;
}

function isExternalHref(href: string) {
  return href.startsWith('http://') || href.startsWith('https://');
}

const trimSlash = (pathname: string) => pathname.replace(/\/+$/, '') || '/';

// `#` crumbs are placeholders (Django's "not yet created" entries), never self-links.
function isCurrentPageHref(href: string, host: string, pathname: string) {
  if (href.startsWith('#')) {
    return false;
  }
  try {
    const target = new URL(href, `http://${host}`);
    return target.host === host && trimSlash(target.pathname) === trimSlash(pathname);
  } catch {
    return false;
  }
}

// Server snapshot is null so hydration matches the server HTML; the client re-reads
// the location after hydration, on popstate, and whenever a page re-renders after navigation.
const subscribeToLocation = (onStoreChange: () => void) => {
  window.addEventListener('popstate', onStoreChange);
  return () => window.removeEventListener('popstate', onStoreChange);
};
const currentLocation = () => `${window.location.host}${window.location.pathname}`;
const serverLocation = () => null;

export function Breadcrumbs({ items }: BreadcrumbsProps) {
  const location = useSyncExternalStore(subscribeToLocation, currentLocation, serverLocation);
  const slash = location?.indexOf('/') ?? -1;
  const host = location?.slice(0, slash);
  const pathname = location?.slice(slash) ?? '';

  return (
    <nav className="govuk-breadcrumbs" aria-label="Breadcrumb">
      <ol className="govuk-breadcrumbs__list">
        {items.map((item, index) => {
          const label = formatLabel(item.label, item.truncateAt);
          const { href } = item;
          const isCurrentPage =
            item.current === true || (!!href && !!host && isCurrentPageHref(href, host, pathname));

          return (
            <li
              key={`${index}-${href ?? 'current'}-${item.label}`}
              className="govuk-breadcrumbs__list-item"
              aria-current={isCurrentPage ? 'page' : undefined}
            >
              {!href || isCurrentPage ? (
                label
              ) : isExternalHref(href) ? (
                <a className="govuk-breadcrumbs__link" href={href}>
                  {label}
                </a>
              ) : (
                <Link className="govuk-breadcrumbs__link" href={href}>
                  {label}
                </Link>
              )}
            </li>
          );
        })}
      </ol>
    </nav>
  );
}