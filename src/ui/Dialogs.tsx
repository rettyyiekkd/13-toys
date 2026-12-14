import { useEffect, useRef, useState, type KeyboardEvent as ReactKeyEvent, type ReactNode } from 'react';
import { Footprints, Gamepad2, Hand, Keyboard, LampDesk, Mouse, Pause, PawPrint, Sparkles, Trophy, X } from 'lucide-react';
import { clock, ITEMS, pad, type RecordEntry } from '../game/data';

const COUNT = ITEMS.length;

export function Modal({ label, children, close, className = '' }: { label: string; children: ReactNode; close?: () => void; className?: string }) {
  const panel = useRef<HTMLElement>(null);
  useEffect(() => {
    const before = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    const el = panel.current;
    el?.focus({ preventScroll: true });
    return () => { if (before?.isConnected) before.focus({ preventScroll: true }); };
  }, []);

  function trap(event: ReactKeyEvent<HTMLElement>) {
    if (event.key !== 'Tab' || !panel.current) return;
    const buttons = Array.from(panel.current.querySelectorAll<HTMLElement>('button:not([disabled]), [href], [tabindex="0"]'));
    if (buttons.length === 0) return;
    const at = buttons.indexOf(document.activeElement as HTMLElement);
    if (at === -1 || (!event.shiftKey && at === buttons.length - 1) || (event.shiftKey && at === 0)) {
      event.preventDefault();
      buttons[event.shiftKey ? buttons.length - 1 : 0].focus();
    }
  }

  return (
    <div className={`modal-veil ${className}`} onPointerDown={(event) => { if (event.target === event.currentTarget) close?.(); }}>
      <section className="modal-panel" ref={panel} role="dialog" aria-modal="true" aria-label={label} tabIndex={-1} onKeyDown={trap}>
        {close && <button type="button" className="icon-button modal-close" onClick={close} aria-label="Закрыть"><X size={20} /></button>}
        {children}
      </section>
    </div>
  );
}

export function Controls({ touch }: { touch: boolean }) {
  const [showTouch, setShowTouch] = useState(touch);
  return (
    <>
      <div className="modal-kicker"><Gamepad2 size={16} /> ПАМЯТКА ИГРОКА</div>
      <h2>Управление</h2>
      <p className="modal-copy">Найди все 13 игрушек до полуночи. Затем войди в подъезд 02 и укрась ёлку.</p>
      <div className="control-tabs" role="group" aria-label="Тип управления">
        <button type="button" aria-pressed={!showTouch} onClick={() => setShowTouch(false)}><Keyboard size={16} /> Клавиатура</button>
        <button type="button" aria-pressed={showTouch} onClick={() => setShowTouch(true)}><Hand size={15} /> Сенсор</button>
      </div>
      {showTouch ? <dl className="control-list">
        <div><dt>Движение</dt><dd>Левый стик</dd></div>
        <div><dt>Осмотреться</dt><dd>Свайп по двору</dd></div>
        <div><dt>Подобрать / повесить</dt><dd><Hand size={16} /> Действие</dd></div>
        <div><dt>Погладить котёнка</dt><dd><PawPrint size={17} /> Лапка</dd></div>
        <div><dt>Фонарь / пауза</dt><dd><LampDesk size={16} /> <Pause size={16} /></dd></div>
      </dl> : <dl className="control-list">
        <div><dt>Движение / бег</dt><dd><kbd>WASD</kbd><kbd>SHIFT</kbd></dd></div>
        <div><dt>Осмотреться</dt><dd><Mouse size={16} /> Мышь <kbd>← →</kbd></dd></div>
        <div><dt>Подобрать / повесить</dt><dd><kbd>E</kbd></dd></div>
        <div><dt>Погладить котёнка</dt><dd><kbd>F</kbd></dd></div>
        <div><dt>Фонарь / пауза</dt><dd><kbd>L</kbd><kbd>ESC</kbd></dd></div>
      </dl>}
      <div className="modal-note"><PawPrint size={17} /><p>Снежок знает двор. Но его догадки не всегда верны.</p></div>
    </>
  );
}

export function Records({ records }: { records: RecordEntry[] }) {
  return (
    <>
      <div className="modal-kicker"><Trophy size={16} /> ТАБЛИЦА РЕКОРДОВ</div>
      <h2>Следы на снегу</h2>
      <p className="modal-copy">Лучшие вылазки в этот двор. Счёт сохраняется в браузере.</p>
      {records.length === 0 ? <div className="empty-records"><Footprints size={32} /><p>Здесь пока нет следов.</p><span>Заверши первую вылазку, чтобы оставить свой результат.</span></div> : (
        <div className="records-wrap"><table className="records-table">
          <thead><tr><th scope="col">МЕСТО</th><th scope="col">СЧЁТ</th><th scope="col">ИГРУШКИ</th><th scope="col">ВРЕМЯ</th></tr></thead>
          <tbody>{records.map((record, index) => <tr key={record.id}><td><span>{pad(index + 1)}</span>{record.won && <Sparkles size={13} aria-label="Ёлка наряжена" />}</td><td>{pad(record.score, 4)}</td><td>{pad(record.collected)} / {COUNT}</td><td>{clock(record.elapsed)}</td></tr>)}</tbody>
        </table></div>
      )}
      <div className="modal-note"><Sparkles size={16} /><p>Гирлянды приносят больше очков. За наряженную ёлку и оставшееся время начисляется бонус.</p></div>
    </>
  );
}