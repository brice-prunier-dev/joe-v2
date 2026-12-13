import { readdirSync, readFileSync } from 'node:fs';
import { basename, dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import '@angular/compiler';
import {
  ErrorHandler,
  NgModule,
  provideZonelessChangeDetection,
  ɵresolveComponentResources as resolveComponentResources,
} from '@angular/core';
import { TestBed } from '@angular/core/testing';
import {
  BrowserTestingModule,
  platformBrowserTesting,
} from '@angular/platform-browser/testing';
import { test } from '@playwright/test';
import { JSDOM } from 'jsdom';

const SRC = join(
  dirname(fileURLToPath(import.meta.url)),
  '..',
  '..',
  '..',
  'libs',
  'joe',
  'viewmodels',
  'src',
);

/** Reads a `templateUrl` / `styleUrl` file, found by name: the JIT compiler does not know its folder. */
async function readResource(url: string): Promise<string> {
  const name = basename(url);
  const matches = readdirSync(SRC, {
    recursive: true,
    encoding: 'utf-8',
  }).filter((file) => basename(file) === name);
  if (matches.length !== 1) {
    throw new Error(
      `${url}: expected one "${name}" under src, found ${matches.length}`,
    );
  }
  return readFileSync(join(SRC, matches[0] as string), 'utf-8');
}

class TestModule {}
NgModule({
  providers: [
    provideZonelessChangeDetection(),
    {
      provide: ErrorHandler,
      useValue: {
        handleError: (error: unknown) => {
          throw error;
        },
      },
    },
  ],
})(TestModule);

function installDom(): void {
  const { window } = new JSDOM('<!doctype html><html><body></body></html>', {
    url: 'http://localhost/',
  });
  const {
    document,
    Node,
    Element,
    HTMLElement,
    Event,
    CustomEvent,
    KeyboardEvent,
    MouseEvent,
  } = window;
  Object.assign(globalThis, {
    window,
    document,
    Node,
    Element,
    HTMLElement,
    Event,
    CustomEvent,
    KeyboardEvent,
    MouseEvent,
  });
}

let initialized = false;

/**
 * Enables Angular's `TestBed` (zoneless, on jsdom) in a spec file: call it once at the top level.
 * The environment is created once per Playwright worker; the testing module is reset after each test.
 */
export function setupTestBed(): void {
  test.beforeAll(async () => {
    if (!initialized) {
      installDom();
      TestBed.initTestEnvironment(
        [BrowserTestingModule, TestModule],
        platformBrowserTesting(),
      );
      initialized = true;
    }
    await resolveComponentResources(readResource);
  });
  test.afterEach(() => {
    TestBed.resetTestingModule();
  });
}
