// npm run validate:content — 모든 장의 콘텐츠를 검사한다. 오류가 있으면 종료 코드 1.

import { chapters, commonStrings } from '../src/data/registry';
import { SCENE_IDS } from '../src/assets/sceneIds';
import { laterNeighbors, onceScheduledMany, trialContent, unusedBondTags, validate } from './lib/validate';

let errors = 0;
let warns = 0;
for (const [id, entry] of Object.entries(chapters)) {
  const issues = validate(entry.definition, { ...commonStrings.ko, ...entry.strings.ko }, SCENE_IDS);
  for (const i of issues) {
    console.log(`${i.level === 'error' ? 'ERROR' : 'warn '} [${id}] ${i.where}: ${i.msg}`);
    if (i.level === 'error') errors++;
    else warns++;
  }
  // 정보: S4a에서 바꿀 시험용 콘텐츠 (오류 · 경고 수에 넣지 않는다)
  const trials = trialContent(entry.definition);
  if (trials.length > 0) {
    console.log(`\n정보 [${id}] S4a · S4b에서 바꿀 시험용 콘텐츠 ${trials.length}개:`);
    for (const t of trials) console.log(`  info  ${t.kind}.${t.id}: ${t.note}`);
  }
  // 정보: 이웃 사건을 나중 단계에 넣을 이웃 (다시 찾아오는 사건 검사를 하지 않음)
  const later = laterNeighbors(entry.definition);
  if (later.length > 0) {
    console.log(`
정보 [${id}] 이웃 사건을 나중에 넣을 이웃 ${later.length}개:`);
    for (const n of later) console.log(`  info  neighbor.${n.id}: ${n.note}`);
  }
  // 정보: 여러 곳에서 예약하는 once 사건 (엔진이 겹쳐 넣지 않는다)
  const many = onceScheduledMany(entry.definition);
  if (many.length > 0) {
    console.log(`
정보 [${id}] 여러 곳에서 예약하는 한 번뿐인 사건 ${many.length}개 (이미 일어났거나 기다리는 중이면 엔진이 다시 넣지 않음):`);
    for (const m of many) console.log(`  info  event.${m.id}: ${m.count}곳`);
  }
  // 정보: 쓰는 곳이 없는 관계 태그 (좋아함 · 싫어함에만 있고 아직 어떤 선택에도 붙지 않음)
  const tags = unusedBondTags(entry.definition);
  if (tags.length > 0) {
    console.log(`
정보 [${id}] 태그만 정의, 아직 쓰는 곳 없음 ${tags.length}개:`);
    for (const t of tags) console.log(`  info  tag.${t.id}: ${t.note}`);
  }
}
console.log(`\n검증 끝: 오류 ${errors}, 경고 ${warns}`);
process.exit(errors > 0 ? 1 : 0);
