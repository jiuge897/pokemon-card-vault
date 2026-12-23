import assert from 'node:assert/strict';
import {
  gradedPrinting,
  gradedKey,
  selectGradedEstimate,
} from '../lib/graded-prices.ts';
assert.equal(gradedPrinting('PSA', '10'), 'PSA 10');
assert.equal(gradedKey('CGC 9.5'), 'cgc9_5');
assert.equal(gradedKey('PSA 10 Pristine'), null);
assert.equal(gradedPrinting('UNKNOWN', 10), null);
assert.equal(gradedPrinting('PSA', 9.7), null);
const payload = {
  data: {
    ebay: {
      updatedAt: '2026-10-07T00:00:00Z',
      salesByGrade: {
        psa10: {
          count: 7,
          averagePrice: 40.08,
          lastSaleDate: '2026-09-28T00:00:00Z',
        },
        psa8: { count: 2, averagePrice: 12 },
        cgc10: { count: 1, averagePrice: 19 },
      },
    },
  },
};
assert.equal(selectGradedEstimate(payload, 'PSA 10').price, 40.08);
assert.equal(selectGradedEstimate(payload, 'PSA 8').price, 12); // Aggregate mode also supports fewer than 5 sales.
assert.equal(selectGradedEstimate(payload, 'CGC 10').price, 19);
assert.equal(selectGradedEstimate(payload, 'BGS 10').price, null); // No fallback to PSA or raw cards.
assert.equal(selectGradedEstimate(payload, 'PSA 9').price, null);
assert.equal(
  selectGradedEstimate(
    {
      data: {
        ebay: { salesByGrade: { psa10: { count: 0, averagePrice: 99 } } },
      },
    },
    'PSA 10',
  ).price,
  null,
);
assert.equal(
  selectGradedEstimate(
    {
      data: {
        ebay: { salesByGrade: { psa10: { count: 1, averagePrice: '99' } } },
      },
    },
    'PSA 10',
  ).price,
  null,
);
assert.equal(selectGradedEstimate(null, 'PSA 10').price, null);
console.log('Graded price matching and missing-data checks passed');
