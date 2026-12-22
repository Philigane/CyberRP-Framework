import { describe, expect, it } from 'vitest';
import { describeError } from '../src/describe-error';

describe('describeError', () => {
  it('shows an RpcError code and its validation issues', () => {
    const err = {
      name: 'RpcError',
      code: 'INVALID_DATA',
      data: { issues: [{ path: ['token'], message: 'Invalid input' }] },
    };
    expect(describeError(err)).toBe(
      'RpcError [INVALID_DATA] {"issues":[{"path":["token"],"message":"Invalid input"}]}',
    );
  });

  it('keeps only the path, code and message of each issue (never the input)', () => {
    const err = {
      name: 'RpcError',
      code: 'INVALID_DATA',
      data: { issues: [{ path: ['password'], code: 'too_small', message: 'Too short', input: 'hunter2' }] },
    };
    const text = describeError(err);
    expect(text).toBe(
      'RpcError [INVALID_DATA] {"issues":[{"path":["password"],"code":"too_small","message":"Too short"}]}',
    );
    expect(text).not.toContain('hunter2');
  });

  it('shows only the keys of any other data, never its values', () => {
    const text = describeError({ name: 'RpcError', data: { sql: 'INSERT', params: ['s3cr3t-hash'] } });
    expect(text).toBe('RpcError data{sql,params}');
    expect(text).not.toContain('s3cr3t-hash');
    expect(describeError({ name: 'E', data: 'raw secret' })).toBe('E data<string>');
  });

  it('shows an Error name, message and stack', () => {
    const text = describeError(new TypeError('x is not a function'));
    expect(text).toMatch(/^TypeError x is not a function \n/);
    expect(text).toContain('describe-error.test.ts');
  });

  it('falls back to JSON, then String', () => {
    expect(describeError({ a: 1 })).toBe('{"a":1}');
    expect(describeError('boom')).toBe('boom');
    expect(describeError(undefined)).toBe('undefined');
  });
});
