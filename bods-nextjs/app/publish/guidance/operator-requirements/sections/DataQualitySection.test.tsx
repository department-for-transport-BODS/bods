import { render, screen } from '@testing-library/react';
import { SupportConfigProvider } from '@/components/shared/SupportConfigProvider';
import { DataQualitySection } from './DataQualitySection';

jest.mock('@/config/client', () => ({
  PTI_PROFILE_VERSION: '1.2',
  TXC_PROFILE_VERSION: '2.5',
  TXC_SCHEMA_VERSION: '2.5.1',
}));

describe('DataQualitySection', () => {
  it('uses the TXC profile, schema and PTI profile versions independently', () => {
    render(
      <SupportConfigProvider supportEmail="support@example.test" ptiPdfUrl="https://example.test/pti.pdf">
        <DataQualitySection />
      </SupportConfigProvider>,
    );

    expect(screen.getByText('TransXChange Version 2.5 profile v1.2b')).toBeInTheDocument();
    expect(screen.getByText('Validation against TxC-PTI 1.2b profile')).toBeInTheDocument();
    expect(screen.getByText(/TransXChange Version 2.5 TxC-PTI 1.2.b data/)).toBeInTheDocument();
    expect(screen.getByText(/checked against the TxC 2.5.1 schema/)).toBeInTheDocument();
    expect(screen.getByText(/PTI profile v1.2 is an additional mandate/)).toBeInTheDocument();
    expect(screen.getByText(/files non-compliant to the PTI profile 1.2/)).toBeInTheDocument();
    expect(screen.getByRole('link', { name: /differences between the TxC 2.5.1 schema and the PTI profile v1.2/ }))
      .toHaveAttribute('href', 'https://example.test/pti.pdf');
    expect(screen.getByText('Validation against SIRI-VM PTI and data matching v1.1')).toBeInTheDocument();
  });
});
