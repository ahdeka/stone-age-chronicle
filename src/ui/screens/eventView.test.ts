// 사건 화면의 아치 고르기 (S3-B-e-1, pickArches): 미는 조언자(선택지마다 하나, 데이터 순서) → 말하는 사람으로 채움, 많아야 둘
// + 사건 무게 표 (S3-C-3)
import { describe, expect, it } from 'vitest';
import type { Choice, EventPerson } from '../components/Decision';
import { pickArches } from './EventView';
import { EVENT_WEIGHT, eventWeight, smallCenter, type EventWeight } from '../b/eventWeight';
import { ch1 } from '../../test/fixtures';

const person = (id: string, line?: string): EventPerson => ({ personId: id, portrait: `portrait.${id}`, hurt: false, name: id, title: id, ...(line ? { line } : {}) });
const choice = (id: string, backers: string[] = []): Choice => ({ id, title: id, backers: backers.map((b) => person(b)) });

describe('pickArches', () => {
  it('서로 다른 선택지를 미는 두 사람이 먼저 선다 (데이터 순서, 선택지마다 한 사람)', () => {
    const a = pickArches([person('kern', '말')], [choice('a', ['rokan', 'asha']), choice('b', ['rokan', 'mora']), choice('c', ['kern'])]);
    expect(a.map((x) => [x.person.personId, x.backs?.id])).toEqual([
      ['rokan', 'a'],
      ['mora', 'b'],
    ]);
  });

  it('미는 사람이 하나면 말하는 사람으로 채운다 — 대사는 데이터에 있을 때만', () => {
    const a = pickArches([person('kern', '케른의 말'), person('rokan', '로칸의 말')], [choice('a', ['rokan']), choice('b')]);
    expect(a.map((x) => [x.person.personId, x.person.line, x.backs?.id])).toEqual([
      ['rokan', '로칸의 말', 'a'],
      ['kern', '케른의 말', undefined],
    ]);
  });

  it('미는 사람만 있고 대사가 없으면 대사 없이 선다', () => {
    const a = pickArches([], [choice('a', ['asha'])]);
    expect(a).toHaveLength(1);
    expect(a[0]!.person.line).toBeUndefined();
    expect(a[0]!.backs?.id).toBe('a');
  });

  it('"쪽에 선다"(backs)는 그 선택지를 실제로 미는 사람에게만 — 데이터에서 채운 사람은 미는 선택지가 있어도 대사 · 이름만 (e-2 결정)', () => {
    // asha는 a를 밀지만 a는 rokan이 먼저 차지 → asha는 말하는 사람으로만 채워진다
    const a = pickArches([person('asha'), person('kern')], [choice('a', ['rokan', 'asha']), choice('b')]);
    expect(a.map((x) => [x.person.personId, x.backs?.id])).toEqual([
      ['rokan', 'a'],
      ['asha', undefined],
    ]);
    // 미는 사람은 늘 자기가 미는 선택지에 선다
    for (const x of a) if (x.backs) expect(x.backs.backers?.some((b) => b.personId === x.person.personId)).toBe(true);
  });

  it('아무도 없으면 빈 배열 (장면 그림)', () => {
    expect(pickArches([], [choice('a'), choice('b')])).toEqual([]);
  });

  it('말하는 사람이 셋이어도 둘만 선다', () => {
    expect(pickArches([person('a', '1'), person('b', '2'), person('c', '3')], [choice('x')])).toHaveLength(2);
  });
});

