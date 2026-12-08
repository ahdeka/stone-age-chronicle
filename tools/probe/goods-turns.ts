// 세이브의 명령 기록을 다시 넣으며 턴마다 정산 단계에서 물자(가죽 · 버드나무 껍질 …)의 변화를 찍는다 (장부 겹침 재현용, 2026-12-08)
// 실행: npx tsx tools/probe/goods-turns.ts docs/playtest/s3b-play-y5winter.json
import { readFileSync } from 'node:fs';
import { getChapter } from '../../src/data/registry';
import { applyCommand, createGame, deserialize } from '../../src/engine';

const file = process.argv[2] ?? 'docs/playtest/s3b-play-y5winter.json';
const loaded = deserialize(readFileSync(file, 'utf8'), (id) => getChapter(id)?.definition);
if (!loaded.ok) throw new Error(loaded.error);
const saved = loaded.state;
const def = getChapter(saved.chapterId)!.definition;
const s = createGame(def, { seed: saved.seed, presetId: saved.presetId, tribeName: saved.tribeName });
let seen = -1;
let prev = { ...s.stores.goods };
const report = () => {
  if (s.step !== 'settlement' || seen === s.turn) return;
  seen = s.turn;
  const now = s.stores.goods;
  const ids = [...new Set([...Object.keys(prev), ...Object.keys(now)])];
  const ch = ids.filter((g) => (now[g] ?? 0) !== (prev[g] ?? 0)).map((g) => `${g} ${prev[g] ?? 0}→${now[g] ?? 0}`);
  console.log(`턴 ${s.turn} (달 ${s.month})`, ch.join(' · ') || '-');
  prev = { ...now };
};
for (const cmd of saved.commands.list) {
  report();
  const err = applyCommand(def, s, cmd);
  if (err) throw new Error(`${err} ${JSON.stringify(cmd)}`);
}
report();
