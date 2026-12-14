import { useRef, useState, type CSSProperties, type PointerEvent as ReactPointerEvent } from 'react';
import { ArrowUp, Hand, LampDesk, MapPin, Pause, PawPrint, Sparkles, Timer } from 'lucide-react';
import { clock, ITEMS, pad, type GameView, type Ornament } from '../game/data';
import type { YardGame } from '../game/engine';
import { SnowMark, SoundButton } from './Launcher';

export type Hint = { text: string; pet: boolean; serial: number };
export type Reward = { item: Ornament; points: number; serial: number };
const COUNT = ITEMS.length;

function CatPortrait() {
  return (
    <svg className="cat-portrait" width="43" height="43" viewBox="0 0 26 26" shapeRendering="crispEdges" aria-hidden="true">
      <path fill="#252c43" d="M0 0h26v26H0z" />
      <path fill="#8995b4" d="M4 4h2v1h2v2h2v1h6V7h2V5h2V4h2v11h1v5h-2v2h-3v1H8v-1H5v-2H3v-5h1z" />
      <path fill="#e3e6f6" d="M5 6h2v2h2v2h8V8h2V6h2v10h1v3h-2v2h-4v1h-6v-1H6v-2H4v-3h1z" />
      <path fill="#c493ad" d="M6 8h1v1h1v3H6zm13 0h1v4h-2V9h1z" />
      <path fill="#aab7df" d="M6 13h5v1H6zm9 0h5v1h-5zM4 17h4v1H4zm14 0h4v1h-4zM8 21h3v1H8zm7 0h3v1h-3z" />
      <path fill="#29334d" d="M7 14h4v3H7zm8 0h4v3h-4z" />
      <path fill="#a8f1e5" d="M7 14h2v2H7zm8 0h2v2h-2z" />
      <path fill="#b56d90" d="M12 17h2v1h-2z" />
      <path fill="#697494" d="M12 18h2v1h-2zm-1 1h1v1h-1zm3 0h1v1h-1z" />
    </svg>
  );
}

function Joystick({ onMove }: { onMove: (x: number, y: number) => void }) {
  const [offset, setOffset] = useState([0, 0]);
  const pointer = useRef<number | null>(null);
  const center = useRef([0, 0]);

  function move(event: ReactPointerEvent<HTMLDivElement>) {
    if (pointer.current !== event.pointerId) return;
    const x = event.clientX - center.current[0];
    const y = event.clientY - center.current[1];
    const size = event.currentTarget.clientWidth * 0.315;
    const factor = Math.max(1, Math.hypot(x, y) / size);
    setOffset([x / factor, y / factor]);
    onMove(x / factor / size, -y / factor / size);
  }

  function release(event: ReactPointerEvent<HTMLDivElement>) {
    if (pointer.current !== event.pointerId) return;
    pointer.current = null;
    setOffset([0, 0]);
    onMove(0, 0);
  }

  return <div className="joystick" aria-label="Виртуальный стик движения" onPointerDown={(event) => {
    if (pointer.current !== null) return;
    const rect = event.currentTarget.getBoundingClientRect();
    center.current = [rect.left + rect.width / 2, rect.top + rect.height / 2];
    pointer.current = event.pointerId;
    event.currentTarget.setPointerCapture(event.pointerId);
    move(event);
  }} onPointerMove={move} onPointerUp={release} onPointerCancel={release} onLostPointerCapture={release}>
    <span className="joystick-tick tick-top" /><span className="joystick-tick tick-right" /><span className="joystick-tick tick-bottom" /><span className="joystick-tick tick-left" />
    <span className="joystick-thumb" style={{ transform: `translate(${offset[0]}px,${offset[1]}px)` }}><span /></span>
  </div>;
}

type HUDProps = { view: GameView; hint: Hint | null; reward: Reward | null; flash: number; door: number; touch: boolean; muted: boolean; engine: YardGame | null; onPause: () => void; onSound: () => void };

