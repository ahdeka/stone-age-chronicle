// 선택지 보이기 (S2-e-3): shownWhen이 맞지 않으면 잠긴 채로도 보이지 않고, replaces가 있는 선택지가 보이면 가리킨 선택지를 숨긴다.
// 고르기 명령도 같은 목록을 쓴다 (숨은 선택지는 고를 수 없다).

import { describe, expect, it } from 'vitest';
import { ch1, run, toFirstSeason, tweakDef } from '../../test/fixtures';
import { applyCommand, optionStatuses, type EventDef } from '..';

describe('선택지 shownWhen · replaces', () => {
  const base = ch1.content.events.find((e) => e.id === 'season_fireside')!;
  const ev: EventDef = {
    ...structuredClone(base),
    id: 't_opts',
    options: [
      { id: 'a', hint: 'sure', effects: [{ type: 'cohesion', delta: -1 }] },
      { id: 'b', hint: 'sure', shownWhen: [{ type: 'flag', id: 'x' }], replaces: 'a', effects: [{ type: 'cohesion', delta: -2 }] },
      { id: 'c', hint: 'sure', shownWhen: [{ type: 'flag', id: 'y' }], effects: [{ type: 'cohesion', delta: -3 }] },
      { id: 'd', hint: 'sure', requires: [{ type: 'flag', id: 'z' }], effects: [{ type: 'cohesion', delta: -4 }] },
    ],
  };
  const def = tweakDef((d) => d.content.events.push(ev));
  const ids = (s: ReturnType<typeof toFirstSeason>) => optionStatuses(def, s, ev, {}).map((o) => `${o.option.id}${o.available ? '' : '(잠김)'}`);

  it('조건이 없으면 a와 잠긴 d만, x가 서면 b가 a를 대신, y가 서면 c가 더해진다', () => {
    const s = toFirstSeason(def);
    expect(ids(s)).toEqual(['a', 'd(잠김)']);
    s.flags['x'] = s.month;
    expect(ids(s)).toEqual(['b', 'd(잠김)']);
    s.flags['y'] = s.month;
    expect(ids(s)).toEqual(['b', 'c', 'd(잠김)']);
  });

  it('숨은 선택지는 고를 수 없다', () => {
    const s = toFirstSeason(def);
    const t = run(def, s, { type: 'debug', debug: { op: 'forceEvent', eventId: 't_opts' } } as never);
    const uid = t.work.decision!.uid;
    expect(applyCommand(def, structuredClone(t), { type: 'chooseOption', uid, optionId: 'b' })).toBeDefined();
    expect(applyCommand(def, structuredClone(t), { type: 'chooseOption', uid, optionId: 'a' })).toBeUndefined();
  });
});
