import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import NavSidebar from '../NavSidebar';

jest.mock('next/navigation', () => ({
  usePathname: jest.fn(() => '/groves'),
}));

describe('NavSidebar', () => {
  it('links to Groves, Nursery, Apiary and Knothole', () => {
    render(<NavSidebar />);

    expect(screen.getByRole('link', { name: 'Groves' })).toHaveAttribute('href', '/groves');
    expect(screen.getByRole('link', { name: 'Nursery' })).toHaveAttribute('href', '/nursery');
    expect(screen.getByRole('link', { name: 'Apiary' })).toHaveAttribute('href', '/apiary');
    expect(screen.getByRole('link', { name: 'Knothole' })).toHaveAttribute('href', '/secrets');
  });

  it('explains Knothole with a Secrets tooltip', async () => {
    const user = userEvent.setup();
    render(<NavSidebar />);

    await user.hover(screen.getByRole('link', { name: 'Knothole' }));
    expect(await screen.findByRole('tooltip')).toHaveTextContent('Secrets');
  });
});
