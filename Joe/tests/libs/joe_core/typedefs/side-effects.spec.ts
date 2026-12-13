import { expect, test } from '@playwright/test';
import { readFileSync, readdirSync, statSync } from 'node:fs';
import { join } from 'node:path';

const typedefs = join(
  import.meta.dirname,
  '..',
  '..',
  '..',
  '..',
  'libs',
  'joe',
  'core',
  'src',
  'lib',
  'typedefs',
);

function sourceFiles(dir: string): string[] {
  return readdirSync(dir).flatMap((name) => {
    const path = join(dir, name);
    return statSync(path).isDirectory() ? sourceFiles(path) : [path];
  });
}

test.describe('typedefs have no import side effect (plan-004 principle 5)', () => {
  for (const file of sourceFiles(typedefs)) {
    test(`${file.substring(typedefs.length + 1)} registers nothing at module level`, () => {
      const code = readFileSync(file, 'utf-8');
      expect(code).not.toMatch(
        /^\s*(registerErrorText|registerElementInfoFactory|configureReactivity)\(/m,
      );
      expect(code).not.toMatch(/InitializeConstructor/);
    });
  }

  test('the typedefs depend on common only', () => {
    const offenders = sourceFiles(typedefs).filter((file) =>
      [...readFileSync(file, 'utf-8').matchAll(/from\s+'([^']+)'/g)].some(
        ([, spec]) => !spec?.startsWith('.') || spec.includes('/views/'),
      ),
    );
    expect(offenders).toEqual([]);
  });
});
