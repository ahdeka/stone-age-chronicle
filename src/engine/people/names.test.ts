// 이름 체계 (2026-12-02, DESIGN.md §C6.1): 이름은 핵심 인물 10명만, 나머지는 관계 → 역할과 나이로 부른다.
// 설명 문장 · 조사 · 같은 설명 묶기("사냥꾼 둘") · 가르기("하나 · 또 다른")를 시험 문장으로 본다.

import { describe, expect, it } from 'vitest';
import { ch1, springGame } from '../../test/fixtures';
import { commonKo } from '../../data/common/ko';
import { ch1Ko } from '../../data/chapters/ch1/ko';
import { createTranslator, format } from '../../i18n';
import type { Label, Line, LineParamValue } from '../types';
import { describePerson, distinguish, groupLabel, personLabel, personTitled, pushPeopleLine } from './names';

const tr = createTranslator([commonKo, ch1Ko], { tribe: '잿빛강 사람들' });
const text = (l: LineParamValue) => (typeof l === 'object' ? tr.label(l) : String(l));
/** 시험 문장: 템플릿에 사람 말을 넣는다 */
const say = (tpl: string, params: Record<string, LineParamValue>) => format(tpl, Object.fromEntries(Object.entries(params).map(([k, v]) => [k, text(v)])));

describe('이름 있는 사람 (핵심 인물 10명)', () => {
  it('봄 시작 34명 중 이름은 10명, 나이 · 성별은 설정표대로', () => {
    const s = springGame('names');
    const named = Object.values(s.people).filter((p) => p.named !== undefined).sort((a, b) => a.named! - b.named!);
    expect(named.map((p) => tr.label(personLabel(ch1, s, p)))).toEqual(['족장', '로칸', '아샤', '모라', '케른', '티르', '루마', '제카', '에루', '바르']);
    const age = (id: string) => Math.floor((s.month - s.people[id]!.birthMonth) / 12);
    expect([age('asha'), age('mora'), age('kern'), age('tir'), age('ruma'), age('jeka'), age('eru'), age('bar')]).toEqual([35, 45, 68, 22, 19, 9, 27, 29]);
    expect(Object.keys(s.people)).toHaveLength(34);
  });

  it('이름표는 역할말 + 이름: "사냥꾼 로칸", "어른 케른", "아샤의 제자 루마"', () => {
    const s = springGame('names');
    expect(['rokan', 'asha', 'mora', 'kern', 'tir', 'ruma', 'jeka', 'eru', 'bar'].map((id) => tr.label(personTitled(ch1, s, s.people[id]!)))).toEqual([
      '사냥꾼 로칸',
      '씨앗지기 아샤',
      '손재주꾼 모라',
      '어른 케른',
      '사냥꾼 티르',
      '아샤의 제자 루마',
      '모라의 제자 제카',
      '약초꾼 에루',
      '사냥꾼 바르',
    ]);
  });
});

describe('이름 없는 사람의 설명 (대응표 (a))', () => {
  it('관계 → 역할과 나이 순서로', () => {
    const s = springGame('names');
    const d = (id: string) => tr.label(describePerson(ch1, s, s.people[id]!));
    expect({
      beodeul: d('beodeul'),
      seori: d('seori'),
      meoru: d('meoru'),
      neoreok: d('neoreok'),
      bora: d('bora'),
      garam: d('garam'),
      dallae: d('dallae'),
      yeoul: d('yeoul'),
      darae: d('darae'),
      sol: d('sol'),
      sandeul: d('sandeul'),
      eoksae: d('eoksae'),
      deunggeol: d('deunggeol'),
      dotori: d('dotori'),
      kong: d('kong'),
      saebyeok: d('saebyeok'),
      byeol: d('byeol'),
      bangul: d('bangul'),
      achim: d('achim'),
      daram: d('daram'),
      gureum: d('gureum'),
      jindal: d('jindal'),
      gaeam: d('gaeam'),
      noru: d('noru'),
    }).toEqual({
      beodeul: '족장의 아내',
      seori: '족장 아내의 어머니',
      meoru: '로칸의 아내',
      neoreok: '케른의 아들',
      bora: '케른의 며느리',
      garam: '제카의 아버지',
      dallae: '제카의 어머니',
      yeoul: '사냥꾼',
      darae: '사냥꾼',
      sol: '젊은 사냥꾼',
      sandeul: '채집꾼',
      eoksae: '늙은 채집꾼',
      deunggeol: '늙은 손재주꾼',
      dotori: '족장의 아들',
      kong: '족장의 딸',
      saebyeok: '로칸의 큰딸',
      byeol: '로칸의 아들',
      bangul: '로칸의 작은딸',
      achim: '케른의 손자',
      daram: '케른의 손녀',
      gureum: '에루의 딸',
      jindal: '제카의 여동생',
      gaeam: '아이',
      noru: '아이',
    });
  });

  it('조사는 설명의 끝 글자로: 아내는 · 큰딸은 · 큰딸로', () => {
    const s = springGame('names');
    const p = (id: string) => personLabel(ch1, s, s.people[id]!);
    expect(say('{name:은} 이미 {policy:을} 맡았다', { name: p('bora'), policy: '그물 엮기' })).toBe('케른의 며느리는 이미 그물 엮기를 맡았다');
    expect(say('{a:이} 기침을 시작했다. {b:으로} 불렸다', { a: p('beodeul'), b: p('saebyeok') })).toBe('족장의 아내가 기침을 시작했다. 로칸의 큰딸로 불렸다');
    expect(say('{a:와} {b:이} 강가로 갔다', { a: p('sol'), b: p('meoru') })).toBe('젊은 사냥꾼과 로칸의 아내가 강가로 갔다');
  });
});

