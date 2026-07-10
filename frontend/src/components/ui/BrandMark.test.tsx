import { render } from '@testing-library/react';
import { BrandMark } from './BrandMark';

describe('BrandMark', () => {
  it('renders an SVG element', () => {
    const { container } = render(<BrandMark />);
    const svg = container.querySelector('svg');
    expect(svg).toBeInTheDocument();
  });

  it('renders with the default size (31)', () => {
    const { container } = render(<BrandMark />);
    const svg = container.querySelector('svg');
    expect(svg).toHaveAttribute('width', '31');
    expect(svg).toHaveAttribute('height', '31');
  });

  it('renders with a custom size', () => {
    const { container } = render(<BrandMark size={64} />);
    const svg = container.querySelector('svg');
    expect(svg).toHaveAttribute('width', '64');
    expect(svg).toHaveAttribute('height', '64');
  });

  it('contains expected path elements', () => {
    const { container } = render(<BrandMark />);
    const paths = container.querySelectorAll('path');
    expect(paths).toHaveLength(5);
  });
});
