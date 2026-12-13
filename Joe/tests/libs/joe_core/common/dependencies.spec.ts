import { expect, test } from '@playwright/test';
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';

const root = join(
  import.meta.dirname,
  '..',
  '..',
  '..',
  '..',
  'libs',
  'joe',
  'core',
);
const tests = join(import.meta.dirname, '..');

function sourceFiles(dir: string): string[] {
  return readdirSync(dir).flatMap((name) => {
    const path = join(dir, name);
    return statSync(path).isDirectory()
      ? sourceFiles(path)
      : path.endsWith('.ts')
        ? [path]
        : [];
  });
}

/** Import specifiers of a file (comments are ignored: they may show usage examples). */
function imports(file: string): string[] {
  const code = readFileSync(file, 'utf-8').replace(
    /\/\*[\s\S]*?\*\/|\/\/.*$/gm,
    '',
  );
  return [...code.matchAll(/(?:from|import)\s*\(?\s*['"]([^'"]+)['"]/g)].map(
    (m) => m[1] ?? '',
  );
}

test.describe('@joe/core dependencies (plan-003 principles 2-3)', () => {
  const files = [...sourceFiles(join(root, 'src')), ...sourceFiles(tests)];

  for (const forbidden of ['@angular/', 'rxjs']) {
    test(`no source or test imports ${forbidden}`, () => {
      const offenders = files.filter((file) =>
        imports(file).some((spec) => spec.startsWith(forbidden)),
      );
      expect(offenders).toEqual([]);
    });
  }

  test('package.json has no framework dependency', () => {
    const pkg = JSON.parse(
      readFileSync(join(root, 'package.json'), 'utf-8'),
    ) as {
      dependencies?: Record<string, string>;
      sideEffects?: boolean;
    };
    expect(Object.keys(pkg.dependencies ?? {})).toEqual(['tslib']);
    expect(pkg.sideEffects).toBe(false);
  });
});
