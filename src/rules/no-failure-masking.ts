// Bans "failed-but-marked-successful" patterns: code paths where a failure
// is silently converted into success. Stricter than ESLint's `no-empty`,
// which accepts comment-only catch blocks as documented intent - this rule
// treats every silent catch/handler as a defect because the failure leaves
// no observable trace.
//
// Two surfaces:
//  - JS/TS AST: empty `catch` clauses (comments do not exempt them),
//    catch clauses whose body only returns constants, and promise
//    rejection handlers (`.catch(fn)`, `.then(ok, fn)`) whose body is
//    empty or produces only a constant value with no observable effect.
//  - Text scan for files ESLint can only stub-parse (workflows, shell,
//    hooks, package.json, inline HTML): `|| true` / `|| :` / `|| exit 0` /
//    `|| return 0`, `set +e` (shell files and workflow `run:` blocks),
//    `continue-on-error: true`, `if-no-files-found: warn|ignore`, and
//    empty inline `catch (e) {}` in HTML.
//
// A handler counts as handled when it can have an observable effect: any
// Call/New/Await/Yield/assignment/update/tagged-template node, a throw,
// or a non-return statement. Returning a computed fallback still counts -
// value-returning catches are a review concern, not a lint one.

import path from 'node:path';
import type { Rule } from 'eslint';

const JS_EXTENSIONS = /\.(?:cjs|js|jsx|mjs|cts|mts|ts|tsx)$/i;

// Node types whose presence means the handler can do observable work.
const EFFECT_TYPES = new Set([
  'CallExpression',
  'NewExpression',
  'AwaitExpression',
  'YieldExpression',
  'AssignmentExpression',
  'UpdateExpression',
  'ImportExpression',
  'TaggedTemplateExpression',
]);

interface TextRule {
  messageId: string;
  pattern: RegExp;
  appliesTo: (filename: string) => boolean;
}

function isWorkflowFile(filename: string): boolean {
  return /(?:^|[/\\])\.github[/\\]workflows[/\\][^/\\]+\.ya?ml$/i.test(
    filename,
  );
}

function isShellFile(filename: string): boolean {
  const base = path.basename(filename);
  return (
    /\.(?:sh|bash|zsh)$/i.test(base) ||
    base === 'Makefile' ||
    base.endsWith('.mk') ||
    /(?:^|[/\\])\.husky[/\\](?!_)/.test(filename)
  );
}

function isPackageJson(filename: string): boolean {
  return path.basename(filename) === 'package.json';
}

function isHtmlFile(filename: string): boolean {
  return /\.html?$/i.test(filename);
}

// GitHub expression spans (`${{ ... }}`) are boolean logic, not shell -
// blank them out (length-preserving) before scanning so `||` inside
// expressions cannot false-positive and reported offsets stay aligned.
// indexOf-based: a lazy-regex version backtracks polynomially on inputs
// dense with `${{` (CodeQL js/polynomial-redos).
function maskGithubExpressions(text: string): string {
  let result = '';
  let cursor = 0;
  for (;;) {
    const start = text.indexOf('${{', cursor);
    if (start === -1) return result + text.slice(cursor);
    const end = text.indexOf('}}', start + 3);
    if (end === -1) return result + text.slice(cursor);
    result += text.slice(cursor, start) + ' '.repeat(end + 2 - start);
    cursor = end + 2;
  }
}