describe('같은 설명이 겹칠 때 (2026-12-02 결정)', () => {
  const hunter: Label = { key: 'desc.role.hunt' };
  const child: Label = { key: 'desc.child' };
  const youngHunter: Label = { key: 'desc.age.young', params: { role: hunter } };

  it('같은 일을 겪은 같은 설명은 수로 묶는다 (이야기 문장: 우리말 수)', () => {
    expect(say('{who:이} 곰 굴에서 돌아오지 못했다.', { who: { key: 'desc.group', params: { who: hunter, n: 2 } } })).toBe('사냥꾼 둘이 곰 굴에서 돌아오지 못했다.');
    expect(say('{who:이} 밤새 기침했다.', { who: { key: 'desc.group', params: { who: child, n: 3 } } })).toBe('아이 셋이 밤새 기침했다.');
  });

  it('같은 단계 보고 안의 같은 설명 줄은 한 줄로: "젊은 사냥꾼 둘 — 숨을 거뒀다"', () => {
    const lines: Line[] = [];
    const death = (name: Label): Line => ({ key: 'line.death', params: { name, cause: { key: 'cause.hunt' } }, group: 'people' });
    pushPeopleLine(lines, death(youngHunter));
    pushPeopleLine(lines, death(youngHunter));
    pushPeopleLine(lines, death({ key: 'person.rokan' }));
    pushPeopleLine(lines, death({ key: 'person.rokan' })); // 핵심 인물은 묶지 않는다
    pushPeopleLine(lines, death(child));
    expect(lines.map((l) => tr.label({ key: l.key, params: l.params as Record<string, Label> }))).toEqual([
      '[죽음] 젊은 사냥꾼 둘 — 사냥',
      '[죽음] 로칸 — 사냥',
      '[죽음] 로칸 — 사냥',
      '[죽음] 아이 — 사냥',
    ]);
    // 화면 알림은 아라비아 숫자: "젊은 사냥꾼 2명 — 숨을 거뒀다"
    expect(tr.t('alert.death', { name: tr.label(groupLabel(youngHunter, 2)) })).toBe('젊은 사냥꾼 2명 — 숨을 거뒀다');
  });

  it('설명이 다르면 이어 쓴다', () => {
    expect(say('{a:와} {b:이} 얼음 구멍을 지켰다.', { a: youngHunter, b: { key: 'desc.rel.wife', params: { who: { key: 'person.rokan' } } } })).toBe(
      '젊은 사냥꾼과 로칸의 아내가 얼음 구멍을 지켰다.',
    );
  });

  it('같은 설명의 두 사람이 한 문장에서 서로 다른 일을 하면 "하나 · 또 다른"', () => {
    const params: Record<string, LineParamValue> = { actor_a: hunter, actor_b: hunter, actor_c: { key: 'person.tir' } };
    distinguish(params, [
      ['actor_a', 'yeoul'],
      ['actor_b', 'darae'],
      ['actor_c', 'tir'],
    ]);
    expect(say('{actor_a:이} 창을 들고 앞섰고, {actor_b:은} 불을 지켰다. {actor_c:은} 뒤를 맡았다.', params)).toBe(
      '사냥꾼 하나가 창을 들고 앞섰고, 또 다른 사냥꾼은 불을 지켰다. 티르는 뒤를 맡았다.',
    );
    // 같은 사람이 두 자리에 있으면 가르지 않는다
    const same: Record<string, LineParamValue> = { leader: hunter, actor_x: hunter };
    distinguish(same, [
      ['leader', 'yeoul'],
      ['actor_x', 'yeoul'],
    ]);
    expect(same).toEqual({ leader: hunter, actor_x: hunter });
  });

  it('자란 사람은 자라기 전 모습으로 부른다 ("아이 — 어른이 되었다")', () => {
    const s = springGame('names');
    const p = s.people['gaeam']!;
    p.birthMonth = s.month - 14 * 12; // 이번 달 14살 (어른)
    expect(tr.label(personLabel(ch1, s, p, s.month - 1))).toBe('아이');
    expect(tr.label(personLabel(ch1, s, p))).toBe('젊은이');
  });
});
