// 공통 상단 띠 (B안, S3-B-a): 높이 약 54. 예전 지표 바(StatusBar)를 대신한다.
// 왼쪽: 문장 + 부족 이름 + 시대 · 사회 규모 | 자원(아이콘 + 값): 사람(일손) · 식량(며칠 먼저, kg 작게) · 장작(한겨울 기준 며칠) · 가죽 · 결속(말)
// | 탭(상황 · 사람들 · 기록 · 발전 나무 — 사람들 · 기록은 상황 화면이 tab으로 넘길 때만, S3-B-c-1) | 오른쪽: 날짜 + 날씨 · 남은 계절 · 계절 바퀴 · 설정.
// - live: 지금 값 (상황 화면)
// - start: 턴 초 기준으로 고정 (진행 화면, 순마다 갱신하지 않는다). 가죽은 턴 초 값이 없어 보이지 않는다
// - result: 결과 화면. 새 값 옆에 턴 초 대비 증감
// 식량 · 장작 칸은 지금 값을 보는 화면(live)에서 누르면 이번 턴 쓰는 양 · 지금 저장분이 펼쳐진다 (S3-B-c-2).
// 관계 수치 · 단계 이름은 쓰지 않는다. 결속은 정수 대신 말(단단함 · 보통 · 흔들림 · 무너짐).

import { useEffect, useState, type ReactNode } from 'react';
import { cohesionBand, coldestMonthFirewood, monthDef, monthStartOf, seasonsLeft, techView, totalKg, type ChapterDefinition, type GameState, type MonthStart } from '../../engine';
import { turnUseText } from '../components/Decision';
import { SettingsMenu } from '../components/SettingsMenu';
import { dateText, tribeDisplayName, weatherSummary } from '../format';
import { useT } from '../i18n';
import { useTree } from '../tree';
import { Diamond, ResValue, SeasonWheel, Tabs } from './parts';
import { FaceIcon } from './icons';
import t from './topband.module.css';

export type BandMode = 'live' | 'start' | 'result';

interface Props {
  def: ChapterDefinition;
  state: GameState;
  mode: BandMode;
  /** 탭 자리에 대신 넣을 것 (결과 화면의 단계 표시, f 단계까지) */
  children?: ReactNode;
  /** 발전 나무 판이 열려 있다 (탭 "발전 나무"가 고른 것) */
  treeOn?: boolean;
  /** 상황 화면의 탭 (사람들 · 기록). 주면 탭 둘이 더 생긴다 */
  tab?: { active: string; onPick: (id: string) => void };
}

const num = (n: number) => Math.round(n).toLocaleString('ko-KR');

function Delta({ d }: { d: number }) {
  const r = Math.round(d);
  if (r === 0) return null;
  return (
    <span className={r > 0 ? t.up : t.down}>
      {r > 0 ? '+' : '−'}
      {num(Math.abs(r))}
    </span>
  );
}

/** 한겨울 하루에 태우는 양으로 센 장작 며칠치 (계절과 상관없이 같은 잣대, 계획 §2 · 원칙 6) */
export function firewoodWinterDays(def: ChapterDefinition, state: GameState, kg: number): number | undefined {
  const perDay = coldestMonthFirewood(def, state) / 30;
  return perDay > 0 ? Math.floor(kg / perDay) : undefined;
}

