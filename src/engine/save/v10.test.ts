// 세이브 v9 → v10 (S2-a, 2026-12-02 이름 체계): 사람 · 자리 · 사건 id를 새 이름으로, 이름은 핵심 인물만,
// 어른 자리를 옛 서리에서 케른으로, 나이를 설정표에 맞춘다. 관계는 빈 채로 (이웃 · 과제 점은 v10 → v11이 채운다).
// 시험 방법: 지금 판을 옛 모양(v9)으로 되돌려 만든 뒤 불러오면 지금 판과 같아야 한다.

import { describe, expect, it } from 'vitest';
import { ch1, springGame } from '../../test/fixtures';
import { firstChoice, playTurns } from '../headless';
import { deserialize, SAVE_FORMAT, V10_IDS } from './save';
import { SAVE_VERSION } from './version';
import type { GameState } from '../types';

type Rec = Record<string, unknown>;
const BACK: Record<string, string> = Object.fromEntries(Object.entries(V10_IDS).map(([o, n]) => [n, o]));
const BACK_KEY: Record<string, string> = { ...BACK, kern: 'seori' };

function backString(s: string): string {
  if (s.startsWith('person.')) return `person.${BACK[s.slice(7)] ?? s.slice(7)}`;
  if (s.includes('.')) return s.split('.').map((x) => BACK_KEY[x] ?? x).join('.');
  return BACK[s] ?? s;
}
function back(v: unknown): unknown {
  if (typeof v === 'string') return backString(v);
  if (Array.isArray(v)) return v.map(back);
  if (v && typeof v === 'object') return Object.fromEntries(Object.entries(v as Rec).map(([k, x]) => [backString(k), back(x)]));
  return v;
}

/** 지금 판 → v9 모양: 옛 id, 사람마다 이름 Label, 어른 자리는 서리, 옛 나이 */
function toV9(s: GameState): Rec {
  const v9 = back(structuredClone(s)) as Rec;
  v9['saveVersion'] = 9;
  delete v9['bonds'];
  delete v9['goals'];
  // 이웃 상태 → 옛 갈대호수 기록 (S2-b 전 모양)
  const reed = s.neighbors['reed_lake']!;
  delete v9['neighbors'];
  const flags = v9['flags'] as Record<string, number>;
  const counters = v9['counters'] as Record<string, number>;
  if (reed.met) flags['reed_lake_met'] = 1;
  if (reed.favor) counters['reed_lake_relation'] = reed.favor;
  const people = v9['people'] as Record<string, Rec>;
  for (const [id, p] of Object.entries(people)) {
    delete p['named'];
    p['name'] = { key: `person.${id}` };
  }
  const years: Record<string, number> = { noeul: 13, ikki: 25, galdae: 5, ssari: -1 };
  for (const [id, y] of Object.entries(years)) people[id]!['birthMonth'] = (people[id]!['birthMonth'] as number) + y * 12;
  people['seori'] = { ...people['seori']!, advisor: people['neuti']!['advisor'], skills: { lore: 3 }, traits: ['storyteller'] };
  people['neuti'] = { ...people['neuti']!, skills: { lore: 1 }, traits: [] };
  delete people['neuti']!['advisor'];
  return v9;
}

const load = (v9: Rec) => deserialize(JSON.stringify({ format: SAVE_FORMAT, generation: 'monthly', saveVersion: 9, chapterId: 'ch1', savedAt: null, state: v9 }), ch1);

describe('세이브 v9 → v10 (이름 체계)', () => {
  it('옛 모양으로 되돌린 판을 불러오면 지금 판과 같다 (사람 id · 이름 있음 · 나이 · 어른 자리 · 문장 키 · 사건 id)', () => {
    const s = springGame('v10');
    playTurns(ch1, s, firstChoice, 8);
    const v9 = toV9(s);
    // 옛 모양이 맞는지: 옛 id와 옛 키
    expect(Object.keys(v9['people'] as Rec)).toContain('bawi');
    expect(JSON.stringify(v9)).toContain('advice.');
    expect(((v9['people'] as Record<string, Rec>)['seori']!['advisor'] as Rec)['seat']).toBe('elder');
    const r = load(v9);
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    expect(r.state.saveVersion).toBe(SAVE_VERSION);
    // 관계: v9 → v10이 비우고 v11 → v12가 자리마다 보통으로 채운다
    expect(Object.keys(r.state.bonds).sort()).toEqual(ch1.seats.map((x) => x.id).sort());
    // 이웃 · 과제 점은 이어서 v10 → v11 (S2-b)이 채운다. 점이 켜진 달(at)은 옮긴 때의 달이라 따로 본다
    // 마지막으로 오간 턴(contact)은 v18 → v19가 만난 이웃에 불러온 턴으로 채운다 (S2-e-1)
    const noContact = (ns: typeof s.neighbors) => Object.fromEntries(Object.entries(ns).map(([id, n]) => [id, { ...n, contact: undefined }]));
    expect(noContact(r.state.neighbors)).toEqual(noContact(s.neighbors));
    for (const n of Object.values(r.state.neighbors)) expect(n.contact).toBe(n.met ? r.state.turn : undefined);
    for (const [id, g] of Object.entries(s.goals)) expect({ ...r.state.goals[id]!, at: [] }).toEqual({ ...g, at: [] });
    expect({ ...r.state, goals: s.goals, bonds: s.bonds, neighbors: s.neighbors }).toEqual(s);
  });

  it('저장된 줄의 옛 사람 이름은 새 이름(핵심 인물) 또는 설명(이름 없는 사람)으로 바뀐다', () => {
    const s = springGame('v10-lines');
    const v9 = toV9(s);
    const reports = ((v9['work'] as Rec)['reports'] as Rec[])!;
    (reports[0]!['lines'] as Rec[]).push(
      { key: 'line.death', params: { name: { key: 'person.bawi' }, cause: { key: 'cause.hunt' } }, group: 'people' },
      { key: 'line.death', params: { name: { key: 'person.sol' }, cause: { key: 'cause.hunt' } }, group: 'people' },
      { key: 'line.ailing', params: { name: { key: 'person.seori' }, ailment: { key: 'ailment.cough' } }, group: 'people' },
      { key: 'line.ailing', params: { name: { key: 'person.maru' }, ailment: { key: 'ailment.cough' } }, group: 'people' },
    );
    (v9['cooldowns'] as Rec)['ikki_proposal'] = 9;
    (v9['flags'] as Rec)['ikki_idea_sled'] = 3;
    const r = load(v9);
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    const lines = r.state.work.reports[0]!.lines.slice(-4).map((l) => l.params!['name']);
    expect(lines).toEqual([
      { key: 'person.rokan' },
      { key: 'desc.age.young', params: { role: { key: 'desc.role.hunt' } } },
      { key: 'desc.rel.spouse_parent.f.f', params: { who: { key: 'desc.chief' } } },
      { key: 'desc.chief' },
    ]);
    expect(r.state.cooldowns['mora_proposal']).toBe(9);
    expect(r.state.flags['mora_idea_sled']).toBe(3);
    expect(r.state.people['kern']!.advisor).toEqual({ seat: 'elder', stance: 'cautious' });
    expect(r.state.people['asha']!.advisor!.seat).toBe('seed');
    expect(r.state.people['seori']!.advisor).toBeUndefined();
  });
});
