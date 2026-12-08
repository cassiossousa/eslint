import type { Rule, Scope } from 'eslint';
import {
  arrayElementStats,
  dispatchLeafCount,
  isBooleanIdentityCallback,
  isBooleanLiteral,
  isConditionSet,
  isConditionShaped,
  memberCallMethod,
  memberCallReceiver,
  resolveSingleDefInit,
  unwrapExpression,
} from './condition-dispatch';

// Direct unit specs for the shared dispatch-detection helpers. Rule specs
// exercise them end-to-end; these cover the branches RuleTester cases
// cannot reach cheaply (wrappers, scope-resolution edge paths).

function ast(node: unknown): Rule.Node {
  return node as Rule.Node;
}

function id(name: string): Rule.Node {
  return ast({ type: 'Identifier', name });
}

function lit(value: unknown): Rule.Node {
  return ast({ type: 'Literal', value });
}

function member(
  object: Rule.Node,
  property: Rule.Node,
  computed = false,
): Rule.Node {
  return ast({ type: 'MemberExpression', object, property, computed });
}

function call(callee: Rule.Node, args: Rule.Node[] = []): Rule.Node {
  return ast({ type: 'CallExpression', callee, arguments: args });
}

function arrow(param: string, body: Rule.Node): Rule.Node {
  return ast({
    type: 'ArrowFunctionExpression',
    params: [id(param)],
    body,
  });
}

describe('unwrapExpression', () => {
  it('returns null and undefined input as null', () => {
    expect(unwrapExpression(null)).toBeNull();
    expect(unwrapExpression(undefined)).toBeNull();
  });

  it('unwraps transparent wrappers', () => {
    const inner = lit(true);
    for (const type of [
      'ChainExpression',
      'TSAsExpression',
      'TSTypeAssertion',
      'TSNonNullExpression',
    ]) {
      expect(unwrapExpression(ast({ type, expression: inner }))).toBe(inner);
    }
  });

  it('leaves ordinary nodes untouched', () => {
    const node = lit(1);
    expect(unwrapExpression(node)).toBe(node);
  });
});

describe('isBooleanLiteral', () => {
  it('accepts true/false literals, including wrapped', () => {
    expect(isBooleanLiteral(lit(true))).toBe(true);
    expect(isBooleanLiteral(lit(false))).toBe(true);
    expect(
      isBooleanLiteral(ast({ type: 'TSAsExpression', expression: lit(true) })),
    ).toBe(true);
  });

  it('rejects non-boolean and non-literal nodes', () => {
    expect(isBooleanLiteral(lit(1))).toBe(false);
    expect(isBooleanLiteral(lit('true'))).toBe(false);
    expect(isBooleanLiteral(id('x'))).toBe(false);
    expect(isBooleanLiteral(null)).toBe(false);
  });
});

describe('memberCallMethod / memberCallReceiver', () => {
  it('reads dotted and string-literal method names', () => {
    const receiver = id('bag');
    expect(memberCallMethod(call(member(receiver, id('some'))))).toBe('some');
    expect(memberCallMethod(call(member(receiver, lit('every'), true)))).toBe(
      'every',
    );
    expect(memberCallReceiver(call(member(receiver, id('some'))))).toBe(
      receiver,
    );
  });

  it('returns null for non-member callees and dynamic properties', () => {
    expect(memberCallMethod(call(id('foo')))).toBeNull();
    expect(memberCallMethod(call(member(id('a'), id('key'), true)))).toBeNull();
    expect(memberCallReceiver(call(id('foo')))).toBeNull();
  });
});

describe('isConditionShaped', () => {
  it('accepts predicate-named calls and member predicates', () => {
    expect(isConditionShaped(call(id('isReady')))).toBe(true);
    expect(isConditionShaped(call(member(id('job'), id('isValid'))))).toBe(
      true,
    );
    expect(isConditionShaped(call(id('format')))).toBe(false);
    expect(isConditionShaped(call(member(id('job'), id('format'))))).toBe(
      false,
    );
  });

  it('accepts logical, conditional, comparison and unary operators', () => {
    const left = id('a');
    const right = id('b');
    for (const operator of ['&&', '||', '??']) {
      expect(
        isConditionShaped(
          ast({ type: 'LogicalExpression', operator, left, right }),
        ),
      ).toBe(true);
    }
    expect(
      isConditionShaped(
        ast({
          type: 'ConditionalExpression',
          test: id('c'),
          consequent: id('x'),
          alternate: id('y'),
        }),
      ),
    ).toBe(true);
    for (const operator of [
      '===',
      '!==',
      '==',
      '!=',
      '<',
      '<=',
      '>',
      '>=',
      'instanceof',
      'in',
    ]) {
      expect(
        isConditionShaped(
          ast({ type: 'BinaryExpression', operator, left, right }),
        ),
      ).toBe(true);
    }
    expect(
      isConditionShaped(
        ast({ type: 'BinaryExpression', operator: '+', left, right }),
      ),
    ).toBe(false);
    expect(
      isConditionShaped(
        ast({ type: 'UnaryExpression', operator: '!', argument: left }),
      ),
    ).toBe(true);
    expect(
      isConditionShaped(
        ast({ type: 'UnaryExpression', operator: '-', argument: left }),
      ),
    ).toBe(false);
  });

  it('unwraps await/yield around conditions', () => {
    const inner = ast({
      type: 'BinaryExpression',
      operator: '===',
      left: id('a'),
      right: lit(1),
    });
    expect(
      isConditionShaped(ast({ type: 'AwaitExpression', argument: inner })),
    ).toBe(true);
    expect(
      isConditionShaped(ast({ type: 'YieldExpression', argument: inner })),
    ).toBe(true);
    expect(
      isConditionShaped(ast({ type: 'AwaitExpression', argument: id('x') })),
    ).toBe(false);
  });

  it('rejects data nodes', () => {
    expect(isConditionShaped(id('level'))).toBe(false);
    expect(isConditionShaped(lit(1))).toBe(false);
    expect(isConditionShaped(null)).toBe(false);
  });
});