export function TopBand({ def, state, mode, children, treeOn = false, tab }: Props) {
  const tr = useT();
  const tree = useTree();
  const now = monthStartOf(def, state);
  const start = state.work.start;
  const v: MonthStart = mode === 'start' ? start : now;
  const ui = def.balance.ui;
  const delta = mode === 'result';
  const season = monthDef(def, state).season;
  const foodWarn = v.foodDays < ui.foodWarnDays;
  const woodDays = firewoodWinterDays(def, state, v.firewood);
  const woodWarn = woodDays !== undefined && woodDays < ui.firewoodWarnDays && (season === 'winter' || season === 'autumn');
  const band = cohesionBand(def, v.cohesion);
  const cohWarn = band === 'shaky' || band === 'broken';
  const ailing = v.sick + v.injured;
  const left = seasonsLeft(def, state);
  const cells = techView(def, state);
  // 식량 · 장작 펼침: 이번 턴 쓰는 양 · 지금 저장분 (예전 상황 화면 칩, S1-e). 지금 값을 보는 화면에서만
  const useLines =
    mode === 'live' && state.step !== 'ended'
      ? [turnUseText(tr, def, state), tr.t('ui.use.stores', { kg: Math.round(totalKg(state.stores.food)), days: Math.floor(now.foodDays), wood: Math.round(state.stores.firewood) })]
      : undefined;
  const tabs = [
    { id: 'situation', label: tr.t('ui.tab.situation') },
    ...(tab ? [{ id: 'people', label: tr.t('ui.tab.people') }, { id: 'record', label: tr.t('ui.tab.record') }] : []),
    { id: 'tree', label: tr.t('ui.tab.tree'), extra: tr.t('ui.tree.count', { done: cells.done, total: cells.total }), title: tr.t('ui.tree.keys') },
  ];

  return (
    <header className={t.band} data-band={mode}>
      <div className={t.brand}>
        <Diamond size={36} state="open" tone="accent">
          <FaceIcon name="flame" size={15} />
        </Diamond>
        <div className={t.brandText}>
          <span className={t.tribe}>{tribeDisplayName(tr, def, state)}</span>
          <span className={t.era}>{tr.has(`ui.band.era.${def.id}`) ? tr.t(`ui.band.era.${def.id}`) : ''}</span>
        </div>
      </div>
      <span className={t.rule} aria-hidden="true" />
      <div className={t.res}>
        <ResValue
          icon="people"
          label={tr.t('ui.band.people')}
          value={tr.t('ui.top.people', { n: v.population })}
          small={ailing > 0 ? tr.t('ui.band.workersAiling', { n: v.workers, sick: ailing }) : tr.t('ui.band.workers', { n: v.workers })}
          delta={delta ? <Delta d={now.population - start.population} /> : undefined}
        />
        <Pop lines={useLines} id="food">
          <ResValue
            icon="food"
            label={tr.t('ui.band.food')}
            value={tr.t('ui.top.foodDays', { days: v.foodDays })}
            small={tr.t('ui.band.kg', { kg: num(v.food) })}
            warn={foodWarn}
            delta={delta ? <Delta d={now.food - start.food} /> : undefined}
          />
        </Pop>
        <Pop lines={useLines && [...useLines, tr.t('ui.band.firewood.rule')]} id="firewood">
          <ResValue
            icon="firewood"
            label={tr.t('ui.band.firewood')}
            value={woodDays !== undefined ? tr.t('ui.top.firewoodDays', { days: woodDays }) : tr.t('ui.band.kg', { kg: num(v.firewood) })}
            small={woodDays !== undefined ? tr.t('ui.band.kg', { kg: num(v.firewood) }) : undefined}
            warn={woodWarn}
            title={tr.t('ui.band.firewood.rule')}
            delta={delta ? <Delta d={now.firewood - start.firewood} /> : undefined}
          />
        </Pop>
        {mode !== 'start' && <ResValue icon="hide" label={tr.t('ui.band.hides')} value={tr.t('ui.band.hideN', { n: state.stores.goods['hide'] ?? 0 })} />}
        <ResValue icon="cohesion" label={tr.t('ui.band.cohesion')} value={tr.t(`cohesion.${band}`)} warn={cohWarn} />
        {mode === 'start' && <span className={t.basis}>{tr.t(state.work.turn.kind === 'season' ? 'ui.status.basis.season' : 'ui.status.basis')}</span>}
      </div>
      <div className={t.mid}>
        {children ??
          (tree && (
            <Tabs
              label={tr.t('ui.band.tabs')}
              items={tabs}
              active={treeOn ? 'tree' : (tab?.active ?? 'situation')}
              onPick={(id) => {
                if (id === 'tree') {
                  if (!treeOn) tree.open(undefined, state.step === 'policy');
                  return;
                }
                tree.close();
                tab?.onPick(id);
              }}
            />
          ))}
      </div>
      <div className={t.when}>
        <div className={t.whenText}>
          <span className={t.date}>{dateText(tr, def, state)}</span>
          <span className={`${t.left} ${left <= 1 ? t.leftLast : ''}`} data-seasons-left={left}>
            {left <= 1 ? tr.t('ui.band.left.last') : tr.t('ui.band.left', { n: left })} · {weatherSummary(tr, state)}
          </span>
        </div>
        <SeasonWheel season={season} />
        <SettingsMenu state={state} />
      </div>
    </header>
  );
}

/** 띠의 자원 칸 펼침: 누르면(Enter · Space) 작은 판에 계산 줄. Esc · 밖을 누르면 닫힌다. lines가 없으면 그냥 칸 */
function Pop({ id, lines, children }: { id: string; lines?: string[] | false; children: ReactNode }) {
  const [open, setOpen] = useState(false);
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && setOpen(false);
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open]);
  if (!lines) return <>{children}</>;
  const popId = `band-pop-${id}`;
  return (
    <span className={t.pop} onBlur={(e) => !e.currentTarget.contains(e.relatedTarget as Node | null) && setOpen(false)}>
      <button type="button" className={t.popBtn} aria-expanded={open} aria-controls={popId} onClick={() => setOpen((x) => !x)} data-band-pop={id}>
        {children}
      </button>
      {open && (
        <span id={popId} className={t.popBody} role="note">
          {lines.map((l) => (
            <span key={l}>{l}</span>
          ))}
        </span>
      )}
    </span>
  );
}
