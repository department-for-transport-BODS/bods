import Link from 'next/link';
import { connection } from 'next/server';
import { serverConfig } from '@/config/server';
import { NetexHelp, SiriSxHelp, SiriVmHelp, TxcHelp } from '@/components/data/bulk-download/help-modals';
import { datasetListPath } from '@/lib/dataset-paths';
import { DataHelpSidebar } from '@/components/data/DataHelpSidebar';
import { Breadcrumbs } from '@/components/shared/Breadcrumbs';
import { HOSTS, PTI_PROFILE_VERSION, TXC_PROFILE_VERSION, dataPath } from '@/config/client';

export default async function DataSearchSelectPage() {
  // The PTI profile URL is a runtime (ECS) value, so never prerender it at build time.
  await connection();

  return (
    <>
      <div className="govuk-width-container">
        <Breadcrumbs
          items={[
            { label: 'Bus Open Data Service', href: HOSTS.www },
            { label: 'Find Bus Open Data', href: HOSTS.data },
            { label: 'Browse', href: dataPath('/search'), current: true },
          ]}
        />
      </div>

      <div className="app-masthead">
        <div className="govuk-width-container">
          <div className="govuk-grid-row govuk-!-margin-top-5">
            <div className="govuk-grid-column-two-thirds govuk-!-padding-left-0 govuk-!-padding-right-9">
              <h1 className="govuk-heading-xl app-masthead__title">Browse bus open data</h1>
              <p className="govuk-body">
                You can browse the individual data sets or data feeds provided by the publishers.
                By clicking on a data set or data feed you can see its metadata, description and
                more information. You can also subscribe, download or use the API for specific data
                from the browse section with a registered account.
              </p>
            </div>
          </div>
        </div>
      </div>

      <div className="govuk-width-container">
        <main className="govuk-main-wrapper" id="main-content" role="main">
          <div className="govuk-grid-row">
            <div className="govuk-grid-column-two-thirds">
              <div className="govuk-!-padding-right-9">
                <div className="govuk-grid-row">
                  <Link className="govuk-link-bold govuk-body" href={datasetListPath('TIMETABLE', { status: 'live' })}>
                    Timetables data
                  </Link>
                  <p className="govuk-body govuk-!-padding-top-3">
                    You can filter and browse specific timetables data on the service.
                  </p>
                  <ul className="govuk-list">
                    <li><strong>Format :</strong> TXC {TXC_PROFILE_VERSION} PTI {PTI_PROFILE_VERSION}.b <TxcHelp ptiPdfUrl={serverConfig.ptiPdfUrl} /></li>
                    <li><strong>File type :</strong> XML file</li>
                    <li><strong>Data type :</strong> Static</li>
                    <li><strong>Data source :</strong> BODS</li>
                  </ul>
                </div>

                <div className="govuk-grid-row govuk-!-margin-top-7">
                  <Link className="govuk-link-bold govuk-body" href={datasetListPath('AVL', { status: 'live' })}>
                    Location data
                  </Link>
                  <p className="govuk-body govuk-!-padding-top-3">
                    You can filter and browse the live locations of buses at a specific point in
                    time.
                  </p>
                  <ul className="govuk-list">
                    <li><strong>Format :</strong> SIRI-VM <SiriVmHelp /></li>
                    <li><strong>File type :</strong> XML file</li>
                    <li><strong>Data type :</strong> Real-time</li>
                    <li><strong>Data source :</strong> BODS</li>
                  </ul>
                </div>

                <div className="govuk-grid-row govuk-!-margin-top-7">
                  <Link className="govuk-link-bold govuk-body" href={datasetListPath('FARES', { status: 'live' })}>
                    Fares data
                  </Link>
                  <p className="govuk-body govuk-!-padding-top-3">
                    You can filter and browse specific fares data on the service.
                  </p>
                  <ul className="govuk-list">
                    <li><strong>Format :</strong> NeTEx <NetexHelp /></li>
                    <li><strong>File type :</strong> XML file</li>
                    <li><strong>Data type :</strong> Static</li>
                    <li><strong>Data source :</strong> BODS</li>
                  </ul>
                </div>

                <div className="govuk-grid-row govuk-!-margin-top-7">
                  <Link className="govuk-link-bold govuk-body" href={dataPath('/disruptions/organisations/')}>
                    Disruption data
                  </Link>
                  <p className="govuk-body govuk-!-padding-top-3">
                    You can browse specific disruption data.
                  </p>
                  <ul className="govuk-list">
                    <li><strong>Format :</strong> SIRI-SX <SiriSxHelp /></li>
                    <li><strong>File type :</strong> XML file</li>
                    <li><strong>Data type :</strong> Real-time</li>
                    <li><strong>Data source :</strong> Local authorities</li>
                  </ul>
                </div>
              </div>
            </div>

            <DataHelpSidebar />
          </div>
        </main>
      </div>
    </>
  );
}

/**
 * Metadata for the page
 */
export const metadata = {
  title: 'Browse',
  description: 'Browse bus open data by type, including timetables, location, fares and disruption data.',
};
