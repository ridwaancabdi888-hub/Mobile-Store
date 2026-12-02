import assert from 'node:assert/strict';
import test from 'node:test';
import orders from '../order-pricing.js';

const products = [
  { id: 1, name: 'iPhone 16 Pro Max', brand: 'Apple', price: 1199, points: 240, stock: true },
  { id: 2, name: 'Galaxy A56', brand: 'Samsung', price: 449, points: 90, stock: true },
  { id: 3, name: 'Pixel 9a', brand: 'Google', price: 0.1, points: 1, stock: true },
  { id: 4, name: 'Old Phone', brand: 'Demo', price: 99, points: 10, stock: false },
];
const item = (id, qty = 1) => ({ key: `${id}-128GB-Black`, id, storage: '128GB', color: 'Black', qty });

test('totals add delivery below the free-delivery threshold and skip it above', () => {
  const small = orders.calculateTotals([item(2)], products, {});
  assert.deepEqual(
    { subtotal: small.subtotal, delivery: small.delivery, total: small.total },
    { subtotal: 449, delivery: 15, total: 464 },
  );
  const large = orders.calculateTotals([item(1)], products, {});
  assert.equal(large.delivery, 0);
  assert.equal(large.total, 1199);
  assert.deepEqual(orders.calculateTotals([], products, {}), {
    subtotal: 0, delivery: 0, discount: 0, pointsDiscount: 0, total: 0,
    pointsSpent: 0, pointsEarned: 0, itemCount: 0,
  });
});

test('promo and reward points discounts are applied in whole cents', () => {
  const totals = orders.calculateTotals([item(1), item(2, 2)], products, {
    promo: 'RIDWAAN10', usePoints: true, points: 1850,
  });
  assert.equal(totals.subtotal, 2097);
  assert.equal(totals.discount, 209.7);
  assert.equal(totals.pointsDiscount, 18.5);
  assert.equal(totals.pointsSpent, 1850);
  assert.equal(totals.total, 1868.8);
  assert.equal(totals.pointsEarned, 240 + 90 * 2);
  assert.equal(totals.itemCount, 3);

  const floating = orders.calculateTotals([item(3, 3)], products, {});
  assert.equal(floating.subtotal, 0.3);
  assert.equal(floating.total, 15.3);
});

test('reward points are capped at 20% of the subtotal and never overspent', () => {
  const capped = orders.calculateTotals([item(2)], products, { usePoints: true, points: 50000 });
  assert.equal(capped.pointsDiscount, 89.8);
  assert.equal(capped.pointsSpent, 8980);

  const off = orders.calculateTotals([item(2)], products, { usePoints: false, points: 50000 });
  assert.equal(off.pointsDiscount, 0);
  assert.equal(off.pointsSpent, 0);

  const odd = orders.calculateTotals([item(3)], products, { usePoints: true, points: 7 });
  assert.ok(odd.pointsSpent <= 7);
  assert.equal(odd.pointsDiscount, 0.02);
});

test('an unknown promo code gives no discount', () => {
  assert.equal(orders.calculateTotals([item(2)], products, { promo: 'FREE' }).discount, 0);
});

test('items for deleted or out-of-stock products are reported as unavailable', () => {
  const cart = [item(1), item(4), item(99)];
  assert.deepEqual(orders.unavailableItems(cart, products).map(entry => entry.id), [4, 99]);
  assert.deepEqual(orders.unavailableItems([item(1), item(2)], products), []);
  // A product removed from the catalog no longer breaks the totals.
  assert.equal(orders.calculateTotals(cart, products, {}).subtotal, 1199 + 99);
});

test('order lines keep the name and price that were charged', () => {
  const catalog = products.map(product => ({ ...product }));
  const lines = orders.orderLines([item(2, 2)], catalog);
  assert.deepEqual(lines, [{
    key: '2-128GB-Black', id: 2, storage: '128GB', color: 'Black', qty: 2,
    name: 'Galaxy A56', brand: 'Samsung', unitPrice: 449, lineTotal: 898, points: 90,
  }]);

  catalog[1].price = 999;
  catalog[1].name = 'Renamed';
  assert.deepEqual(orders.orderLineDisplay(lines[0], catalog), {
    name: 'Galaxy A56', unitPrice: 449, lineTotal: 898, qty: 2, current: false,
  });
  assert.deepEqual(orders.orderLineDisplay(lines[0], []), {
    name: 'Galaxy A56', unitPrice: 449, lineTotal: 898, qty: 2, current: false,
  });
});

test('orders saved before line snapshots fall back to the current catalog', () => {
  const legacy = item(2, 3);
  assert.deepEqual(orders.orderLineDisplay(legacy, products), {
    name: 'Galaxy A56', unitPrice: 449, lineTotal: 1347, qty: 3, current: true,
  });
  assert.deepEqual(orders.orderLineDisplay(item(99), products), {
    name: 'Removed product', unitPrice: null, lineTotal: null, qty: 1, current: false,
  });
});

test('order numbers are not reused', () => {
  const values = [0.5, 0.5, 0.25];
  const random = () => values.shift();
  const number = orders.uniqueOrderNumber([{ number: 'RMS-550000' }], random);
  assert.equal(number, 'RMS-325000');

  const fallback = orders.uniqueOrderNumber([{ number: 'RMS-550000' }, { number: 'RMS-3' }], () => 0.5);
  assert.equal(fallback, 'RMS-4');
});
