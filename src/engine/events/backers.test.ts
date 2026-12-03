// 사건 선택지를 미는 조언자 (S3-B 읽기 함수): 좋아함 +1 · 싫어함 −1, 상태를 바꾸지 않는다

import { describe, expect, it } from 'vitest';
import { ch1, springGame } from '../../test/fixtures';
import type { EventDef } from '../types';
import { optionBackers } from './backers';

const ev: EventDef = {
  id: 'backers_probe',
  scope: 'mid',
  slots: ['mid'],
  when: [],
  weight: 1,
  cooldown: 0,
  scene: { bg: 'bg.camp_tents' },
  options: [
    { id: 'share', tags: ['share'], hint: 'sure', effects: [] },
    { id: 'fight', tags: ['confront'], hint: 'risky', effects: [] },
  ],
} as unknown as EventDef;

describe('optionBackers', () => {
  it('선택지마다 좋아하는 자리 +1, 싫어하는 자리 −1 (태그 · 위험 단서), 상태는 그대로', () => {
    const s = springGame('backers');
    const before = JSON.stringify(s);
    const b = optionBackers(ch1, s, ev, {});
    const score = (opt: string, seat: string) => b[opt]!.find((x) => x.seat === seat)?.score;
    // 어른(케른): 나눠 주기 좋아함, "위험해 보인다" 싫어함 / 사냥(로칸): 맞서기 좋아함, 나눠 주기 싫어함
    expect(score('share', 'elder')).toBe(1);
    expect(score('share', 'hunt_leader')).toBe(-1);
    expect(score('fight', 'hunt_leader')).toBe(1);
    expect(score('fight', 'elder')).toBe(-1);
    expect(b['share']!.find((x) => x.seat === 'elder')?.personId).toBe('kern');
    expect(JSON.stringify(s)).toBe(before);
    // 자리에 여기 있는 사람이 없으면 빠진다
    s.people['rokan']!.alive = false;
    expect(optionBackers(ch1, s, ev, {})['fight']!.some((x) => x.seat === 'hunt_leader')).toBe(false);
  });
});
