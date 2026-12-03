// 마을 일 카드의 효과 한 줄 (S1-c): 엔진 villageEffects의 구조를 화면 글로. 실제 효과만 쓴다 ("아무것도 하지 않음" 대비 kg 없음).
// 예: "3명 · 장작 +300kg", "배급 80% · 소비 −20% · 결속 −2 단계마다", "3명 · 연구 무리 3 → 6", "마을 수확 +10%"

import type { VillageEffect } from '../engine';
import type { Translator } from '../i18n';

const MINUS = '−';
/** 부호 붙인 수: +300, −50 */
export const signed = (n: number) => (n < 0 ? `${MINUS}${Math.abs(n)}` : `+${n}`);

function statText(tr: Translator, stat: string, pct: number): string | undefined {
  const v = `${signed(pct)}%`;
  if (stat === 'yield.wood') return tr.t('ui.village.stat.wood', { v });
  if (stat.startsWith('yield.')) return tr.t('ui.village.stat.yield', { v });
  if (tr.has(`ui.village.stat.${stat}`)) return tr.t(`ui.village.stat.${stat}`, { v });
  return undefined;
}

export function villageEffectParts(tr: Translator, effects: readonly VillageEffect[], kind: 'month' | 'season'): string[] {
  const out: string[] = [];
  for (const e of effects) {
    switch (e.k) {
      case 'crew':
        out.push(tr.t('ui.plan.crewN', { n: e.n }));
        break;
      case 'boost':
        out.push(tr.t('ui.village.boost', { from: e.from, to: e.to }));
        break;
      case 'ration':
        out.push(tr.t(`ui.village.ration.${e.per}`, { pct: e.pct, save: e.save, c: signed(Math.round(e.cohesion)) }));
        break;
      case 'stat': {
        const t = statText(tr, e.stat, e.pct);
        if (t) out.push(t);
        break;
      }
      case 'firewood':
        out.push(tr.t('ui.village.firewood', { v: signed(e.kg) }));
        break;
      case 'food':
        out.push(tr.t('ui.village.food', { v: signed(e.kg) }));
        break;
      case 'goods':
        out.push(tr.t('ui.village.goods', { name: tr.t(`res.${e.id}`), v: signed(e.n) }));
        break;
      case 'cohesion':
        out.push(e.full ? tr.t('ui.village.cohesion.full') : tr.t('ui.village.cohesion', { v: signed(Math.round(e.delta)) }));
        break;
      case 'heal':
        out.push(tr.t(`ui.village.heal.${kind}`, { n: e.n }));
        break;
      case 'facility':
        out.push(tr.t('ui.village.facility', { name: tr.t(`facility.${e.id}`) }));
        break;
      case 'build':
        out.push(tr.t('ui.village.build', { name: tr.t(`facility.${e.facility}`), done: e.done, months: e.months }));
        break;
      case 'knowledge':
        out.push(tr.t('ui.village.knowledge', { name: tr.t(`knowledge.${e.id}`) }));
        break;
    }
  }
  return out;
}

export function villageEffectText(tr: Translator, effects: readonly VillageEffect[], kind: 'month' | 'season'): string {
  return villageEffectParts(tr, effects, kind).join(' · ');
}
