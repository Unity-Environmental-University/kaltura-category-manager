import test from 'node:test';
import assert from 'node:assert/strict';
import kaltura from 'kaltura-client';
import { removeOneInContextIfAtLimit } from '../src/utils/removeOneInContextIfAtLimit.js';

function mockCategories(t, categories, count = 32) {
  const memberships = Array.from({ length: count }, (_, i) => ({ categoryId: i + 1 }));
  const removed = [];
  t.mock.method(kaltura.services.categoryEntry, 'listAction', () => ({
    execute: async () => ({ totalCount: count, objects: memberships })
  }));
  t.mock.method(kaltura.services.category, 'listAction', (filter, pager) => ({
    execute: async () => {
      assert.equal(filter.idIn, memberships.map(item => item.categoryId).join(','));
      return { objects: categories.slice(0, pager?.pageSize ?? 30) };
    }
  }));
  t.mock.method(kaltura.services.categoryEntry, 'deleteAction', (entryId, categoryId) => ({
    execute: async () => removed.push({ entryId, categoryId })
  }));
  return removed;
}

test('at capacity only an exact InContext match may be removed, including the last result', async t => {
  const categories = Array.from({ length: 32 }, (_, i) => ({
    id: i + 1, name: i === 31 ? 'InContext' : 'Course ' + i
  }));
  const removed = mockCategories(t, categories);
  assert.equal(await removeOneInContextIfAtLimit({}, 'video'), true);
  assert.deepEqual(removed, [{ entryId: 'video', categoryId: 32 }]);
});

test('at capacity without an exact match all memberships stay intact', async t => {
  const removed = mockCategories(t, [{ id: 1, name: 'InContext Archive' }]);
  assert.equal(await removeOneInContextIfAtLimit({}, 'video'), false);
  assert.deepEqual(removed, []);
});

test('below capacity no membership is removed', async t => {
  const removed = mockCategories(t, [{ id: 1, name: 'InContext' }], 31);
  assert.equal(await removeOneInContextIfAtLimit({}, 'video'), false);
  assert.deepEqual(removed, []);
});

test('an InContext category outside the entry memberships is ignored', async t => {
  const removed = mockCategories(t, [{ id: 33, name: 'InContext' }]);
  assert.equal(await removeOneInContextIfAtLimit({}, 'video'), false);
  assert.deepEqual(removed, []);
});
