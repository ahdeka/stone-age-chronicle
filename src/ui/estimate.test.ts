// 예상 수확 글 (S3-C-1-2): 반올림한 뒤 폭의 양끝이 같으면 하나로 쓴다
import { describe, expect, it } from 'vitest';
import { chapters, commonStrings } from '../data/registry';
import { createTranslator } from '../i18n';
import { harvestText } from './components/Decision';

const tr = createTranslator([commonStrings.ko, chapters['ch1']!.strings.ko], { tribe: '잿빛강 사람들' });

describe('예상 수확 글', () => {
  it('사냥 폭: 반올림한 양끝이 다르면 범위, 같으면 하나 (700~700kg 없음)', () => {
    expect(harvestText(tr, [400, 600], 1000, true)).toBe('예상 수확 약 400~600kg · 모자람 −400~−600kg');
    // 690 · 710은 50kg 단위로 둘 다 700
    expect(harvestText(tr, [690, 710], 800, true)).toBe('예상 수확 약 700kg · 모자람 −100kg');
    expect(harvestText(tr, [700, 700, 700, 700], 500, true)).toBe('예상 수확 약 700kg · 남음 +200kg');
  });

  it('남음 · 모자람 폭도 반올림한 뒤 같으면 하나, 걸치면 모자람에서 남음까지', () => {
    expect(harvestText(tr, [880, 1240], 1000, true)).toBe('예상 수확 약 900~1250kg · 모자람 −100 ~ 남음 +250kg');
    expect(harvestText(tr, [1010, 1020], 1000, true)).toBe('예상 수확 약 1000kg · 남음 +0kg');
    expect(harvestText(tr, [1100, 1400], 1000, true)).toBe('예상 수확 약 1100~1400kg · 남음 +100~+400kg');
  });

  it('사냥이 아니면 평균 하나 (10kg 단위)', () => {
    expect(harvestText(tr, [1000, 1100], 900, false)).toBe('예상 수확 약 1050kg · 남음 +150kg');
    expect(harvestText(tr, [600, 600], 860, false)).toBe('예상 수확 약 600kg · 모자람 −260kg');
  });

  it('화면에 범위 글이 같은 두 수로 나오지 않는다', () => {
    for (const xs of [[649, 651], [0, 20], [1475, 1524]]) expect(harvestText(tr, xs, 300, true)).not.toMatch(/(\d+)~\1kg/);
  });
});
