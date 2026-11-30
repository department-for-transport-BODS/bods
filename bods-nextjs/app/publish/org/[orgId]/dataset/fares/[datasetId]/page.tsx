import { connection } from 'next/server';
import { serverConfig } from '@/config/server';
import FaresDatasetDetailPageContent from './FaresDatasetDetailPageContent';

export const metadata = { title: 'Data set detail' };

export default async function FaresDatasetDetailPage() {
  await connection();

  return <FaresDatasetDetailPageContent mapboxToken={serverConfig.mapboxToken} />;
}
