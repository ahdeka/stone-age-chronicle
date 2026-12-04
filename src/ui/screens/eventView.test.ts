// 사건 화면의 아치 고르기 (S3-B-e-1, pickArches): 미는 조언자(선택지마다 하나, 데이터 순서) → 말하는 사람으로 채움, 많아야 둘
import { describe, expect, it } from 'vitest';
import type { Choice, EventPerson } from '../components/Decision';
import { pickArches } from './EventView';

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
