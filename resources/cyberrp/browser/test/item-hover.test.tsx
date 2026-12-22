// @vitest-environment jsdom
import { expect, it, vi } from 'vitest';
import { render, fireEvent, cleanup, act } from '@testing-library/react';
import { InventoryScreen } from '../src/components/inventory/inventory-screen';
import { placeCard } from '../src/components/inventory/item-hover';
it('flips and clamps against both axes', () => {
  expect(placeCard(490, 390, 180, 120, 500, 400)).toEqual({
    left: 294,
    top: 254,
  });
  expect(placeCard(2, 2, 500, 400, 500, 400)).toEqual({ left: 8, top: 8 });
});
it('delays by tile, sums quick stacks and hides while dragging', () => {
  vi.useFakeTimers();
  try {
    const item = 'Items.FirstAidWhiff';
    const { container, queryByRole } = render(
      <InventoryScreen
        view={{
          entries: [1, 2].map((id) => ({
            id,
            item,
            quantity: 2,
            metadata: null,
            quality: null,
            parts: [],
            worn: false,
            equipSlot: null,
          })),
          weight: 1,
          max: 10,
          nearby: [],
          ground: [],
          quick: { heal: item, throw: null },
          catalog: { [item]: { category: 'consumable', weight: 0.25 } },
        }}
        names={{}}
        locale="fr"
        selected={null}
      />,
    );
    const box = container.querySelector('[data-quick="heal"]')!;
    fireEvent.mouseOver(box);
    act(() => vi.advanceTimersByTime(149));
    expect(queryByRole('tooltip')).toBeNull();
    act(() => vi.advanceTimersByTime(1));
    expect(queryByRole('tooltip')?.textContent).toContain('1 kg');
    fireEvent.dragStart(box);
    expect(queryByRole('tooltip')).toBeNull();
  } finally {
    cleanup();
    vi.useRealTimers();
  }
});
