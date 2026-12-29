import { beforeEach, expect, test, vi } from 'vitest';
import { noWinLeft } from '../src/engine/coach';
import { forgetReach, knownReach, watchReach } from '../src/ui/reachWatch';
import { stateWith } from './helpers';

beforeEach(() => forgetReach());

test('no search runs once no card that wins is left: the coach already says so', async () => {
  const s = stateWith({ hand: ['Consider'], battlefield: ['Island'], library: ['Brainstorm', 'Ponder'] }, { pileLocked: true });
  expect(noWinLeft(s)).toBe(true);
  const onDone = vi.fn();
  watchReach(s, [], onDone);
  await new Promise((r) => setTimeout(r, 300));
  expect(knownReach(s)).toBeUndefined();
  expect(onDone).not.toHaveBeenCalled();
});