// 사건 무게 (S3-C-3, docs/plan/s3-c.md §6 — 2026-12-10 사용자 검토 반영 표)
describe('사건 무게 표', () => {
  it('장 정의의 모든 사건이 표에 꼭 한 번 (새 사건을 넣으면 무게를 정해야 한다)', () => {
    const ids = ch1.content.events.map((e) => e.id);
    expect(new Set(ids).size).toBe(ids.length);
    expect(Object.keys(EVENT_WEIGHT).sort()).toEqual([...ids].sort());
  });

  it('작은 일 16 · 갈림길 19 · 큰 위기 7 (S2-e-2: 갈대호수 새 사건 다섯 · 가을 사절 갈림길로, S2-e-3: 늪가 요구 · 누이 갈림길, 약탈 큰 위기), 큰 위기는 곰 넷 · 큰물 · 장작 없는 밤 · 늪가 약탈', () => {
    const count = (w: EventWeight) => Object.values(EVENT_WEIGHT).filter((x) => x === w).length;
    expect([count('small'), count('fork'), count('crisis')]).toEqual([16, 19, 7]);
    expect(['reed_lake_summer_visit', 'reed_lake_reckoning', 'reed_lake_marriage', 'mora_fetch'].map((id) => EVENT_WEIGHT[id])).toEqual(['fork', 'fork', 'fork', 'fork']);
    expect(EVENT_WEIGHT['reed_lake_reunion']).toBe('small');
    expect([EVENT_WEIGHT['marsh_demand'], EVENT_WEIGHT['marsh_sister'], EVENT_WEIGHT['marsh_raid']]).toEqual(['fork', 'fork', 'crisis']);
    const crisis = Object.entries(EVENT_WEIGHT).filter(([, w]) => w === 'crisis').map(([id]) => id).sort();
    expect(crisis).toEqual(['bear_returns', 'bear_wakes', 'cave_bear_last_sack', 'firewood_night', 'hungry_bear', 'marsh_raid', 'thunder_flood']);
    // 사용자 검토로 바뀐 다섯 (가을 사절은 S2-e-2에서 대사 · 미는 사람이 생겨 갈림길로, s2-e.md §8 Q4)
    expect([EVENT_WEIGHT['ice_breakup'], EVENT_WEIGHT['blizzard_deer'], EVENT_WEIGHT['wolves_circle_camp'], EVENT_WEIGHT['mora_proposal'], EVENT_WEIGHT['reed_lake_autumn']]).toEqual(['small', 'fork', 'small', 'small', 'fork']);
  });

  it('남은 고기 처리는 늘 작은 일, 표에 없는 사건은 갈림길', () => {
    expect(eventWeight({ kind: 'leftover' })).toBe('small');
    expect(eventWeight({ kind: 'event', eventId: 'hungry_bear' })).toBe('crisis');
    expect(eventWeight({ kind: 'event', eventId: 'no_such_event' })).toBe('fork');
  });

  it('작은 일의 가운데 = 대사가 있는 첫 말하는 사람 (미는 사람은 세우지 않음), 없으면 장면 그림', () => {
    expect(smallCenter([person('kern'), person('asha', '아샤의 말'), person('rokan', '로칸의 말')])?.personId).toBe('asha');
    expect(smallCenter([person('kern')])).toBeUndefined();
    expect(smallCenter([])).toBeUndefined();
  });
});

// S2-e-3: 숨긴 선택지(shownWhen · replaces)가 있어도 화면 선택지 · 버튼 번호(i + 1) · 숫자 키(choices[키 − 1])는 보이는 순서 그대로
describe('숨긴 선택지와 버튼 순서 · 숫자 키', () => {
  it('늪가 요구: 울타리가 없으면 1 나눈다 · 2 쫓아낸다 · 3 맞선다, 있으면 4 울타리 안 — 빈 번호가 없다', async () => {
    const { decisionModel } = await import('../components/Decision');
    const { createTranslator } = await import('../../i18n');
    const { commonKo } = await import('../../data/common/ko');
    const { ch1Ko } = await import('../../data/chapters/ch1/ko');
    const { run, toFirstSeason } = await import('../../test/fixtures');
    const tr = createTranslator([commonKo, ch1Ko], { tribe: '잿빛강 사람들' });
    const open = (fence: boolean) => {
      const s = toFirstSeason();
      if (fence) s.tech['cave_fortify'] = { ...(s.tech['cave_fortify'] ?? { progress: 0 }), status: 'done' } as never;
      return decisionModel(tr, ch1, run(ch1, s, { type: 'debug', debug: { op: 'forceEvent', eventId: 'marsh_demand' } } as never))!;
    };
    /** 숫자 키 → 선택지 (EventView의 키 처리와 같은 식) */
    const byKey = (m: ReturnType<typeof open>, key: string) => m.choices[Number(key) - 1]?.id;
    const no = open(false);
    expect(no.choices.map((c, i) => `${i + 1}:${c.id}`)).toEqual(['1:share', '2:drive_off', '3:confront']);
    expect(['1', '2', '3', '4'].map((k) => byKey(no, k))).toEqual(['share', 'drive_off', 'confront', undefined]);
    const yes = open(true);
    expect(yes.choices.map((c, i) => `${i + 1}:${c.id}`)).toEqual(['1:share', '2:drive_off', '3:confront', '4:fence']);
    expect(byKey(yes, '4')).toBe('fence');
    expect(yes.choices.every((c) => !c.disabled)).toBe(true);
  });
});
