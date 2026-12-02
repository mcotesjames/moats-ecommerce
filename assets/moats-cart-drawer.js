// Shows the "Added" badge on cart drawer rows that were just added or increased.
// Horizon re-renders the drawer after an add; we compare row quantities before and after.

import { StandardEvents } from '@shopify/events';

const DRAWER_SELECTOR = '#cart-drawer';
const ROW_SELECTOR = '.moats-cart__item[data-key]';
const ADDED_CLASS = 'is-added';

function snapshot() {
  const quantities = new Map();
  document.querySelectorAll(`${DRAWER_SELECTOR} ${ROW_SELECTOR}`).forEach((row) => {
    quantities.set(row.dataset.key, Number(row.dataset.quantity || 0));
  });
  return quantities;
}

function variantIdsFrom(event) {
  const lines = event.lines ?? event.detail?.lines ?? [];
  return new Set(
    lines
      .map((line) => String(line?.merchandiseId ?? line?.id ?? '').match(/(\d+)$/)?.[1])
      .filter(Boolean)
  );
}

function markAdded(before, variantIds) {
  const rows = document.querySelectorAll(`${DRAWER_SELECTOR} ${ROW_SELECTOR}`);
  let changed = false;
  rows.forEach((row) => {
    const previous = before.get(row.dataset.key);
    const grew = previous === undefined || Number(row.dataset.quantity || 0) > previous;
    const matchesVariant = variantIds.size === 0 || variantIds.has(row.dataset.variantId);
    if (grew && matchesVariant) {
      row.classList.add(ADDED_CLASS);
      changed = true;
    }
  });
  return changed;
}

document.addEventListener(StandardEvents.cartLinesUpdate, (event) => {
  if (event.action !== 'add' && event.detail?.action !== 'add') return;
  const before = snapshot();
  const variantIds = variantIdsFrom(event);

  event.promise
    ?.then(() => {
      // The drawer re-render happens in another listener; wait for it to land.
      let frames = 0;
      const check = () => {
        if (markAdded(before, variantIds) || frames++ > 60) return;
        requestAnimationFrame(check);
      };
      requestAnimationFrame(check);
    })
    .catch(() => {});
});

// Clear the badges once the shopper closes the drawer.
document.addEventListener(
  'close',
  (event) => {
    if (!(event.target instanceof HTMLDialogElement) || !event.target.closest(DRAWER_SELECTOR)) return;
    document.querySelectorAll(`${DRAWER_SELECTOR} .${ADDED_CLASS}`).forEach((row) => row.classList.remove(ADDED_CLASS));
  },
  true
);
