import { useCallback, useEffect, useRef, useState } from 'react';
import { ArrowLeft, CircleHelp, Keyboard, Pause, Play, RotateCcw, Snowflake, Sparkles, Trophy } from 'lucide-react';
import { clock, INITIAL_VIEW, INTRO, ITEMS, pad, type GameEvent, type GameView, type RecordEntry, type Result } from './game/data';
import { YardGame } from './game/engine';
import { Controls, Modal, Records } from './ui/Dialogs';
import { GameHUD, type Hint, type Reward } from './ui/GameHUD';
import { Launcher, SoundButton, type Overlay } from './ui/Launcher';

type Screen = 'menu' | 'playing' | 'paused' | 'ended';
const SCORE_STORAGE = 'quiet-yard-records-v1';
const SOUND_STORAGE = 'quiet-yard-muted';
const COUNT = ITEMS.length;

function readRecords(): RecordEntry[] {
  try {
    const entries: unknown = JSON.parse(localStorage.getItem(SCORE_STORAGE) ?? '[]');
    if (!Array.isArray(entries)) return [];
    return entries.filter((item): item is RecordEntry => item && typeof item.id === 'string' && typeof item.won === 'boolean' && ['score', 'collected', 'hung', 'elapsed', 'date'].every((key) => Number.isFinite(item[key]))).slice(0, 8);
  } catch { return []; }
}

function getMuted() {
  try { return localStorage.getItem(SOUND_STORAGE) === 'true'; } catch { return false; }
}

function saveRecord(result: Result) {
  const date = Date.now();
  const entry = { ...result, date, id: `${date}-${Math.random().toString(36).slice(2, 8)}` };
  const list = [...readRecords(), entry].sort((a, b) => b.score - a.score || Number(b.won) - Number(a.won) || a.elapsed - b.elapsed).slice(0, 8);
  try { localStorage.setItem(SCORE_STORAGE, JSON.stringify(list)); } catch { /* The current score still appears in the results. */ }
  return list;
}