describe('isBooleanIdentityCallback', () => {
  it('accepts Boolean and identity callbacks', () => {
    expect(isBooleanIdentityCallback(id('Boolean'))).toBe(true);
    expect(isBooleanIdentityCallback(arrow('x', id('x')))).toBe(true);
    expect(
      isBooleanIdentityCallback(
        arrow(
          'x',
          ast({
            type: 'UnaryExpression',
            operator: '!',
            argument: ast({
              type: 'UnaryExpression',
              operator: '!',
              argument: id('x'),
            }),
          }),
        ),
      ),
    ).toBe(true);
    expect(
      isBooleanIdentityCallback(arrow('x', call(id('Boolean'), [id('x')]))),
    ).toBe(true);
    expect(
      isBooleanIdentityCallback(
        arrow(
          'x',
          ast({
            type: 'BinaryExpression',
            operator: '===',
            left: id('x'),
            right: lit(true),
          }),
        ),
      ),
    ).toBe(true);
    expect(
      isBooleanIdentityCallback(
        ast({
          type: 'FunctionExpression',
          params: [id('x')],
          body: ast({
            type: 'BlockStatement',
            body: [ast({ type: 'ReturnStatement', argument: id('x') })],
          }),
        }),
      ),
    ).toBe(true);
  });

  it('rejects real predicates, wrong arity and non-functions', () => {
    expect(
      isBooleanIdentityCallback(arrow('x', call(id('isOk'), [id('x')]))),
    ).toBe(false);
    expect(
      isBooleanIdentityCallback(
        ast({
          type: 'ArrowFunctionExpression',
          params: [id('x'), id('y')],
          body: id('x'),
        }),
      ),
    ).toBe(false);
    expect(
      isBooleanIdentityCallback(
        ast({
          type: 'ArrowFunctionExpression',
          params: [ast({ type: 'ObjectPattern', properties: [] })],
          body: id('x'),
        }),
      ),
    ).toBe(false);
    // `x === false` inverts - a real predicate, not identity.
    expect(
      isBooleanIdentityCallback(
        arrow(
          'x',
          ast({
            type: 'BinaryExpression',
            operator: '===',
            left: id('x'),
            right: lit(false),
          }),
        ),
      ),
    ).toBe(false);
    // Function body that is not a single return.
    expect(
      isBooleanIdentityCallback(
        ast({
          type: 'FunctionExpression',
          params: [id('x')],
          body: ast({ type: 'BlockStatement', body: [] }),
        }),
      ),
    ).toBe(false);
    expect(isBooleanIdentityCallback(lit(1))).toBe(false);
    expect(isBooleanIdentityCallback(null)).toBe(false);
  });
});

describe('arrayElementStats / isConditionSet', () => {
  it('counts elements, skips holes, and tallies condition-shaped ones', () => {
    const stats = arrayElementStats(
      ast({
        type: 'ArrayExpression',
        elements: [
          call(id('isReady')),
          ast({
            type: 'LogicalExpression',
            operator: '&&',
            left: id('a'),
            right: id('b'),
          }),
          null, // sparse hole
          ast({ type: 'SpreadElement', argument: id('rest') }),
          id('data'),
        ],
      }),
    );
    expect(stats).toEqual({ total: 4, conditions: 2 });
  });

  it('returns stats for non-arrays as null and counts empty arrays', () => {
    expect(arrayElementStats(id('x'))).toBeNull();
    expect(
      arrayElementStats(ast({ type: 'ArrayExpression', elements: [] })),
    ).toEqual({ total: 0, conditions: 0 });
  });

  it('isConditionSet requires a majority of conditions over the minimum', () => {
    const cond = call(id('isReady'));
    const bag = ast({
      type: 'ArrayExpression',
      elements: [cond, cond, cond],
    });
    expect(isConditionSet(bag, 3)).toBe(true);
    expect(isConditionSet(bag, 4)).toBe(false);
    // Half the elements being conditions still counts (>=, not strict >).
    const half = ast({
      type: 'ArrayExpression',
      elements: [cond, cond, id('a'), id('b')],
    });
    expect(isConditionSet(half, 2)).toBe(true);
    const minority = ast({
      type: 'ArrayExpression',
      elements: [cond, cond, id('a'), id('b'), id('c')],
    });
    expect(isConditionSet(minority, 2)).toBe(false); // 2/5 is not a majority
    expect(isConditionSet(id('x'), 1)).toBe(false);
  });
});

