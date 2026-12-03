import { render, screen } from '@testing-library/react';
import { DataQualitySection } from './DataQualitySection';

jest.mock('@/config/client', () => ({
  TXC_PROFILE_VERSION: '2.5',
  TXC_SCHEMA_VERSION: '2.5.1',
}));

describe('DataQualitySection', () => {
  it('uses the profile and schema versions independently', () => {
    render(<DataQualitySection />);

    expect(screen.getByText('TransXChange Version 2.5 profile v1.1b')).toBeInTheDocument();
    expect(screen.getByText('Validation against TxC-PTI 1.1b profile')).toBeInTheDocument();
    expect(screen.getByText(/TransXChange Version 2.5 TxC-PTI 1.1.b data/)).toBeInTheDocument();
    expect(screen.getByText(/checked against the TxC 2.5.1 schema/)).toBeInTheDocument();
    expect(screen.getByRole('link', { name: /differences between the TxC 2.5.1 schema/ })).toBeInTheDocument();
  });
});
