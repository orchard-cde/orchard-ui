import { render, screen } from '@testing-library/react';
import MissingSecretsPanel from '../MissingSecretsPanel';

const warn = (over: Partial<{ name: string; description: string | null; documentationUrl: string | null }>) =>
  ({ name: 'NPM_TOKEN', description: null, documentationUrl: null, ...over });

test('renders nothing for an empty or undefined list', () => {
  const { container, rerender } = render(<MissingSecretsPanel warnings={[]} />);
  expect(container).toBeEmptyDOMElement();
  rerender(<MissingSecretsPanel warnings={undefined} />);
  expect(container).toBeEmptyDOMElement();
});

test('lists names, descriptions, documentation and the manage link', () => {
  render(<MissingSecretsPanel warnings={[
    warn({ description: 'Read token', documentationUrl: 'https://example.com/tokens' }),
    warn({ name: 'AWS_KEY' }),
  ]} />);
  expect(screen.getByText('Missing secrets')).toBeInTheDocument();
  expect(screen.getByText('NPM_TOKEN')).toBeInTheDocument();
  expect(screen.getByText('Read token')).toBeInTheDocument();
  expect(screen.getByRole('link', { name: 'Documentation' })).toHaveAttribute('href', 'https://example.com/tokens');
  expect(screen.getByText('AWS_KEY')).toBeInTheDocument();
  expect(screen.getByRole('link', { name: 'Manage secrets' })).toHaveAttribute('href', '/secrets');
});

test('links inherit the alert text colour', () => {
  render(<MissingSecretsPanel warnings={[warn({ documentationUrl: 'https://example.com/t' })]} />);
  expect(screen.getByRole('link', { name: 'Documentation' })).toHaveStyle({ color: 'inherit' });
  expect(screen.getByRole('link', { name: 'Manage secrets' })).toHaveStyle({ color: 'inherit' });
});

test.each(['javascript:alert(1)', 'docs/tokens', 'file:///etc/passwd'])(
  'renders a non-http documentationUrl as text: %s', (url) => {
    render(<MissingSecretsPanel warnings={[warn({ documentationUrl: url })]} />);
    expect(screen.queryByRole('link', { name: 'Documentation' })).toBeNull();
    expect(screen.getByText(url)).toBeInTheDocument();
  },
);
