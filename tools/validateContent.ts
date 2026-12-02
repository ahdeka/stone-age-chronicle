// npm run validate:content — 모든 장의 콘텐츠를 검사한다. 오류가 있으면 종료 코드 1.

import { chapters, commonStrings } from '../src/data/registry';
import { SCENE_IDS } from '../src/assets/sceneIds';
import { trialContent, validate } from './lib/validate';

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
    console.log(`\n정보 [${id}] S4a에서 바꿀 시험용 콘텐츠 ${trials.length}개:`);
    for (const t of trials) console.log(`  info  ${t.kind}.${t.id}: ${t.note}`);
  }
}
console.log(`\n검증 끝: 오류 ${errors}, 경고 ${warns}`);
process.exit(errors > 0 ? 1 : 0);