const TEXT_RULES: TextRule[] = [
  {
    messageId: 'continueOnError',
    pattern: /continue-on-error\s*:\s*['"]?true\b/g,
    appliesTo: isWorkflowFile,
  },
  {
    messageId: 'shellMask',
    pattern: /\|\|\s*(?:true|:|exit\s+0|return\s+0)(?![\w])/g,
    appliesTo: (filename) =>
      isWorkflowFile(filename) ||
      isShellFile(filename) ||
      isPackageJson(filename),
  },
  {
    messageId: 'ifNoFilesWarn',
    pattern: /if-no-files-found\s*:\s*warn\b/g,
    appliesTo: isWorkflowFile,
  },
  {
    messageId: 'ifNoFilesIgnore',
    pattern: /if-no-files-found\s*:\s*ignore\b/g,
    appliesTo: isWorkflowFile,
  },
  {
    messageId: 'setPlusE',
    pattern: /\bset\s+\+e\b/g,
    appliesTo: (filename) => isShellFile(filename) || isWorkflowFile(filename),
  },
];

// Inline <script> catch with an empty (or comment-only) body. Matching
// "catch (params) { <only trivia> }" with one regex needs adjacent `\s*`
// slots that backtrack polynomially on space runs (CodeQL
// js/polynomial-redos), so the scan is manual and linear: find each
// `catch` keyword, skip trivia, take an optional parenthesized param
// list, require `{`, then require `}` after trivia only.
function skipTrivia(text: string, i: number): number {
  for (;;) {
    while (i < text.length && /\s/.test(text[i] ?? '')) i += 1;
    if (text.startsWith('//', i)) {
      const newline = text.indexOf('\n', i + 2);
      i = newline === -1 ? text.length : newline;
      continue;
    }
    if (text.startsWith('/*', i)) {
      const close = text.indexOf('*/', i + 2);
      i = close === -1 ? text.length : close + 2;
      continue;
    }
    return i;
  }
}

function scanEmptyInlineCatch(
  text: string,
): Array<{ start: number; end: number }> {
  const matches: Array<{ start: number; end: number }> = [];
  for (const match of text.matchAll(/\bcatch\b/g)) {
    let i = skipTrivia(text, match.index + match[0].length);
    if (text[i] === '(') {
      const close = text.indexOf(')', i + 1);
      if (close === -1) continue;
      i = skipTrivia(text, close + 1);
    }
    if (text[i] !== '{') continue;
    i = skipTrivia(text, i + 1);
    if (text[i] === '}') {
      matches.push({ start: match.index, end: i + 1 });
    }
  }
  return matches;
}

function offsetToLoc(text: string, offset: number) {
  const before = text.slice(0, offset);
  const line = before.split('\n').length;
  const lineStart = before.lastIndexOf('\n') + 1;
  return { line, column: offset - lineStart };
}

function locForMatch(text: string, start: number, end: number) {
  return { start: offsetToLoc(text, start), end: offsetToLoc(text, end) };
}

function childNodes(
  node: Rule.Node,
  visitorKeys: Record<string, string[]>,
): Rule.Node[] {
  const keys = visitorKeys[node.type] ?? [];
  const children: Rule.Node[] = [];
  for (const key of keys) {
    const value = (node as unknown as Record<string, unknown>)[key];
    if (Array.isArray(value)) {
      for (const item of value) {
        if (item !== null && typeof item === 'object' && 'type' in item) {
          children.push(item as Rule.Node);
        }
      }
    } else if (value !== null && typeof value === 'object' && 'type' in value) {
      children.push(value as Rule.Node);
    }
  }
  return children;
}

function containsEffect(
  node: Rule.Node,
  visitorKeys: Record<string, string[]>,
): boolean {
  if (EFFECT_TYPES.has(node.type)) return true;
  if (
    node.type === 'UnaryExpression' &&
    (node as unknown as { operator: string }).operator === 'delete'
  ) {
    return true;
  }
  return childNodes(node, visitorKeys).some((child) =>
    containsEffect(child, visitorKeys),
  );
}

// A block counts as silent when every statement is a `return` of a
// constant or effect-free expression - the failure is converted into a
// value with no observable trace.
function isSilentStatementList(
  statements: Rule.Node[],
  visitorKeys: Record<string, string[]>,
): boolean {
  const effective = statements.filter(
    (statement) => statement.type !== 'EmptyStatement',
  );
  return effective.every(
    (statement) =>
      statement.type === 'ReturnStatement' &&
      ((statement as unknown as { argument?: Rule.Node | null }).argument ==
        null ||
        !containsEffect(
          (statement as unknown as { argument: Rule.Node }).argument,
          visitorKeys,
        )),
  );
}

function isSilentFunction(
  node: Rule.Node,
  visitorKeys: Record<string, string[]>,
): boolean {
  const fn = node as unknown as {
    type: string;
    body?: Rule.Node;
  };
  if (
    fn.type !== 'ArrowFunctionExpression' &&
    fn.type !== 'FunctionExpression'
  ) {
    return false;
  }
  const body = fn.body;
  if (body === undefined) return false;
  if (body.type !== 'BlockStatement') {
    return !containsEffect(body, visitorKeys);
  }
  return isSilentStatementList(
    (body as unknown as { body: Rule.Node[] }).body,
    visitorKeys,
  );
}

function memberPropertyName(node: Rule.Node): string | null {
  const member = node as unknown as {
    type: string;
    computed?: boolean;
    property?: Rule.Node;
  };
  if (member.type !== 'MemberExpression' || member.computed === true) {
    return null;
  }
  const property = member.property;
  if (property === undefined || property.type !== 'Identifier') return null;
  return (property as unknown as { name: string }).name;
}

function callArguments(node: Rule.Node): Rule.Node[] {
  const args = (node as unknown as { arguments?: unknown }).arguments;
  return Array.isArray(args) ? (args as Rule.Node[]) : [];
}

const rule: Rule.RuleModule = {
  meta: {
    type: 'problem',
    docs: {
      description:
        'Forbid failure-masking patterns: empty/silent catch handlers, no-op promise rejection handlers, `|| true`/`|| :`/`|| exit 0`/`|| return 0`, `set +e`, `continue-on-error`, and `if-no-files-found: warn|ignore`.',
    },
    schema: [],
    messages: {
      emptyCatch:
        'Empty catch block swallows the failure silently - handle it (log, rethrow, or return an explicit result) or remove the try.',
      silentCatch:
        'Catch block only returns a constant - the failure leaves no observable trace. Log it, rethrow, or call a handler.',
      silentHandler:
        'Promise rejection handler produces no observable effect - log, rethrow, or call a handler instead of returning a constant.',
      shellMask:
        '"{{match}}" masks the command exit status - handle the failure explicitly (e.g. `if ! cmd; then ...; fi`) instead of discarding it.',
      continueOnError:
        '"continue-on-error: true" reports a failed step/job as successful - remove it or scope the check to a step that consumes `outcome`.',
      ifNoFilesWarn:
        '"if-no-files-found: warn" lets a missing required artifact pass silently - use "error" so absence fails loudly.',
      ifNoFilesIgnore:
        '"if-no-files-found: ignore" discards a missing required artifact entirely - use "error" so absence fails loudly.',
      setPlusE:
        '"set +e" disables errexit for everything that follows - scope it or handle each command explicitly.',
      emptyInlineCatch:
        'Empty inline catch block swallows the failure silently - handle it or remove the try.',
    },
  },
  create(context) {
    const filename = context.physicalFilename || context.filename;
    const normalized = filename.replaceAll('\\', '/');
    const visitorKeys = context.sourceCode.visitorKeys;

    function reportText() {
      if (JS_EXTENSIONS.test(normalized)) return;
      const text = context.sourceCode.text;
      if (text === '') return;
      const haystack = isWorkflowFile(normalized)
        ? maskGithubExpressions(text)
        : text;
      for (const line of TEXT_RULES) {
        if (!line.appliesTo(normalized)) continue;
        for (const match of haystack.matchAll(line.pattern)) {
          context.report({
            loc: locForMatch(text, match.index, match.index + match[0].length),
            messageId: line.messageId,
            data: { match: match[0].trim() },
          });
        }
      }
      if (isHtmlFile(normalized)) {
        for (const span of scanEmptyInlineCatch(text)) {
          context.report({
            loc: locForMatch(text, span.start, span.end),
            messageId: 'emptyInlineCatch',
          });
        }
      }
    }

    function checkSilentHandler(handler: Rule.Node | undefined) {
      if (handler === undefined || !isSilentFunction(handler, visitorKeys)) {
        return;
      }
      context.report({ node: handler, messageId: 'silentHandler' });
    }

    return {
      Program() {
        reportText();
      },
      CatchClause(node) {
        const body = (node as unknown as { body: { body: Rule.Node[] } }).body;
        if (body.body.length === 0) {
          context.report({ node, messageId: 'emptyCatch' });
        } else if (isSilentStatementList(body.body, visitorKeys)) {
          context.report({ node, messageId: 'silentCatch' });
        }
      },
      CallExpression(node) {
        const callee = (node as unknown as { callee?: Rule.Node }).callee;
        if (callee === undefined) return;
        const name = memberPropertyName(callee);
        const args = callArguments(node);
        if (name === 'catch' && args.length > 0) {
          checkSilentHandler(args[0]);
        } else if (name === 'then' && args.length >= 2) {
          checkSilentHandler(args[1]);
        }
      },
    };
  },
};

export default rule;
