// 발전 나무 탭을 여는 길 (S3-B-g-1): 상단 띠의 탭 "발전 나무", 명령판 연구 칸 · 정산판 연구 줄의 "발전 나무에서 보기", T 키.
// 탭은 화면 전체를 덮지만 아래 화면은 그대로 남는다(명령판에서 고른 것 · 진행 위치).

import { createContext, useContext } from 'react';

export interface TreeApi {
  /** 탭을 연다. focus = 처음 볼 칸 */
  open: (focus?: string) => void;
  close: () => void;
  isOpen: boolean;
}

export const TreeContext = createContext<TreeApi | null>(null);

/** 판을 여는 길 (게임 화면 밖, 예: 시험의 단독 그리기에서는 null) */
export const useTree = () => useContext(TreeContext);
