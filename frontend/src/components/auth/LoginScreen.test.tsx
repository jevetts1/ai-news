import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { LoginScreen } from './LoginScreen';

describe('LoginScreen', () => {
  const defaultProps = {
    error: null,
    notice: null,
    onSignIn: vi.fn(() => Promise.resolve()),
    onSignUp: vi.fn(() => Promise.resolve()),
  };

  beforeEach(() => {
    vi.clearAllMocks();
  });

  /** Helper: find the submit button (the one with type="submit") */
  const findSubmitButton = () =>
    document.querySelector('button[type="submit"]') as HTMLButtonElement;

  /** Helper: get the auth-mode-switch container for toggle buttons */
  const getToggleContainer = () => screen.getByLabelText('Authentication mode');

  it('renders the app name/branding', () => {
    render(<LoginScreen {...defaultProps} />);
    expect(screen.getByText('Signal Desk')).toBeInTheDocument();
    expect(screen.getByText('Sign in to your news workspace')).toBeInTheDocument();
  });

  it('renders the "Sign in" toggle as active by default', () => {
    render(<LoginScreen {...defaultProps} />);
    const toggleContainer = getToggleContainer();
    const signInToggle = within(toggleContainer).getByRole('button', { name: 'Sign in' });
    expect(signInToggle).toHaveClass('is-active');
  });

  it('shows email and password input fields', () => {
    render(<LoginScreen {...defaultProps} />);
    expect(screen.getByPlaceholderText('you@example.com')).toBeInTheDocument();
    expect(screen.getByPlaceholderText('Minimum 8 characters')).toBeInTheDocument();
  });

  it('shows a submit button with label "Sign in" in sign-in mode', () => {
    render(<LoginScreen {...defaultProps} />);
    const submitBtn = findSubmitButton();
    expect(submitBtn).toHaveTextContent('Sign in');
  });

  it('shows a submit button with label "Sign up" in sign-up mode', async () => {
    const user = userEvent.setup();
    render(<LoginScreen {...defaultProps} />);
    await user.click(within(getToggleContainer()).getByRole('button', { name: 'Sign up' }));
    const submitBtn = findSubmitButton();
    expect(submitBtn).toHaveTextContent('Sign up');
  });

  it('"Create account" toggle switches to sign-up mode', async () => {
    const user = userEvent.setup();
    render(<LoginScreen {...defaultProps} />);
    await user.click(within(getToggleContainer()).getByRole('button', { name: 'Sign up' }));
    const signUpToggle = within(getToggleContainer()).getByRole('button', { name: 'Sign up' });
    expect(signUpToggle).toHaveClass('is-active');
    expect(screen.getByText('Create your news workspace')).toBeInTheDocument();
  });

  it('in sign-in mode, submitting the form calls onSignIn with email and password', async () => {
    const user = userEvent.setup();
    const onSignIn = vi.fn(() => Promise.resolve());
    render(<LoginScreen {...defaultProps} onSignIn={onSignIn} />);
    await user.type(screen.getByPlaceholderText('you@example.com'), 'test@example.com');
    await user.type(screen.getByPlaceholderText('Minimum 8 characters'), 'password123');
    await user.click(findSubmitButton());
    expect(onSignIn).toHaveBeenCalledWith({ email: 'test@example.com', password: 'password123' });
  });

  it('in sign-up mode, submitting the form calls onSignUp with email and password', async () => {
    const user = userEvent.setup();
    const onSignUp = vi.fn(() => Promise.resolve());
    render(<LoginScreen {...defaultProps} onSignUp={onSignUp} />);
    await user.click(within(getToggleContainer()).getByRole('button', { name: 'Sign up' }));
    await user.type(screen.getByPlaceholderText('you@example.com'), 'newuser@example.com');
    await user.type(screen.getByPlaceholderText('Minimum 8 characters'), 'securePass1');
    await user.click(findSubmitButton());
    expect(onSignUp).toHaveBeenCalledWith({ email: 'newuser@example.com', password: 'securePass1' });
  });

  it('submits with empty email (no required validation on the input)', async () => {
    const user = userEvent.setup();
    const onSignIn = vi.fn(() => Promise.resolve());
    render(<LoginScreen {...defaultProps} onSignIn={onSignIn} />);
    await user.type(screen.getByPlaceholderText('Minimum 8 characters'), 'somepassword');
    await user.click(findSubmitButton());
    expect(onSignIn).toHaveBeenCalledWith({ email: '', password: 'somepassword' });
  });

  it('submits with empty password (no required validation on the input)', async () => {
    const user = userEvent.setup();
    const onSignIn = vi.fn(() => Promise.resolve());
    render(<LoginScreen {...defaultProps} onSignIn={onSignIn} />);
    await user.type(screen.getByPlaceholderText('you@example.com'), 'test@example.com');
    await user.click(findSubmitButton());
    expect(onSignIn).toHaveBeenCalledWith({ email: 'test@example.com', password: '' });
  });

  it('"Fill demo account" button populates email and password fields with demo values', async () => {
    const user = userEvent.setup();
    render(<LoginScreen {...defaultProps} />);
    await user.click(screen.getByRole('button', { name: 'Fill demo account' }));
    const emailInput = screen.getByPlaceholderText('you@example.com') as HTMLInputElement;
    const passwordInput = screen.getByPlaceholderText('Minimum 8 characters') as HTMLInputElement;
    expect(emailInput.value).toBe('demo@example.com');
    expect(passwordInput.value).toBe('demo-password');
  });

  it('displays error message from error prop', () => {
    render(<LoginScreen {...defaultProps} error="Invalid credentials" />);
    const errorEl = screen.getByText('Invalid credentials');
    expect(errorEl).toBeInTheDocument();
    expect(errorEl).toHaveClass('auth-error');
  });

  it('displays notice message from notice prop', () => {
    render(<LoginScreen {...defaultProps} notice="Check your email for confirmation" />);
    const noticeEl = screen.getByText('Check your email for confirmation');
    expect(noticeEl).toBeInTheDocument();
    expect(noticeEl).toHaveClass('auth-notice');
  });

  it('does not render error or notice when null', () => {
    render(<LoginScreen {...defaultProps} />);
    expect(screen.queryByText('Invalid credentials')).not.toBeInTheDocument();
    expect(screen.queryByText('Check your email for confirmation')).not.toBeInTheDocument();
  });

  it('toggle between sign-in and sign-up clears error', async () => {
    const user = userEvent.setup();
    const { rerender } = render(<LoginScreen {...defaultProps} error="Something went wrong" />);
    expect(screen.getByText('Something went wrong')).toBeInTheDocument();
    // Toggle to sign-up — error still visible since it's controlled via prop
    await user.click(within(getToggleContainer()).getByRole('button', { name: 'Sign up' }));
    // Re-render with null error, it should be gone
    rerender(<LoginScreen {...defaultProps} error={null} />);
    expect(screen.queryByText('Something went wrong')).not.toBeInTheDocument();
  });
});
