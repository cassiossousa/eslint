// Reading an env var through a computed key (`process.env[name]`,
// `process.env[`PREF_${x}`]`) cannot be checked against `.env.example` by
// any tool - the name only exists at runtime. Fixed-name reads are the
// job of `no-undeclared-env-var`; this rule flags the dynamic shape so
// the escape hatch is explicit.
//
// Ported from eslint-plugin-env-example (`no-dynamic-env`), renamed and
// adapted to this plugin's flat-config shape.

import type { Rule } from 'eslint';
import { envReadVisitor } from '../env-access';

const rule: Rule.RuleModule = {
  meta: {
    type: 'suggestion',
    docs: {
      description:
        'Disallow reading environment variables through computed keys, which no tool can check.',
    },
    schema: [],
    messages: {
      dynamic:
        'This {{source}} read uses a key computed at runtime, so it cannot be checked against .env.example. Use a fixed name instead (e.g. process.env.API_URL), or disable this line with an eslint-disable comment if the dynamic lookup is intended.',
    },
  },
  create(context) {
    return envReadVisitor(({ name, source, node }) => {
      if (name === null) {
        context.report({ node, messageId: 'dynamic', data: { source } });
      }
    });
  },
};

export default rule;
