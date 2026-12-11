import { RuleTester } from 'eslint';
import rule from './no-weak-assertions';

const ruleTester = new RuleTester({
  languageOptions: { ecmaVersion: 'latest', sourceType: 'module' },
});

ruleTester.run('no-weak-assertions', rule, {
  valid: [
    // Mixed weak + strong assertions in the same block pass.
    `it('renders', () => {
      render(el);
      expect(screen.getByText('hi')).toBeInTheDocument();
      expect(screen.getByText('hi')).toHaveTextContent('hi');
    });`,
    // Strong-only assertions pass.
    `it('computes', () => {
      expect(add(1, 2)).toBe(3);
    });`,
    // Weak matchers WITHOUT a DOM context are contract assertions, not
    // theater - a "returns null" spec states the contract directly.
    `it('returns null on miss', () => {
      expect(findNode('x')).toBeNull();
    });`,
    `it('parses config', () => {
      expect(parse('')).toBeDefined();
      expect(flag).toBeTruthy();
    });`,
    // Zero direct expect() calls - custom assertion helpers own the check.
    `it('renders list', () => {
      renderJobListLoaded(list);
    });`,
    // Expects outside test callbacks are not inspected.
    `const check = () => expect(x).toBeTruthy();`,
    // describe callbacks are not test blocks.
    `describe('suite', () => {
      expect(setup).toBeTruthy();
    });`,
    // Non-test calls named differently.
    `audit('name', () => {
      expect(x).toBeTruthy();
    });`,
    // .each form with a strong assertion.
    `it.each([1, 2])('case %i', (n) => {
      expect(n).toBeGreaterThan(0);
    });`,
    // Custom matcher names not in the weak set pass.
    `it('custom', () => {
      expect(x).toSatisfy((v) => v > 0);
    });`,
    // Weak matcher used on a non-expect receiver is not an assertion chain.
    `it('not expect', () => {
      render(el);
      wrapper.toBeTruthy();
    });`,
    {
      code: `it('weak but allowed', () => {
        render(el);
        expect(x).toBeTruthy();
      });`,
      options: [{ weakMatchers: ['toBeInTheDocument'] }],
    },
    {
      code: `xit('legacy name', () => {
        expect(x).toBeTruthy();
      });`,
    },
  ],
  invalid: [
    {
      code: `it('renders hero', () => {
        render(home);
        expect(screen.getByRole('heading')).toBeInTheDocument();
      });`,
      errors: [{ messageId: 'weakOnlyAssertions' }],
    },
    {
      // toBeInTheDocument is itself the DOM signal - no render() needed
      // for the block to count as render-context.
      code: `test('exists', () => {
        expect(result).toBeInTheDocument();
      });`,
      errors: [{ messageId: 'weakOnlyAssertions' }],
    },
    {
      // .not does not rescue a weak matcher - not.toBeNull is still
      // an existence check, and the query gives DOM context.
      code: `it('found', () => {
        render(el);
        expect(screen.getByText('row')).not.toBeNull();
        expect(x).toBeTruthy();
      });`,
      errors: [{ messageId: 'weakOnlyAssertions' }],
    },
    {
      code: `it('async weak', async () => {
        render(el);
        await load();
        expect(data).toBeDefined();
      });`,
      errors: [{ messageId: 'weakOnlyAssertions' }],
    },
    {
      // Destructured query helper is a DOM signal too.
      code: `it.each([1, 2])('case %i', (n) => {
        const { getByText } = render(el);
        expect(getByText('x')).toBeTruthy();
      });`,
      errors: [{ messageId: 'weakOnlyAssertions' }],
    },
    {
      code: `it.skip('skipped weak', () => {
        render(el);
        expect(x).toBeDefined();
      });`,
      errors: [{ messageId: 'weakOnlyAssertions' }],
    },
    {
      // Function-expression callback form.
      code: `it('func expr', function () {
        render(el);
        expect(x).toBeTruthy();
      });`,
      errors: [{ messageId: 'weakOnlyAssertions' }],
    },
    {
      // Custom testFunctions option picks up suite-local names.
      code: `check('thing', () => {
        render(el);
        expect(x).toBeTruthy();
      });`,
      options: [{ testFunctions: ['it', 'test', 'check'] }],
      errors: [{ messageId: 'weakOnlyAssertions' }],
    },
    {
      // Two weak-only blocks in one file report twice.
      code: `it('a', () => { render(el); expect(x).toBeTruthy(); });
            it('b', () => { render(el); expect(y).toBeDefined(); });`,
      errors: [
        { messageId: 'weakOnlyAssertions' },
        { messageId: 'weakOnlyAssertions' },
      ],
    },
    {
      // Custom weakMatchers replaces the default set.
      code: `it('custom weak', () => {
        render(el);
        expect(x).toSatisfy(() => true);
      });`,
      options: [{ weakMatchers: ['toSatisfy'] }],
      errors: [{ messageId: 'weakOnlyAssertions' }],
    },
  ],
});
