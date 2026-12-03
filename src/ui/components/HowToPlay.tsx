// 플레이 방법 (S2-c3): 시작 화면과 설정에 작은 단추, 누르면 짧은 설명 팝업 (닫기 · Esc · 바깥 누르기).
// 문장은 ko 리소스 ui.howto.* (화면 정보: 쉬운 말, 아라비아 숫자)

import { useEffect, useState } from 'react';
import { useT } from '../i18n';
import c from './chrome.module.css';

/** 설명 줄 수 (ui.howto.1 ~ ui.howto.N) */
export const HOWTO_LINES = 6;

export function HowToPlayDialog({ onClose }: { onClose: () => void }) {
  const tr = useT();
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return;
      e.preventDefault();
      e.stopPropagation();
      onClose();
    };
    window.addEventListener('keydown', onKey, true);
    return () => window.removeEventListener('keydown', onKey, true);
  }, [onClose]);
  return (
    <div className={c.howtoBack} onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
      <div className={c.howto} role="dialog" aria-modal="true" aria-labelledby="howto-title" data-howto>
        <h2 id="howto-title" className={c.howtoTitle}>
          {tr.t('ui.howto.title')}
        </h2>
        <ul className={c.howtoList}>
          {Array.from({ length: HOWTO_LINES }, (_, i) => (
            <li key={i}>{tr.t(`ui.howto.${i + 1}`)}</li>
          ))}
        </ul>
        <button type="button" className={c.howtoClose} onClick={onClose} autoFocus>
          {tr.t('ui.howto.close')}
        </button>
      </div>
    </div>
  );
}

/** 작은 단추 + 팝업 */
export function HowToPlayButton({ className }: { className?: string }) {
  const tr = useT();
  const [open, setOpen] = useState(false);
  return (
    <>
      <button type="button" className={className ?? c.howtoBtn} onClick={() => setOpen(true)} data-howto-open>
        {tr.t('ui.howto')}
      </button>
      {open && <HowToPlayDialog onClose={() => setOpen(false)} />}
    </>
  );
}
