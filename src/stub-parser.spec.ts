import { stubParser } from './stub-parser';

describe('stubParser', () => {
  it('returns an empty Program for any input', () => {
    if (!('parseForESLint' in stubParser)) {
      throw new Error('stubParser must expose parseForESLint');
    }
    const result = stubParser.parseForESLint('# markdown\nnot js', {
      filePath: 'README.md',
    });
    expect(result.ast).toMatchObject({
      type: 'Program',
      body: [],
      comments: [],
      tokens: [],
      sourceType: 'module',
    });
  });
});
