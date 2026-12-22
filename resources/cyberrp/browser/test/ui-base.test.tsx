// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { Button, Choices, ErrorLine } from '../src/components/ui';

afterEach(cleanup);

describe('base components, CP77 look', () => {
  it('primary is yellow, ghost is framed with red text that turns cyan on hover, danger is red', () => {
    render(<><Button tone="primary">a</Button><Button tone="ghost">b</Button><Button tone="danger">c</Button></>);
    expect(screen.getByText('a').className).toContain('bg-yellow');
    expect(screen.getByText('b').className).toContain('border');
    expect(screen.getByText('b').className).toMatch(/(^| )text-red( |$)/);
    expect(screen.getByText('b').className).toContain('enabled:hover:text-cyan');
    expect(screen.getByText('b').className).toContain('enabled:focus-visible:text-cyan');
    expect(screen.getByText('b').className).toContain('hover:border-cyan');
    expect(screen.getByText('c').className).toContain('bg-red');
    for (const label of ['a', 'b', 'c']) expect(screen.getByText(label).className).toContain('cut-sm');
  });
  it('a disabled button ignores clicks', () => {
    const onClick = vi.fn();
    render(<Button disabled onClick={onClick}>x</Button>);
    fireEvent.click(screen.getByText('x'));
    expect(onClick).not.toHaveBeenCalled();
    expect(screen.getByText('x').hasAttribute('disabled')).toBe(true);
  });
  it('the chosen option of Choices is cyan', () => {
    render(<Choices options={[{ value: 'a', label: 'A' }, { value: 'b', label: 'B' }]} value="b" onChange={() => {}} />);
    const chosen = screen.getByRole('radio', { checked: true });
    expect(chosen.className).toContain('text-cyan');
    expect(chosen.className).toContain('border-cyan');
    const other = screen.getByRole('radio', { checked: false });
    expect(other.className).toMatch(/(^| )text-red( |$)/);
    expect(other.className).toContain('enabled:hover:text-cyan');
  });
  it('ErrorLine is a red alert', () => {
    render(<ErrorLine>oops</ErrorLine>);
    expect(screen.getByRole('alert').className).toContain('border-red');
  });
});
