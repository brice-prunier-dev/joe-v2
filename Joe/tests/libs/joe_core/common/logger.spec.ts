import { expect, test } from '@playwright/test';
import { JoeLogger, Logger, type LogSink } from '@joe/core';

function recordingSink() {
  const lines: string[] = [];
  const sink: LogSink = {
    log: (...data) => lines.push(`log:${data.join('|')}`),
    error: (...data) => lines.push(`error:${data.join('|')}`),
    group: (...label) => lines.push(`group:${label.join('|')}`),
    groupEnd: () => lines.push('groupEnd'),
  };
  return { sink, lines };
}

test.describe('Logger', () => {
  test('writes info but not debug at the default level', () => {
    const { sink, lines } = recordingSink();
    const logger = new Logger({ sink, styled: false });
    logger.info('hello');
    logger.debug('hidden');
    expect(lines).toEqual(['log: hello']);
  });

  test('level "error" writes errors only, "off" writes nothing', () => {
    const { sink, lines } = recordingSink();
    const logger = new Logger({ sink, styled: false, level: 'error' });
    logger.info('hidden');
    logger.group('hidden');
    logger.error('boom');
    logger.level = 'off';
    logger.error('hidden');
    expect(lines).toEqual(['error: boom']);
  });

  test('debug evaluates a lazy input only at debug level', () => {
    const { sink, lines } = recordingSink();
    const logger = new Logger({ sink, styled: false });
    let calls = 0;
    const lazy = () => {
      calls++;
      return { a: 1 };
    };
    logger.debug(lazy);
    expect(calls).toBe(0);
    logger.level = 'debug';
    logger.debug(lazy);
    expect(calls).toBe(1);
    expect(lines).toEqual([`log: ${JSON.stringify({ a: 1 }, null, 2)}`]);
  });

  test('indents lines', () => {
    const { sink, lines } = recordingSink();
    const logger = new Logger({ sink, styled: false });
    logger.indent();
    logger.info('a');
    logger.unindent();
    logger.unindent();
    logger.info('b', true);
    logger.info('c');
    expect(lines).toEqual([`log: ${Logger.indentation}a`, `log: ${Logger.indentation}b`, 'log: c']);
  });

  test('applies %c styles only when styled', () => {
    const { sink, lines } = recordingSink();
    new Logger({ sink, styled: true }).info('x');
    expect(lines[0]).toMatch(/^log:%c x\|color/);
  });

  test('is not styled under Node by default', () => {
    const { sink, lines } = recordingSink();
    new Logger({ sink }).action('save', 'done');
    expect(lines).toEqual(['log: save -> done']);
  });

  test('writes an Error with its title', () => {
    const { sink, lines } = recordingSink();
    const err = new Error('boom');
    err.stack = 'stack';
    new Logger({ sink, styled: false }).error(err, 'Saving');
    expect(lines).toEqual([
      'error: ######################',
      'error: Saving',
      `error: ${Logger.indentation}Error`,
      `error: ${Logger.indentation}boom`,
      `error: ${Logger.indentation}stack`,
    ]);
  });

  test('JoeLogger is a shared Logger', () => {
    expect(JoeLogger).toBeInstanceOf(Logger);
  });
});
