(function (root, factory) {
  const api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.StoreOrders = api;
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  'use strict';

  const PROMO_CODE = 'RIDWAAN10';
  const PROMO_RATE = 0.1;
  const DELIVERY_FEE = 15;
  const FREE_DELIVERY_FROM = 900;
  const POINTS_PER_DOLLAR = 100;
  const MAX_POINTS_SHARE = 0.2;

  // Store money in whole cents so totals do not drift (0.1 + 0.2 style errors).
  const roundMoney = value => Math.round((Number(value) || 0) * 100) / 100;
  const findProduct = (products, id) => (Array.isArray(products) ? products : [])
    .find(product => Number(product.id) === Number(id));
  const quantity = item => Math.max(0, Math.floor(Number(item?.qty) || 0));

  // Cart items whose product was deleted or is no longer in stock cannot be ordered.
  function unavailableItems(cart, products) {
    return (Array.isArray(cart) ? cart : []).filter(item => {
      const product = findProduct(products, item?.id);
      return !product || product.stock === false;
    });
  }

  function calculateTotals(cart, products, options = {}) {
    let subtotal = 0;
    let pointsEarned = 0;
    let itemCount = 0;
    for (const item of Array.isArray(cart) ? cart : []) {
      const product = findProduct(products, item?.id);
      if (!product) continue;
      const qty = quantity(item);
      subtotal += Number(product.price) * qty;
      pointsEarned += Math.max(0, Math.floor(Number(product.points) || 0)) * qty;
      itemCount += qty;
    }
    subtotal = roundMoney(subtotal);

    const delivery = subtotal === 0 || subtotal >= FREE_DELIVERY_FROM ? 0 : DELIVERY_FEE;
    const discount = options.promo === PROMO_CODE ? roundMoney(subtotal * PROMO_RATE) : 0;
    const balance = Math.max(0, Math.floor(Number(options.points) || 0));
    const pointsDiscount = options.usePoints
      ? roundMoney(Math.min(balance / POINTS_PER_DOLLAR, subtotal * MAX_POINTS_SHARE))
      : 0;
    // Never spend more points than the balance holds after rounding to cents.
    const pointsSpent = Math.min(balance, Math.round(pointsDiscount * POINTS_PER_DOLLAR));
    const total = roundMoney(Math.max(0, subtotal + delivery - discount - pointsDiscount));

    return { subtotal, delivery, discount, pointsDiscount, total, pointsSpent, pointsEarned, itemCount };
  }

  // Snapshot what was bought, so order history keeps the price that was charged
  // even after a product is edited or deleted.
  function orderLines(cart, products) {
    return (Array.isArray(cart) ? cart : []).flatMap(item => {
      const product = findProduct(products, item?.id);
      if (!product) return [];
      const qty = quantity(item);
      const unitPrice = roundMoney(product.price);
      return [{
        key: item.key,
        id: Number(product.id),
        storage: item.storage,
        color: item.color,
        qty,
        name: product.name,
        brand: product.brand,
        unitPrice,
        lineTotal: roundMoney(unitPrice * qty),
        points: Math.max(0, Math.floor(Number(product.points) || 0)),
      }];
    });
  }

  // Orders placed before line snapshots existed only stored the product id.
  function orderLineDisplay(line, products) {
    const qty = quantity(line);
    if (typeof line?.name === 'string' && Number.isFinite(Number(line?.unitPrice))) {
      const unitPrice = roundMoney(line.unitPrice);
      return { name: line.name, unitPrice, lineTotal: roundMoney(unitPrice * qty), qty, current: false };
    }
    const product = findProduct(products, line?.id);
    if (!product) return { name: 'Removed product', unitPrice: null, lineTotal: null, qty, current: false };
    const unitPrice = roundMoney(product.price);
    return { name: product.name, unitPrice, lineTotal: roundMoney(unitPrice * qty), qty, current: true };
  }

  function uniqueOrderNumber(orders, random = Math.random) {
    const taken = new Set((Array.isArray(orders) ? orders : []).map(order => order?.number));
    for (let attempt = 0; attempt < 50; attempt += 1) {
      const number = `RMS-${Math.floor(100000 + random() * 900000)}`;
      if (!taken.has(number)) return number;
    }
    let sequence = taken.size + 1;
    while (taken.has(`RMS-${sequence}`)) sequence += 1;
    return `RMS-${sequence}`;
  }

  return {
    PROMO_CODE,
    roundMoney,
    unavailableItems,
    calculateTotals,
    orderLines,
    orderLineDisplay,
    uniqueOrderNumber,
  };
});