export default function App() {
  const host = useRef<HTMLDivElement>(null);
  const game = useRef<YardGame | null>(null);
  const [screen, setScreen] = useState<Screen>('menu');
  const [overlay, setOverlay] = useState<Overlay | null>(null);
  const [view, setView] = useState<GameView>(INITIAL_VIEW);
  const [muted, setMuted] = useState(getMuted);
  const [touch, setTouch] = useState(() => window.matchMedia('(pointer: coarse)').matches);
  const [records, setRecords] = useState(readRecords);
  const [hint, setHint] = useState<Hint | null>(null);
  const [reward, setReward] = useState<Reward | null>(null);
  const [result, setResult] = useState<Result | null>(null);
  const [flash, setFlash] = useState(0);
  const [door, setDoor] = useState(0);
  const sequence = useRef(0);
  const hintTimer = useRef<number | undefined>(undefined);
  const rewardTimer = useRef<number | undefined>(undefined);

  const receive = useCallback((event: GameEvent) => {
    const serial = ++sequence.current;
    if (event.type === 'hint') {
      clearTimeout(hintTimer.current);
      setHint({ text: event.text, pet: !!event.pet, serial });
      hintTimer.current = window.setTimeout(() => setHint(null), event.text === INTRO ? 14000 : 7600);
    } else if (event.type === 'pickup' || event.type === 'hang') {
      clearTimeout(rewardTimer.current);
      setReward({ item: event.item, points: event.type === 'pickup' ? event.points : 20, serial });
      setFlash(serial);
      rewardTimer.current = window.setTimeout(() => setReward(null), 2100);
    } else if (event.type === 'enter') {
      setDoor(serial);
    } else if (event.type === 'pause') {
      setScreen('paused');
    } else if (event.type === 'result') {
      setResult(event.result);
      setRecords(saveRecord(event.result));
      setScreen('ended');
    } else if (event.type === 'graphics') {
      game.current?.dispose();
      game.current = null;
      setScreen('menu');
      setOverlay('graphics');
    }
  }, []);

  const start = useCallback(() => {
    if (!host.current) return;
    try {
      if (!game.current) game.current = new YardGame(host.current, setView, receive, muted);
      clearTimeout(hintTimer.current);
      clearTimeout(rewardTimer.current);
      setReward(null);
      setResult(null);
      setFlash(0);
      setDoor(0);
      setOverlay(null);
      game.current.start(touch);
      setScreen('playing');
    } catch {
      game.current?.dispose();
      game.current = null;
      host.current?.replaceChildren();
      setScreen('menu');
      setOverlay('graphics');
    }
  }, [receive, muted, touch]);

  const pause = useCallback(() => { game.current?.pause(); setScreen('paused'); }, []);
  const resume = useCallback(() => { setOverlay(null); game.current?.resume(touch); setScreen('playing'); }, [touch]);
  const leave = () => { game.current?.stop(); setOverlay(null); setScreen('menu'); };
  const toggleSound = () => {
    const value = !muted;
    setMuted(value);
    game.current?.setMuted(value);
    try { localStorage.setItem(SOUND_STORAGE, String(value)); } catch { /* Sound still toggles without storage. */ }
  };

  useEffect(() => {
    const query = window.matchMedia('(pointer: coarse)');
    const changed = () => setTouch(query.matches);
    query.addEventListener('change', changed);
    return () => {
      query.removeEventListener('change', changed);
      clearTimeout(hintTimer.current);
      clearTimeout(rewardTimer.current);
      game.current?.dispose();
      game.current = null;
    };
  }, []);

  useEffect(() => {
    const keyboard = (event: KeyboardEvent) => {
      if (event.repeat || event.defaultPrevented) return;
      if (event.code === 'Escape' && (overlay || screen === 'paused')) {
        event.preventDefault();
        if (overlay) setOverlay(null);
        else resume();
      }
      if (event.code === 'Enter' && screen === 'menu' && !overlay && !(event.target instanceof HTMLButtonElement)) {
        event.preventDefault();
        start();
      }
    };
    window.addEventListener('keydown', keyboard);
    return () => window.removeEventListener('keydown', keyboard);
  }, [screen, overlay, start, resume]);

  return (
    <main className="yard-app" data-screen={screen}>
      <div ref={host} className="game-stage" data-lantern={view.lantern} aria-hidden={screen === 'menu'} />
      {screen === 'menu' && <Launcher onOpen={setOverlay} onStart={start} muted={muted} onSound={toggleSound} />}
      {screen === 'playing' && <GameHUD view={view} hint={hint} reward={reward} flash={flash} door={door} touch={touch} muted={muted} engine={game.current} onPause={pause} onSound={toggleSound} />}

      {overlay === 'controls' && <Modal label="Управление" close={() => setOverlay(null)}><Controls touch={touch} /></Modal>}
      {overlay === 'records' && <Modal label="Рекорды" close={() => setOverlay(null)} className="records-modal"><Records records={records} /></Modal>}
      {overlay === 'graphics' && <Modal label="Графика недоступна" close={() => setOverlay(null)}><div className="modal-kicker"><CircleHelp size={17} /> НУЖЕН WEBGL 2</div><h2>Двор не открылся</h2><p className="modal-copy">Не удалось запустить 3D. Проверь, включено ли аппаратное ускорение в браузере, и попробуй снова.</p><div className="modal-actions"><button type="button" className="primary-button" onClick={start}><RotateCcw size={16} /> ПОВТОРИТЬ</button></div></Modal>}

      {screen === 'paused' && !overlay && (
        <Modal label="Пауза" className="pause-modal" close={resume}>
          <div className="modal-kicker"><Pause size={16} /> ВРЕМЯ ОСТАНОВЛЕНО</div>
          <h2>Пауза</h2>
          <p className="modal-copy">Двор никуда не денется. Снежок подождёт.</p>
          <div className="modal-actions">
            <button type="button" className="primary-button" onClick={resume}><Play className="filled-play" size={16} /> ПРОДОЛЖИТЬ</button>
            <button type="button" className="outline-button" onClick={start}><RotateCcw size={16} /> ЗАНОВО</button>
          </div>
          <div className="modal-footer-actions"><button type="button" className="text-button" onClick={leave}><ArrowLeft size={16} /> В МЕНЮ</button><button type="button" className="text-button" onClick={() => setOverlay('controls')}><Keyboard size={16} /> УПРАВЛЕНИЕ</button><SoundButton muted={muted} onClick={toggleSound} /></div>
        </Modal>
      )}

      {screen === 'ended' && result && !overlay && (
        <Modal label={result.won ? 'Ёлка наряжена' : 'Время вышло'} className="result-modal">
          <div className="modal-kicker">{result.won ? <Sparkles size={16} /> : <Snowflake size={16} />}{result.won ? 'УСПЕЛИ ДО ПОЛУНОЧИ' : 'ПРОБИЛА ПОЛНОЧЬ'}</div>
          <h2>{result.won ? 'Ёлка горит' : 'Двор затих'}</h2>
          <p className="modal-copy">{result.won ? 'Все 13 игрушек на месте. За дверью всё ещё падает снег, но тут наконец-то тепло.' : 'Время вышло. Игрушки остались под снегом, а Снежок ждёт тебя у входа.'}</p>
          <div className="result-tally"><div><span>СЧЁТ</span><strong>{pad(result.score, 4)}</strong></div><div><span>ИГРУШКИ</span><strong>{pad(result.collected)} / {COUNT}</strong></div><div><span>ВРЕМЯ</span><strong>{clock(result.elapsed)}</strong></div></div>
          <div className="modal-actions"><button type="button" className="primary-button" onClick={start}><RotateCcw size={16} /> СЫГРАТЬ СНОВА</button><button type="button" className="outline-button" onClick={() => setOverlay('records')}><Trophy size={16} /> РЕКОРДЫ</button></div>
          <div className="modal-footer-actions"><button type="button" className="text-button" onClick={leave}><ArrowLeft size={16} /> В МЕНЮ</button></div>
        </Modal>
      )}
    </main>
  );
}