interface FakeVariable {
  defs: { type: string; node: Rule.Node }[];
  references: { isWrite(): boolean; init?: boolean }[];
}

function scopeWith(
  identifier: Rule.Node,
  resolved: FakeVariable | null,
): Scope.Scope {
  return {
    references: [{ identifier, resolved }],
    upper: null,
  } as unknown as Scope.Scope;
}

function variableDef(init: Rule.Node | null): FakeVariable {
  return {
    defs: [
      {
        type: 'Variable',
        node: ast({ type: 'VariableDeclarator', init }),
      },
    ],
    references: [],
  };
}

describe('resolveSingleDefInit', () => {
  it('returns the initializer of a single, never-reassigned def', () => {
    const target = id('bag');
    const init = ast({ type: 'ArrayExpression', elements: [] });
    expect(
      resolveSingleDefInit(target, scopeWith(target, variableDef(init))),
    ).toBe(init);
  });

  it('walks upper scopes when the reference is not local', () => {
    const target = id('bag');
    const init = lit(1);
    const inner = {
      references: [],
      upper: null,
    } as unknown as Scope.Scope;
    inner.upper = scopeWith(target, variableDef(init));
    expect(resolveSingleDefInit(target, inner)).toBe(init);
  });

  it('returns null when no scope resolves the identifier', () => {
    expect(
      resolveSingleDefInit(id('x'), {
        references: [],
        upper: null,
      } as unknown as Scope.Scope),
    ).toBeNull();
  });

  it('rejects ambiguous, unresolved, and non-variable defs', () => {
    const target = id('x');
    expect(
      resolveSingleDefInit(
        target,
        scopeWith(target, {
          defs: [
            { type: 'Variable', node: ast({}) },
            { type: 'Variable', node: ast({}) },
          ],
          references: [],
        }),
      ),
    ).toBeNull();
    expect(resolveSingleDefInit(target, scopeWith(target, null))).toBeNull();
    expect(
      resolveSingleDefInit(
        target,
        scopeWith(target, {
          defs: [{ type: 'ImportBinding', node: ast({}) }],
          references: [],
        }),
      ),
    ).toBeNull();
    expect(
      resolveSingleDefInit(target, scopeWith(target, variableDef(null))),
    ).toBeNull();
  });

  it('rejects reassigned bindings but allows init-time writes', () => {
    const target = id('x');
    const init = lit(1);
    const reassigned = variableDef(init);
    reassigned.references = [{ isWrite: () => true }];
    expect(
      resolveSingleDefInit(target, scopeWith(target, reassigned)),
    ).toBeNull();
    const initOnly = variableDef(init);
    initOnly.references = [{ isWrite: () => true, init: true }];
    expect(resolveSingleDefInit(target, scopeWith(target, initOnly))).toBe(
      init,
    );
  });
});

describe('dispatchLeafCount', () => {
  it('counts array-literal arity for some/every', () => {
    const node = call(
      member(
        ast({ type: 'ArrayExpression', elements: [id('a'), id('b'), id('c')] }),
        id('some'),
      ),
      [id('f')],
    );
    expect(dispatchLeafCount(node)).toBe(3);
  });

  it('counts boolean includes over a literal bag', () => {
    const inc = call(
      member(
        ast({ type: 'ArrayExpression', elements: [lit(true), lit(false)] }),
        id('includes'),
      ),
      [lit(true)],
    );
    expect(dispatchLeafCount(inc)).toBe(2);
    // Non-boolean argument stays one leaf.
    const incData = call(
      member(
        ast({ type: 'ArrayExpression', elements: [lit(true), lit(false)] }),
        id('includes'),
      ),
      [id('needle')],
    );
    expect(dispatchLeafCount(incData)).toBeNull();
  });

  it('returns null for non-dispatch shapes', () => {
    // Receiver is not an array literal.
    expect(
      dispatchLeafCount(
        call(member(member(id('x'), id('y')), id('some')), [id('f')]),
      ),
    ).toBeNull();
    // Non-dispatch method.
    expect(
      dispatchLeafCount(call(member(id('a'), id('map')), [id('f')])),
    ).toBeNull();
    // Non-call and empty-arg shapes.
    expect(dispatchLeafCount(id('x'))).toBeNull();
    expect(dispatchLeafCount(ast(null))).toBeNull();
    expect(
      dispatchLeafCount(
        call(
          member(ast({ type: 'ArrayExpression', elements: [] }), id('some')),
        ),
      ),
    ).toBe(0);
  });
});
