import { RuleTester } from 'eslint';
import rule from './no-presence-only-tests';

const ruleTester = new RuleTester({
  languageOptions: { ecmaVersion: 'latest', sourceType: 'module' },
});

ruleTester.run('no-presence-only-tests', rule, {
  valid: [
    // Strong assertions in a DOM context pass.
    `it('shows error', () => {
      render(el);
      expect(screen.getByRole('alert')).toHaveTextContent('went wrong');
    });`,
    `it('wires live region', () => {
      render(el);
      expect(screen.getByRole('status')).toHaveAttribute('aria-live', 'polite');
    });`,
    `it('submits payload', async () => {
      render(el);
      await user.click(screen.getByRole('button'));
      expect(onSubmit).toHaveBeenCalledWith({ id: '1' });
    });`,
    // Mixed weak + strong: one real assertion is enough.
    `it('renders', () => {
      render(el);
      expect(screen.getByText('hi')).toBeInTheDocument();
      expect(screen.getByText('hi')).toBeVisible();
      expect(screen.getByRole('button')).toHaveAttribute('type', 'button');
    });`,
    // Negated strong assertions count.
    `it('omits section', () => {
      render(el);
      expect(screen.queryByText('Summary')).not.toBeInTheDocument();
      expect(screen.getByRole('heading')).toHaveTextContent('Title');
    });`,
    // Non-tautological text asserts pass: different literal than query.
    `it('shows label', () => {
      render(el);
      expect(screen.getByText('hi')).toHaveTextContent('hi there');
    });`,
    // ByRole/ByLabel queries are not tautology-checked.
    `it('names region', () => {
      render(el);
      expect(screen.getByRole('heading', { name: 'Hi' })).toHaveTextContent('Hi');
    });`,
    // Weak matchers WITHOUT a DOM context are contract assertions.
    `it('returns null on miss', () => {
      expect(findNode('x')).toBeNull();
    });`,
    `it('parses config', () => {
      expect(parse('')).toBeDefined();
      expect(flag).toBeTruthy();
    });`,
    // renderHook data assertions are substantive.
    `it('loads jobs', () => {
      const { result } = renderHook(() => useJobs());
      expect(result.current.jobs.length).toBeGreaterThanOrEqual(4);
    });`,
    // Zero direct expect() calls - custom helpers own the check.
    `it('renders list', () => {
      renderJobListLoaded(list);
    });`,
    // Expects outside test callbacks are not inspected.
    `const check = () => expect(x).toBeTruthy();`,
    `describe('suite', () => {
      expect(setup).toBeTruthy();
    });`,
    // Non-test calls named differently.
    `audit('name', () => {
      render(el);
      expect(x).toBeTruthy();
    });`,
    // .each form with a strong assertion.
    `it.each([1, 2])('case %i', (n) => {
      render(el);
      expect(n).toBeGreaterThan(0);
    });`,
    // toBeEmptyDOMElement alone is weak; paired with content it passes.
    `it('renders nothing extra', () => {
      const { container } = render(el);
      expect(container.querySelector('.extra')).toBeEmptyDOMElement();
      expect(screen.getByText('body')).toHaveTextContent('body text');
    });`,
    // Argumented call assertions pass.
    `it('calls handler', () => {
      render(el);
      fireEvent.click(screen.getByRole('button'));
      expect(fn).toHaveBeenCalledTimes(1);
    });`,
    // testFunctions option still works via schema default.
    `test('custom fn', () => {
      render(el);
      expect(screen.getByRole('alert')).toHaveTextContent('x');
    });`,
  ],
  invalid: [
    // Every weak matcher alone fails.
    {
      code: `it('renders', () => {
        render(el);
        expect(screen.getByText('hi')).toBeInTheDocument();
      });`,
      errors: [{ messageId: 'missingStrongAssertion' }],
    },
    {
      code: `it('renders', () => {
        render(el);
        expect(screen.getByText('hi')).toBeVisible();
      });`,
      errors: [{ messageId: 'missingStrongAssertion' }],
    },
    {
      code: `it('enables', () => {
        render(el);
        expect(screen.getByRole('button')).toBeEnabled();
      });`,
      errors: [{ messageId: 'missingStrongAssertion' }],
    },
    {
      code: `it('hides', () => {
        render(el);
        expect(screen.queryByRole('alert')).not.toBeInTheDocument();
      });`,
      errors: [{ messageId: 'missingStrongAssertion' }],
    },
    {
      code: `it('empty', () => {
        const { container } = render(el);
        expect(container).toBeEmptyDOMElement();
      });`,
      errors: [{ messageId: 'missingStrongAssertion' }],
    },
    {
      code: `it('selected', () => {
        render(el);
        expect(screen.getByRole('option')).toBeSelected();
      });`,
      errors: [{ messageId: 'missingStrongAssertion' }],
    },
    // Presence checks via .not on weak matchers still count as weak.
    {
      code: `it('absent', () => {
        render(el);
        expect(screen.queryByText('x')).toBeNull();
        expect(screen.queryByText('y')).not.toBeInTheDocument();
      });`,
      errors: [{ messageId: 'missingStrongAssertion' }],
    },
    // Tautological text assertions.
    {
      code: `it('tautology', () => {
        render(el);
        expect(screen.getByText('Hi')).toHaveTextContent('Hi');
      });`,
      errors: [{ messageId: 'tautologicalText' }],
    },
    {
      code: `it('tautology be', () => {
        render(el);
        expect(screen.getByText('Hi')).toBe('Hi');
      });`,
      errors: [{ messageId: 'tautologicalText' }],
    },
    // Bare toHaveBeenCalled is weak even though it is a call matcher.
    {
      code: `it('called', () => {
        render(el);
        fireEvent.click(screen.getByRole('button'));
        expect(fn).toHaveBeenCalled();
      });`,
      errors: [{ messageId: 'bareCallAssertion' }],
    },
    // it.each and it.skip forms are covered.
    {
      code: `it.each([1])('case %i', (n) => {
        render(el);
        expect(screen.getByText('x')).toBeInTheDocument();
      });`,
      errors: [{ messageId: 'missingStrongAssertion' }],
    },
    {
      code: `it.skip('skipped weak', () => {
        render(el);
        expect(screen.getByText('x')).toBeVisible();
      });`,
      errors: [{ messageId: 'missingStrongAssertion' }],
    },
    // toBeInTheDocument inside expect arg still marks DOM context for
    // otherwise non-DOM-looking blocks.
    {
      code: `it('indirect dom', () => {
        const el = screen.getByText('x');
        expect(el).toBeTruthy();
      });`,
      errors: [{ messageId: 'missingStrongAssertion' }],
    },
    // File-level DOM signal: a @testing-library import marks every block
    // DOM-context even when the block itself shows no render/query call -
    // custom render helpers cannot hide weak assertions.
    {
      code: `import '@testing-library/jest-dom';
      import { renderWithProviders } from './testkit';
      it('helper render', () => {
        renderWithProviders(el);
        expect(screen.getByText('x')).toBeVisible();
      });`,
      errors: [{ messageId: 'missingStrongAssertion' }],
    },
    {
      code: `import '@testing-library/jest-dom';
      it('jest-dom only import', () => {
        expect(widget()).toBeTruthy();
      });`,
      errors: [{ messageId: 'missingStrongAssertion' }],
    },
  ],
});