export function GameHUD({ view, hint, reward, flash, door, touch, muted, engine, onPause, onSound }: HUDProps) {
  const { indoors, collected, hung, score, remaining, prompt, place, bearing, lantern } = view;
  const count = indoors ? hung : collected;
  return (
    <div className="hud" data-touch={touch}>
      {flash > 0 && <div key={`flash-${flash}`} className="pickup-flash" aria-hidden="true" />}
      {door > 0 && <div key={`door-${door}`} className="door-flash" aria-hidden="true" />}
      {remaining <= 30 && !indoors && <div className="cold-edge" aria-hidden="true" />}
      <header className="game-top">
        <div className="game-progress" aria-label={`${indoors ? 'На ёлке' : 'Игрушки'}: ${count} из ${COUNT}`}>
          <span className="counter-icon"><SnowMark size={21} /></span>
          <div className="counter-readout"><span className="hud-label">{indoors ? 'НА ЁЛКЕ' : 'ИГРУШКИ'}</span><span className="hud-value">{pad(count)} <small>/ {COUNT}</small></span></div>
          <div aria-hidden="true" className="game-segments">{ITEMS.map((item, i) => <i key={item.name} data-lit={i < count} />)}</div>
        </div>
        <div className="game-place"><MapPin size={13} />{place}</div>
        <div className="game-tools">
          <div className="score-readout"><span className="hud-label">СЧЁТ</span><span className="hud-value">{pad(score, 4)}</span></div>
          <div className="clock-readout" data-low={remaining <= 30 && !indoors}><span className="hud-label"><Timer size={12} />{indoors ? 'В ТЕПЛЕ' : 'ДО ПОЛУНОЧИ'}</span><span className="hud-value">{indoors ? 'ТЕПЛО' : clock(remaining)}</span></div>
          <button type="button" className="icon-button pause-button hud-interactive" onClick={onPause} aria-label="Пауза" title="Пауза (Esc)"><Pause size={18} /></button>
        </div>
      </header>
      {collected === COUNT && !indoors && <div className="waypoint"><ArrowUp size={16} style={{ transform: `rotate(${bearing}deg)` }} /> ПОДЪЕЗД 02</div>}
      <div className="reticle" aria-hidden="true" data-active={!!prompt}><i /><i /></div>
      {prompt && <div className="interaction-prompt" key={prompt.type}><kbd>{touch ? <Hand size={15} /> : 'E'}</kbd><span>{prompt.text}</span>{prompt.type === 'hang' && <small>{touch ? 'УДЕРЖИВАЙ ДЕЙСТВИЕ' : 'МОЖНО УДЕРЖИВАТЬ'}</small>}</div>}
      {reward && <div key={reward.serial} className="reward-toast" aria-live="polite" style={{ '--reward': `#${reward.item.color.toString(16).padStart(6, '0')}` } as CSSProperties}>
        <span className="reward-spark"><Sparkles size={19} /></span><div><span className="reward-label">{indoors ? 'НА ЁЛКЕ' : 'ИГРУШКА НАЙДЕНА'}</span><strong>{reward.item.name}</strong></div><span className="reward-points">+{reward.points}</span>
      </div>}
      <div className="game-bottom">
        <div className="cat-area">
          {hint && <div className="cat-dialogue" key={hint.serial} aria-live="polite" data-pet={hint.pet}>
            <CatPortrait /><div><span className="cat-label">СНЕЖОК{hint.pet && <PawPrint size={11} />}</span><p>{hint.text}</p></div>
          </div>}
          {!touch && <button type="button" onClick={() => engine?.pet()} className="pet-link hud-interactive" title="Погладить котёнка (F)"><kbd>F</kbd><PawPrint size={15} /> <span>ПОГЛАДИТЬ</span></button>}
        </div>
        {!touch && <div className="game-bottom-right"><button type="button" onClick={() => engine?.toggleLantern()} title="Фонарь (L)" aria-label="Фонарь" aria-pressed={lantern} disabled={indoors} className="icon-button hud-interactive lantern-button"><LampDesk size={17} /></button><div className="hud-interactive"><SoundButton muted={muted} onClick={onSound} /></div></div>}
      </div>
      {touch && <div className="touch-controls">
        <div className="hud-interactive"><Joystick onMove={(x, y) => engine?.move(x, y)} /></div>
        <div className="touch-actions hud-interactive">
          <div className="touch-utilities">
            {!indoors && <button className="touch-button" type="button" aria-label="Фонарь" aria-pressed={lantern} onClick={() => engine?.toggleLantern()}><LampDesk size={20} /></button>}
            <button className="touch-button touch-pet" type="button" aria-label="Погладить котёнка" onClick={() => engine?.pet()}><PawPrint size={22} /></button>
          </div>
          <button className="touch-button touch-use" type="button" data-ready={!!prompt} aria-label="Действие" onPointerDown={(event) => { event.currentTarget.setPointerCapture(event.pointerId); engine?.touchAction(true); }} onPointerUp={() => engine?.touchAction(false)} onPointerCancel={() => engine?.touchAction(false)} onLostPointerCapture={() => engine?.touchAction(false)} onClick={(event) => { if (event.detail === 0) engine?.act(); }}><Hand size={25} /><span>ДЕЙСТВИЕ</span></button>
        </div>
      </div>}
    </div>
  );
}