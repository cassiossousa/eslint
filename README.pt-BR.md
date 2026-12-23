---
title: '@cassioss/eslint-plugin'
repo: https://github.com/cassiossousa/eslint
featured: true
category: tooling
technologies:
  - ESLint
  - npm
  - TypeScript
  - Jest
summary:
  - Regras de ESLint opinativas para flat config, destiladas de gates usados para orientar codificação agêntica.
  - Entrega uma config recomendada autocontida cobrindo complexidade, dispatch, supressão, nomenclatura e higiene de variáveis de ambiente.
  - Cada regra é documentada com exemplos e coberta por specs Jest com RuleTester.
highlights:
  - Config flat recomendada pronta para uso no ESLint 9
  - 12 regras publicadas no npm para complexidade, nomenclatura, higiene de env vars e tamanho de literais de módulo
  - Specs RuleTester e documentação entregues por regra
---

[English](README.md) | [Português (pt-BR)](README.pt-BR.md)

# @cassioss/eslint-plugin

Regras de ESLint opinativas para flat config, baseadas em gates e proteções usados em outros repositórios para orientar codificação agêntica.

## Instalação

Requer ESLint `^9.0.0 || ^10.0.0` como peer dependency.

```bash
npm install -D @cassioss/eslint-plugin
```

## Uso

```js
// eslint.config.js
import cassiossPlugin from '@cassioss/eslint-plugin';

export default [...cassiossPlugin.configs.recommended];
```

`configs.recommended` é um array autocontido de objetos de flat config.
Ele registra o plugin dentro de blocos com escopo, então nenhuma entrada
global em `plugins` é necessária. Ele habilita:

- `@cassioss/max-leaf-conditions` - error
- `@cassioss/no-boolean-dispatch` - error
- `@cassioss/no-lint-suppressions` - error
- `@cassioss/no-large-module-literals` - error
- `@cassioss/no-number-suffix` - error
- `@cassioss/no-undeclared-env-var` - error
- `@cassioss/no-dynamic-env-var` - error
- `@cassioss/unicode-guard` - error
- `@cassioss/no-filename-number-suffix` - error em todo arquivo lintado
- `@cassioss/no-internal-module-mocks` - error em `**/*.spec.*` / `**/*.test.*`
- `@cassioss/no-direct-fetch-stub` - error em `**/*.spec.*` / `**/*.test.*`
- `@cassioss/no-unasserted-actions` - error em `**/*.spec.*` / `**/*.test.*`

Regras individuais também podem ser habilitadas nos seus próprios blocos
de config; veja [docs/rules](docs/rules).

## Regras

| Regra                                                                            | O que faz                                                                                                                                                                                                                                                                                                                                      |
| -------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| [`@cassioss/max-leaf-conditions`](docs/rules/max-leaf-conditions.md)             | Sinaliza cadeias lógicas maximais (`&&`, `\|\|`, `??`) com mais de `maxOperands` condições folha (padrão 4), ex.: `a && b && c && d && e`. Operandos de array com boolean-dispatch (`.some()`/`.every()`/`.includes(true\|false)` em literais) contam sua aridade.                                                                             |
| [`@cassioss/no-boolean-dispatch`](docs/rules/no-boolean-dispatch.md)             | Sinaliza condições avaliadas empacotadas em arrays e agregadas via `.some()`/`.every()`/`.includes()`/`.find()`/`.filter()`, `.includes(true\|false)` em qualquer receptor, e avaliação adiada estilo `.map().some(Boolean)` - as formas que agentes usam para esconder branches de gates de complexidade.                                     |
| [`@cassioss/no-lint-suppressions`](docs/rules/no-lint-suppressions.md)           | Proíbe comentários `eslint-disable`, `@ts-ignore`, `biome-ignore`, `prettier-ignore`, `oxlint-disable`, `@ts-expect-error`, `@ts-nocheck`, típicos de agentes tentando contornar regras do projeto                                                                                                                                             |
| [`@cassioss/no-large-module-literals`](docs/rules/no-large-module-literals.md)   | Sinaliza literais de array/objeto em nível de módulo acima de `maxElements` (padrão 15) - dados inline gigantes pertencem a um arquivo de dados ou fixture; porta o gate `check-data-literals` do dev-standards para feedback inline no editor                                                              |
| [`@cassioss/no-number-suffix`](docs/rules/no-number-suffix.md)                   | Sinaliza sufixos numéricos em nomes de identificadores (`foo1`, `PAGE_1`, `sha256`) - sufixos ordinais codificam posição, não significado                                                                                                                                                                                                      |
| [`@cassioss/no-undeclared-env-var`](docs/rules/no-undeclared-env-var.md)         | Exige que toda leitura de variável de ambiente (`process.env`, `import.meta.env`, `Bun.env`, `Deno.env.get()`) esteja declarada em `.env.example` - pega typos e requisitos não documentados                                                                                                                                                   |
| [`@cassioss/no-dynamic-env-var`](docs/rules/no-dynamic-env-var.md)               | Avisa sobre leituras de env via chaves computadas (`process.env[name]`), que nenhuma ferramenta consegue verificar contra `.env.example`                                                                                                                                                                                                       |
| [`@cassioss/no-filename-number-suffix`](docs/rules/no-filename-number-suffix.md) | Sinaliza sufixos numéricos em segmentos de caminho de arquivos/diretórios gerados por refactors descuidados (`jobsBatch1.ts`, `jobsBatch2.ts`, `jobsBatch3.ts`)                                                                                                                                                                                |
| [`@cassioss/unicode-guard`](docs/rules/unicode-guard.md)                         | Exige ASCII puro em identificadores e comentários (`const cássio`, `// → done` falham) enquanto todos os caracteres continuam livres em strings, templates, regexes e texto JSX - autofix via dobra de letras NFKD mais uma tabela segura de símbolos; cirílico/grego/CJK/emoji reportam sem correção                                          |
| [`@cassioss/no-internal-module-mocks`](docs/rules/no-internal-module-mocks.md)   | Proíbe `jest.mock`/`doMock`/`unstable_mockModule` em módulos internos (paths relativos, pacotes de workspace, aliases `@/`), limita mocks de módulo por arquivo de spec e sinaliza stubs `spyOn`/`.mock*` cujo alvo resolve para um import interno - mock em fronteiras reais (MSW, fetch, browser APIs) em vez de substituir o módulo testado |
| [`@cassioss/no-direct-fetch-stub`](docs/rules/no-direct-fetch-stub.md)           | Proíbe stub direto de fetch em specs (`global.fetch =`, `spyOn(globalThis, 'fetch')`, `stubGlobal('fetch')`) - use um helper de testkit que rejeita URLs não mapeadas e reseta por teste                                                                                                                                                       |
| [`@cassioss/no-unasserted-actions`](docs/rules/no-unasserted-actions.md)         | Exige que toda interação DOM/usuário (`fireEvent.*`, `user.click`, `dispatchEvent`, ...) dentro de um bloco `it()`/`test()` seja seguida por um `expect()` na ordem da fonte - um click final que não asserta nada é teatro de cobertura                                                                                                       |

## Desenvolvimento

```bash
npm install
npm run check   # lint + typecheck + test + build
```

- O código-fonte fica em `src/`; os testes são specs Jest + `RuleTester` (`*.spec.ts`).
- O build emite `dist/` via `tsup` (ESM + d.ts). `npm run build` também está
  ligado em `prepare`/`prepack` para que instalações via git-dependency e
  publicações entreguem o output compilado.
- Commits devem ser convencionais (`commitlint` roda no `commit-msg`).

## Licença

MIT - veja [LICENSE](LICENSE).
