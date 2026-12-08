import { type ESLint, Linter, RuleTester } from 'eslint';
import rule from './no-boolean-dispatch';

const ruleTester = new RuleTester({
  languageOptions: { ecmaVersion: 'latest', sourceType: 'module' },
});

ruleTester.run('no-boolean-dispatch', rule, {
  valid: [
    'const x = a && b;',
    // Truthiness bags over data values are not condition sets: identifiers
    // and member expressions are not condition-shaped.
    'const hasFilters = [level, location, area, preset, search].some(Boolean);',
    'const hasFilters = [level, location, maxAgeDays !== undefined].some(Boolean);',
    // Predicate-named calls are absent, so the array holds data, not
    // pre-evaluated conditions.
    'const any = [getA(), getB(), getC()].some(isValid);',
    // A real predicate callback over mapped data is legitimate nesting.
    'const any = items.map(getName).some(isValidName);',
    'const has = items.map(getId).includes(targetId);',
    // Aliased .map() results are data - naming the intermediate is the
    // accepted refactor, and the init is not an ArrayExpression anyway.
    'const results = runs.map(run => runWorkspace(run)); const ok = results.every(Boolean);',
    // Non-boolean membership checks are data lookups.
    'const has = arr.includes(id);',
    "const has = ['a', 'b', 'c'].includes(kind);",
    // Below the default minOperands threshold.
    'const any = [isA(), isB()].some(Boolean);',
    // Aliased array of plain values stays legal.
    'const bag = [a, b, c]; const any = bag.some(Boolean);',
    // Non-array initializers cannot be inspected - treated as opaque.
    'const bag = getConditions(); const any = bag.some(Boolean);',
    // Reassigned bindings are not resolved.
    'let bag = [isA(), isB(), isC()]; bag = other; const any = bag.some(Boolean);',
    // The blessed predicate-table idiom: array of functions, real callback.
    'const RULES = [(c) => isA(c), (c) => isB(c), (c) => isC(c)]; const hit = RULES.some((rule) => rule(x));',
    // Aggregation methods outside the flagged set are untouched.
    'const xs = [isA(), isB(), isC()].map((x) => !x);',
    'const xs = [isA(), isB(), isC()].flat();',
    'const s = new Set([isA(), isB(), isC()]); const has = s.has(x);',
    {
      code: 'const any = [isA(), isB(), isC(), isD(), isE()].some(Boolean);',
      options: [{ minOperands: 6 }],
    },
    // Majority rule: 3 conditions of 7 elements is not a condition set.
    'const any = [isA(), isB(), isC(), data1, data2, data3, data4].some(Boolean);',
  ],
  invalid: [
    {
      code: 'const any = [isA(), isB(), isC()].some(Boolean);',
      errors: [
        {
          messageId: 'conditionSetDispatch',
          data: { method: 'some' },
        },
      ],
    },
    {
      code: 'const all = [isA(), isB(), isC()].every(Boolean);',
      errors: [
        { messageId: 'conditionSetDispatch', data: { method: 'every' } },
      ],
    },
    {
      // .includes(true) reports the boolean-literal signature once, not
      // both messages.
      code: 'const any = [isA(), isB(), isC()].includes(true);',
      errors: [{ messageId: 'booleanLiteralIncludes' }],
    },
    {
      code: 'const any = [isA(), isB(), isC()].includes(flag);',
      errors: [
        { messageId: 'conditionSetDispatch', data: { method: 'includes' } },
      ],
    },
    {
      code: 'const any = flags.includes(false);',
      errors: [{ messageId: 'booleanLiteralIncludes' }],
    },
    {
      code: 'const any = bag.includes(true);',
      errors: [{ messageId: 'booleanLiteralIncludes' }],
    },
    {
      code: 'const bag = [isA(), isB(), isC()]; const any = bag.some(Boolean);',
      errors: [{ messageId: 'conditionSetDispatch', data: { method: 'some' } }],
    },
    {
      code: 'const bag = [isA(), isB(), isC()]; const any = bag.every((x) => x);',
      errors: [
        { messageId: 'conditionSetDispatch', data: { method: 'every' } },
      ],
    },
    {
      code: 'const any = runs.map((run) => runWorkspace(run)).some(Boolean);',
      errors: [{ messageId: 'mapChainDispatch', data: { method: 'some' } }],
    },
    {
      code: 'const all = runs.map((run) => runWorkspace(run)).every((x) => !!x);',
      errors: [{ messageId: 'mapChainDispatch', data: { method: 'every' } }],
    },
    {
      code: 'const all = runs.flatMap((run) => runWorkspace(run)).every(Boolean);',
      errors: [{ messageId: 'mapChainDispatch', data: { method: 'every' } }],
    },
    {
      // Majority rule: 3 conditions of 4 elements still flags.
      code: 'const any = [isA(), isB(), isC(), data].some(Boolean);',
      errors: [{ messageId: 'conditionSetDispatch', data: { method: 'some' } }],
    },
    {
      code: 'const any = [a && b, c || d, e ?? f].some(Boolean);',
      errors: [{ messageId: 'conditionSetDispatch', data: { method: 'some' } }],
    },
    {
      code: 'const any = [!a, !b, !c].some(Boolean);',
      errors: [{ messageId: 'conditionSetDispatch', data: { method: 'some' } }],
    },
    {
      code: 'const any = [a === b, c !== d, e < f].some(Boolean);',
      errors: [{ messageId: 'conditionSetDispatch', data: { method: 'some' } }],
    },
    {
      code: 'const first = [isA(), isB(), isC()].find(Boolean);',
      errors: [{ messageId: 'conditionSetDispatch', data: { method: 'find' } }],
    },
    {
      code: 'const truthy = [isA(), isB(), isC()].filter(Boolean);',
      errors: [
        { messageId: 'conditionSetDispatch', data: { method: 'filter' } },
      ],
    },
    {
      code: 'const any = [isA(), isB(), isC()].some((x) => x === true);',
      errors: [{ messageId: 'conditionSetDispatch', data: { method: 'some' } }],
    },
    {
      code: 'const any = [isA(), isB()].some(Boolean);',
      options: [{ minOperands: 2 }],
      errors: [{ messageId: 'conditionSetDispatch', data: { method: 'some' } }],
    },
    {
      // Sparse arrays: holes are not elements; 3 conditions of 3 count.
      code: 'const any = [isA(), , isB(), isC()].some(Boolean);',
      errors: [{ messageId: 'conditionSetDispatch', data: { method: 'some' } }],
    },
    {
      // Spread elements count as opaque non-condition elements.
      code: 'const any = [...conds, isA(), isB(), isC()].some(Boolean);',
      errors: [{ messageId: 'conditionSetDispatch', data: { method: 'some' } }],
    },
  ],
});

function lintWithOptions(options: unknown) {
  const linter = new Linter();
  return linter.verify('const x = [isA(), isB(), isC()].some(Boolean);', [
    {
      files: ['**'],
      plugins: {
        '@cassioss': {
          rules: { 'no-boolean-dispatch': rule },
        } as ESLint.Plugin,
      },
      rules: {
        '@cassioss/no-boolean-dispatch': ['error', options],
      },
    },
  ]);
}

describe('no-boolean-dispatch schema validation', () => {
  it.each([0, -1, 1.5, 'three'])(
    'rejects invalid minOperands %p at config validation',
    (minOperands) => {
      expect(() => lintWithOptions({ minOperands })).toThrow();
    },
  );
});
