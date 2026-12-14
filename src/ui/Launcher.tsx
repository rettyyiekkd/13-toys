import type { CSSProperties } from 'react';
import { CornerDownLeft, Gamepad2, Keyboard, Play, Trophy, Volume2, VolumeX } from 'lucide-react';

export type Overlay = 'controls' | 'records' | 'graphics';

export function SnowMark({ size = 20 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="currentColor" shapeRendering="crispEdges" aria-hidden="true">
      <path d="M11 1h2v22h-2zM1 11h22v2H1zM7 3h2v2H7zM9 5h2v2H9zM15 3h2v2h-2zM13 5h2v2h-2zM7 19h2v2H7zM9 17h2v2H9zM15 19h2v2h-2zM13 17h2v2h-2zM3 7h2v2H3zM5 9h2v2H5zM3 15h2v2H3zM5 13h2v2H5zM19 7h2v2h-2zM17 9h2v2h-2zM19 15h2v2h-2zM17 13h2v2h-2z" />
      <path d="M9 9h6v6H9z" />
    </svg>
  );
}

const flakes = Array.from({ length: 27 }, (_, index) => ({
  x: (index * 23.73 + 8) % 100,
  y: (index * 17.43 + 9) % 97,
  size: index % 8 === 0 ? 4 : index % 3 === 0 ? 3 : 2,
  time: 8 + (index * 1.79) % 10,
  delay: -((index * 3.71) % 18),
  opacity: index % 7 === 0 ? 0.56 : 0.18 + ((index * 0.034) % 0.29),
}));

function SnowDrift() {
  return <div className="snow-drift" aria-hidden="true">{flakes.map((flake, index) => (
    <i className="menu-flake" key={index} style={{ '--x': `${flake.x}%`, '--y': `${flake.y}%`, '--size': `${flake.size}px`, '--time': `${flake.time}s`, '--delay': `${flake.delay}s`, '--flake-opacity': flake.opacity } as CSSProperties} />
  ))}</div>;
}

export function SoundButton({ muted, onClick }: { muted: boolean; onClick: () => void }) {
  return <button type="button" className="icon-button sound-button" title={muted ? 'Включить звук' : 'Выключить звук'} aria-label={muted ? 'Включить звук' : 'Выключить звук'} aria-pressed={!muted} onClick={onClick}>{muted ? <VolumeX size={18} /> : <Volume2 size={18} />}</button>;
}

export function Launcher({ onStart, onOpen, muted, onSound }: { onStart: () => void; onOpen: (overlay: Overlay) => void; muted: boolean; onSound: () => void }) {
  return (
    <div className="launcher">
      <div className="key-art" aria-hidden="true" />
      <div className="art-shade" aria-hidden="true" />
      <SnowDrift />
      <div className="analog-lines" aria-hidden="true" />
      <header className="top-rail">
        <div className="wordmark" aria-hidden="true"><span className="wordmark-mark"><SnowMark size={19} /></span><span>ТИХИЙ ДВОР</span></div>
        <div className="header-actions">
          <button type="button" className="nav-button" onClick={() => onOpen('records')}><Trophy size={16} /><span>РЕКОРДЫ</span></button>
          <SoundButton muted={muted} onClick={onSound} />
        </div>
      </header>

      <section className="title-content" aria-label="Тихий двор">
        <div className="hero-copy">
          <p className="hero-kicker"><span />ЗИМНИЙ ХОРРОР ОТ ПЕРВОГО ЛИЦА</p>
          <h1 className="hero-title"><span>ТИХИЙ</span><span>ДВОР</span></h1>
          <p className="hero-description">До полуночи собери 13 ёлочных игрушек. Белый котёнок знает, где искать. Наверное.</p>
          <div className="hero-actions">
            <button type="button" className="primary-button start-button" onClick={onStart}><Play className="filled-play" size={17} /><span>ВЫЙТИ ВО ДВОР</span><CornerDownLeft className="enter-glyph" size={16} aria-hidden="true" /></button>
            <button type="button" className="control-link" onClick={() => onOpen('controls')}><Keyboard size={18} /><span>УПРАВЛЕНИЕ</span></button>
          </div>
        </div>
      </section>

      <footer className="bottom-rail">
        <div className="quick-keys" aria-label="Быстрые клавиши">
          <span><kbd>WASD</kbd> ДВИЖЕНИЕ</span>
          <span><kbd>E</kbd> ВЗАИМОДЕЙСТВИЕ</span>
          <span><kbd>F</kbd> ПОГЛАДИТЬ КОТА</span>
        </div>
        <div className="touch-legend"><Gamepad2 size={15} /> СЕНСОРНОЕ УПРАВЛЕНИЕ</div>
        <span className="yard-status"><i />ДВОР СПИТ</span>
      </footer>
    </div>
  );
}