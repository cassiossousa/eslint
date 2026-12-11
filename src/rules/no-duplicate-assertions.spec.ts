import { RuleTester } from 'eslint';
import tseslint from 'typescript-eslint';
import rule from './no-duplicate-assertions';

const ruleTester = new RuleTester({
  languageOptions: { ecmaVersion: 'latest', sourceType: 'module' },
});

const ruleTesterTs = new RuleTester({
  languageOptions: {
    parser: tseslint.parser,
    ecmaVersion: 'latest',
    sourceType: 'module',
  },
});

ruleTester.run('no-duplicate-assertions', rule, {
  valid: [
    // Same matcher, different targets.
    `it('two targets', () => {
       expect(first).toBe(1);
       expect(second).toBe(1);
     });`,
    // Same target, different asserted values.
    `it('two values', () => {
       expect(el).toHaveTextContent('alpha');
       expect(el).toHaveTextContent('beta');
     });`,
    // Same target, different matchers outside equivalence groups.
    `it('different matchers', () => {
       expect(el).toHaveTextContent('x');
       expect(el).toHaveClass('active');
       expect(el).toHaveAttribute('aria-expanded', 'true');
     });`,
    // Negation mismatch is a different assertion.
    `it('negated pair', () => {
       expect(el).toBeInTheDocument();
       expect(el).not.toBeVisible();
     });`,
    // Presence matcher paired with a content matcher is not redundant.
    `it('presence plus content', () => {
       expect(el).toBeInTheDocument();
       expect(el).toHaveTextContent('loaded');
     });`,
    // Duplicates across separate test blocks are independent.
    `it('first', () => { expect(a).toBe(1); });
     it('second', () => { expect(a).toBe(1); });`,
    // Same matcher with different argument expressions is meaningful.
    `it('dynamic args', () => {
       expect(mock).toHaveBeenCalledWith(makeArg(1));
       expect(mock).toHaveBeenCalledWith(makeArg(2));
     });`,
    // Different matcher families on mocks.
    `it('mock calls', () => {
       expect(fn).toHaveBeenCalledTimes(1);
       expect(fn).toHaveBeenCalledWith('x');
     });`,
    // Assertions inside a nested non-test callback still count once.
    `it('waitFor plus direct', async () => {
       await waitFor(() => expect(a).toBeGreaterThan(0));
       expect(b).toBeGreaterThan(0);
     });`,
    {
      code: `it('custom fn', () => {
         expect(x).toBe(1);
         expect(x).toBe(1);
       });`,
      options: [{ testFunctions: ['customFn'] }],
    },
  ],
  invalid: [
    // Exact repeat.
    {
      code: `it('double assert', () => {
         expect(result).toBe(42);
         expect(result).toBe(42);
       });`,
      errors: [
        {
          messageId: 'duplicateAssertion',
          data: { matcher: 'toBe', name: 'double assert' },
        },
      ],
    },
    // Presence-equivalent pair, both orders.
    {
      code: `it('present and visible', () => {
         expect(el).toBeInTheDocument();
         expect(el).toBeVisible();
       });`,
      errors: [
        {
          messageId: 'duplicateAssertion',
          data: { matcher: 'toBeVisible', name: 'present and visible' },
        },
      ],
    },
    {
      code: `it('visible then present', () => {
         expect(el).toBeVisible();
         expect(el).toBeInTheDocument();
       });`,
      errors: [{ messageId: 'duplicateAssertion' }],
    },
    // Three identical asserts report the two later ones.
    {
      code: `it('triple', () => {
         expect(x).toHaveLength(2);
         expect(x).toHaveLength(2);
         expect(x).toHaveLength(2);
       });`,
      errors: [
        { messageId: 'duplicateAssertion' },
        { messageId: 'duplicateAssertion' },
      ],
    },
    // Whitespace inside the target expression normalizes away.
    {
      code: `it('spaced target', () => {
         expect( screen.getByText('Hi') ).toBeInTheDocument();
         expect(screen.getByText('Hi')).toBeInTheDocument();
       });`,
      errors: [{ messageId: 'duplicateAssertion' }],
    },
    // Mock call assertion repeated verbatim.
    {
      code: `it('called with', () => {
         expect(save).toHaveBeenCalledWith('a', 1);
         expect(save).toHaveBeenCalledWith('a', 1);
       });`,
      errors: [{ messageId: 'duplicateAssertion' }],
    },
    // Negated exact repeat still duplicates.
    {
      code: `it('negated dup', () => {
         expect(x).not.toBeNull();
         expect(x).not.toBeNull();
       });`,
      errors: [{ messageId: 'duplicateAssertion' }],
    },
    // expect.soft chains dedupe the same way.
    {
      code: `it('soft dup', () => {
         expect.soft(x).toBe(1);
         expect.soft(x).toBe(1);
       });`,
      errors: [{ messageId: 'duplicateAssertion' }],
    },
  ],
});

ruleTesterTs.run('no-duplicate-assertions (ts)', rule, {
  valid: [
    {
      code: `it('ts distinct', () => {
         expect(x as number).toBe(1);
         expect(x as string).toBe('a');
       });`,
    },
  ],
  invalid: [
    {
      code: `it('ts dup', () => {
         expect(x!).toBe(1);
         expect(x!).toBe(1);
       });`,
      errors: [{ messageId: 'duplicateAssertion' }],
    },
  ],
});
