import { fakeAsync, tick } from '@angular/core/testing';
import {
  CASCADE_CLOSE_GRACE,
  CASCADE_OPEN_DELAY_DETAIL,
  CascadeController,
  type CascadeTarget,
} from './cascade-controller';

describe('CascadeController', () => {
  const row = (id: string): CascadeTarget => ({ kind: 'detail', id, anchorTop: 0 });

  it('keeps the open panel when the pointer moves on to the next row', fakeAsync(() => {
    const cascade = new CascadeController();

    cascade.enter(row('A'));
    tick(CASCADE_OPEN_DELAY_DETAIL);
    expect(cascade.target()).toEqual(row('A'));

    // leaving row A starts the grace period; entering row B must cancel it
    cascade.leave();
    cascade.enter(row('B'));
    tick(CASCADE_CLOSE_GRACE + 50);

    expect(cascade.target()).toEqual(row('B'));
    cascade.dispose();
  }));
});
