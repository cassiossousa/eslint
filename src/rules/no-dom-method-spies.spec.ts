import { RuleTester } from 'eslint';
import tseslint from 'typescript-eslint';
import rule from './no-dom-method-spies';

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

ruleTester.run('no-dom-method-spies', rule, {
  valid: [
    // Global receivers are the sanctioned boundary.
    `jest.spyOn(window, 'fetch');`,
    `jest.spyOn(document, 'querySelector');`,
    `jest.spyOn(globalThis, 'fetch');`,
    `jest.spyOn(self, 'requestAnimationFrame');`,
    `jest.spyOn(global, 'fetch');`,
    // Non-DOM methods on elements are object spies, not plumbing.
    `jest.spyOn(field.element, 'value', 'set');`,
    `jest.spyOn(apiClient, 'getJson');`,
    // spyOn on a DOM method of a global is still a boundary spy.
    `jest.spyOn(window, 'addEventListener');`,
    // Non-spyOn member calls pass.
    `el.dispatchEvent(new Event('change'));`,
    `mock.dispatchEvent = jest.fn();`,
    // spyOn with a non-listed method.
    `jest.spyOn(field.element, 'focus');`,
    `jest.spyOn(container, 'remove');`,
    // Computed or non-literal method keys cannot be resolved.
    `jest.spyOn(el, methodName);`,
    // vi namespace is not checked unless configured.
    `vi.spyOn(el, 'dispatchEvent');`,
    // replaceProperty is a different primitive - not this rule.
    `jest.replaceProperty(el, 'value', 'x');`,
    {
      code: `jest.spyOn(el, 'dispatchEvent');`,
      options: [{ methods: ['addEventListener'] }],
    },
    {
      code: `jest.spyOn(customGlobal, 'dispatchEvent');`,
      options: [{ allowGlobals: ['customGlobal'] }],
    },
  ],
  invalid: [
    // The career-hub case: stubbing the write-notification path.
    {
      code: `jest.spyOn(field.element, 'dispatchEvent').mockImplementation(() => { throw new Error('x'); });`,
      errors: [
        {
          messageId: 'domMethodSpy',
          data: { method: 'dispatchEvent' },
        },
      ],
    },
    // Event listener plumbing.
    {
      code: `jest.spyOn(el, 'addEventListener');`,
      errors: [{ messageId: 'domMethodSpy' }],
    },
    {
      code: `jest.spyOn(el, 'removeEventListener');`,
      errors: [{ messageId: 'domMethodSpy' }],
    },
    // Query plumbing.
    {
      code: `jest.spyOn(container, 'querySelector');`,
      errors: [{ messageId: 'domMethodSpy' }],
    },
    {
      code: `jest.spyOn(container, 'querySelectorAll');`,
      errors: [{ messageId: 'domMethodSpy' }],
    },
    // Prototype targets are not exempt - same bypass one level up.
    {
      code: `jest.spyOn(Element.prototype, 'dispatchEvent');`,
      errors: [{ messageId: 'domMethodSpy' }],
    },
    // vi namespace when configured.
    {
      code: `vi.spyOn(el, 'dispatchEvent');`,
      options: [{ mockNamespaces: ['jest', 'vi'] }],
      errors: [{ messageId: 'domMethodSpy' }],
    },
    // Template-literal method names resolve too.
    {
      code: 'jest.spyOn(el, `dispatchEvent`);',
      errors: [{ messageId: 'domMethodSpy' }],
    },
  ],
});

ruleTesterTs.run('no-dom-method-spies (ts)', rule, {
  valid: [
    {
      code: `jest.spyOn(window, 'fetch');`,
    },
  ],
  invalid: [
    {
      code: `jest.spyOn(field!.element, 'dispatchEvent');`,
      errors: [{ messageId: 'domMethodSpy' }],
    },
    {
      code: `jest.spyOn(el as HTMLElement, 'addEventListener');`,
      errors: [{ messageId: 'domMethodSpy' }],
    },
  ],
});
