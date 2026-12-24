import { test } from 'vitest';
import assert from 'node:assert/strict';
import {
  getFirestoreCircuitState,
  guardFirestoreWrite,
  isFirestoreCircuitOpen,
  isFirestoreQuotaError,
  resetFirestoreCircuitForTests,
  subscribeFirestoreCircuit,
} from './firestoreCircuitBreaker';

test('isFirestoreQuotaError recognizes resource-exhausted and quota-exceeded errors', () => {
  assert.equal(isFirestoreQuotaError({ code: 'resource-exhausted', message: 'Quota exceeded' }), true);
  assert.equal(isFirestoreQuotaError({ code: 'quota-exceeded' }), true);
  assert.equal(isFirestoreQuotaError(new Error('RESOURCE_EXHAUSTED: Free daily write units exceeded')), true);
  assert.equal(isFirestoreQuotaError({ code: 'permission-denied', message: 'Missing permissions' }), false);
  assert.equal(isFirestoreQuotaError(null), false);
});

test('guardFirestoreWrite trips circuit breaker once on quota error and prevents subsequent retry writes', async () => {
  resetFirestoreCircuitForTests();
  assert.equal(isFirestoreCircuitOpen(), false);

  let notifications = 0;
  const unsubscribe = subscribeFirestoreCircuit((state) => {
    if (state.open) notifications += 1;
  });

  try {
    // 1. Normal write succeeds before quota is hit
    const okResult = await guardFirestoreWrite(async () => 'saved');
    assert.equal(okResult, 'saved');
    assert.equal(isFirestoreCircuitOpen(), false);

    // 2. Quota error trips the circuit and resolves cleanly to null
    let attempts = 0;
    const trippedResult = await guardFirestoreWrite(async () => {
      attempts += 1;
      const err = Object.assign(new Error('Quota exceeded'), { code: 'resource-exhausted' });
      throw err;
    });
    assert.equal(trippedResult, null);
    assert.equal(attempts, 1);
    assert.equal(isFirestoreCircuitOpen(), true);
    assert.equal(notifications, 1);
    assert.ok(getFirestoreCircuitState().trippedAt);

    // 3. Subsequent writes are short-circuited without invoking Firestore at all
    const skippedResult = await guardFirestoreWrite(async () => {
      attempts += 1;
      return 'should-not-run';
    });
    assert.equal(skippedResult, null);
    assert.equal(attempts, 1);
    assert.equal(notifications, 1);
  } finally {
    unsubscribe();
    resetFirestoreCircuitForTests();
  }
});
