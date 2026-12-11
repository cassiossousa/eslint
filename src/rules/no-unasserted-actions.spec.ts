import { RuleTester } from 'eslint';
import tseslint from 'typescript-eslint';
import rule from './no-unasserted-actions';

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

ruleTester.run('no-unasserted-actions', rule, {
  valid: [
    // Interaction followed by an assertion.
    `it('clicks and asserts', () => {
       fireEvent.click(button);
       expect(screen.getByText('Done')).toBeInTheDocument();
     });`,
    // Awaited user-event interaction then assertion.
    `it('types and asserts', async () => {
       const user = userEvent.setup();
       await user.type(input, 'hello');
       expect(input).toHaveValue('hello');
     });`,
    // Multiple interactions, one trailing assertion covers the block.
    `it('edits two fields', async () => {
       const user = userEvent.setup();
       await user.type(first, 'a');
       await user.type(second, 'b');
       expect(saveMock).toHaveBeenCalledWith('a', 'b');
     });`,
    // Interaction wrapped inside expect() is asserted by construction.
    `it('rejects on click', () => {
       expect(() => user.click(button)).toThrow('nope');
     });`,
    `it('resolves on click', async () => {
       await expect(user.click(button)).resolves.toBeUndefined();
     });`,
    // Assertions without interactions are fine.
    `it('pure assertion', () => {
       expect(compute()).toBe(42);
     });`,
    // Non-test callbacks are not scanned.
    `describe('suite', () => {
       beforeEach(() => { fireEvent.click(button); });
     });`,
    // userEvent.setup() itself is not an interaction.
    `it('sets up user', () => {
       const user = userEvent.setup();
       expect(user).toBeDefined();
     });`,
    // Methods outside the interaction set pass.
    `it('calls non-interaction', () => {
       element.focus();
       expect(element).toHaveFocus();
     });`,
    // it.each blocks are scanned per-case like it().
    {
      code: `it.each([[1], [2]])('case %s', async (n) => {
         await user.click(button);
         expect(count).toBe(n);
       });`,
    },
    {
      code: `it('custom', () => {
         fireEvent.click(button);
         expect(ok).toBe(true);
       });`,
      options: [{ testFunctions: ['it', 'custom'] }],
    },
  ],
  invalid: [
    // Bare trailing interaction - the DashboardStats theater shape.
    {
      code: `it('shows error with retry', async () => {
         renderWithProviders(stats);
         expect(await screen.findByRole('alert')).toHaveTextContent('nope');
         fireEvent.click(screen.getByRole('button', { name: /retry/i }));
       });`,
      errors: [
        {
          messageId: 'unassertedAction',
          data: { method: 'click', name: 'shows error with retry' },
        },
      ],
    },
    // Assertion BEFORE the interaction does not count.
    {
      code: `it('asserts then clicks', () => {
         expect(initial).toBe(true);
         user.click(button);
       });`,
      errors: [{ messageId: 'unassertedAction' }],
    },
    // dispatchEvent on a DOM element.
    {
      code: `it('dispatches change', () => {
         el.dispatchEvent(new Event('change'));
       });`,
      errors: [
        {
          messageId: 'unassertedAction',
          data: { method: 'dispatchEvent', name: 'dispatches change' },
        },
      ],
    },
    // userEvent namespace member call.
    {
      code: `it('types', async () => {
         await userEvent.type(input, 'x');
       });`,
      errors: [{ messageId: 'unassertedAction' }],
    },
    // Two unasserted interactions report both.
    {
      code: `it('double click', () => {
         fireEvent.click(a);
         fireEvent.click(b);
       });`,
      errors: [
        { messageId: 'unassertedAction' },
        { messageId: 'unassertedAction' },
      ],
    },
    // fireEvent direct call form.
    {
      code: `it('direct fireEvent', () => {
         fireEvent(node, new Event('click'));
       });`,
      errors: [{ messageId: 'unassertedAction' }],
    },
    // expect() with no matcher chain still counts as an assertion
    // only when it follows the interaction - here it does not exist.
    {
      code: `it('no expects at all', () => {
         const user = userEvent.setup();
         user.keyboard('{Enter}');
       });`,
      errors: [{ messageId: 'unassertedAction' }],
    },
  ],
});

ruleTesterTs.run('no-unasserted-actions (ts)', rule, {
  valid: [
    {
      code: `it('async click', async () => {
         await user.click(button as HTMLElement);
         expect(done).toBe(true);
       });`,
    },
    {
      code: `it('satisfies wrapper', async () => {
         await (user.click(button) as Promise<void>);
         expect(done).toBe(true);
       });`,
    },
  ],
  invalid: [
    {
      code: `it('ts unasserted', async () => {
         await user.click(button!);
       });`,
      errors: [{ messageId: 'unassertedAction' }],
    },
  ],
});
