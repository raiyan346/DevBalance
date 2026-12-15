import { useEffect, useLayoutEffect, useRef, useState, type CSSProperties, type Ref } from 'react';
import { CheckCircle2, Droplet, Clock3, X } from 'lucide-react';
import type { Cue, BuddyAction } from '../../../../src/types/mascot';
import { getVsCodeApi } from '../../hooks/useVsCodeApi';
import { CharacterSprite } from './CharacterSprite';
import '../../styles/mascot.css';

type Phase = 'idle' | 'walking' | 'waiting' | 'drinking' | 'happy' | 'waving' | 'returning';
type Packet =
  | { type: 'play'; cue: Cue }
  | { type: 'working'; id: string }
  | { type: 'result'; id: string; action: BuddyAction }
  | { type: 'clear' };
const desk = (
  window as Window & {
    buddyPort?: { send: (msg: unknown) => void; listen: (fn: (m: Packet) => void) => () => void };
  }
).buddyPort;
function send(msg: unknown) {
  if (desk) desk.send(msg);
  else getVsCodeApi().postMessage(msg);
}
function chime() {
  const audio = new AudioContext();
  const gain = audio.createGain();
  gain.connect(audio.destination);
  const t = audio.currentTime;
  gain.gain.setValueAtTime(0.05, t);
  gain.gain.exponentialRampToValueAtTime(0.0001, t + 0.7);
  const osc = audio.createOscillator();
  osc.frequency.value = 660;
  osc.frequency.setValueAtTime(880, t + 0.12);
  osc.connect(gain);
  osc.onended = () => void audio.close();
  osc.start();
  osc.stop(t + 0.7);
}
export function HydrationBuddy() {
  const [cue, setCue] = useState<Cue>();
  const [phase, setPhase] = useState<Phase>('idle');
  const [busy, setBusy] = useState(false);
  const speech = useRef<HTMLElement>(null);
  const active = useRef<string>();
  const action = useRef<BuddyAction>();
  const locked = useRef(false);
  const reduced =
    cue?.settings.reducedMotion || matchMedia('(prefers-reduced-motion: reduce)').matches;
  const waitingForAction = phase === 'waiting' && busy;
  useEffect(() => {
    const receive = (msg: Packet) => {
      if (msg.type === 'play') {
        const c = msg.cue;
        active.current = c.id;
        action.current = undefined;
        locked.current = false;
        setBusy(false);
        setCue(c);
        setPhase('walking');
      } else if (msg.type === 'clear') {
        active.current = undefined;
        setCue(undefined);
        setPhase('idle');
      } else if (msg.type === 'working' && msg.id === active.current) {
        locked.current = true;
        setBusy(true);
      } else if (msg.type === 'result' && msg.id === active.current) {
        locked.current = true;
        action.current = msg.action;
        setBusy(true);
        setPhase((current) => (current === 'waiting' ? afterAction(msg.action) : current));
      }
    };
    const listener = (e: MessageEvent) => receive(e.data);
    const stop = desk?.listen(receive);
    if (!desk) window.addEventListener('message', listener);
    const visibility = () => {
      if (document.hidden) receive({ type: 'clear' });
      else send({ type: 'ready' });
    };
    if (!desk) document.addEventListener('visibilitychange', visibility);
    send({ type: 'ready' });
    return () => {
      stop?.();
      window.removeEventListener('message', listener);
      document.removeEventListener('visibilitychange', visibility);
    };
  }, []);
  useEffect(() => {
    if (!cue || phase === 'idle' || waitingForAction) return;
    const { walkSeconds, speed, bubbleSeconds } = cue.settings;
    const travel = reduced ? 0 : (walkSeconds * 1000) / speed;
    const next: Record<Exclude<Phase, 'idle'>, [Phase, number]> = {
      walking: ['waiting', travel],
      waiting: ['returning', bubbleSeconds * 1000],
      drinking: ['happy', 750],
      happy: ['waving', 750],
      waving: ['returning', 800],
      returning: ['idle', travel]
    };
    const [target, delay] = next[phase];
    const timer = setTimeout(() => {
      if (active.current !== cue.id) return;
      if (target === 'idle') {
        active.current = undefined;
        setCue(undefined);
        send({ type: 'finished', id: cue.id });
      }
      setPhase(target === 'waiting' && action.current ? afterAction(action.current) : target);
    }, delay);
    return () => clearTimeout(timer);
  }, [cue, phase, reduced, waitingForAction]);
  useEffect(() => {
    if (phase !== 'waiting' || !cue) return;
    if (!desk) send({ type: 'notified', id: cue.id });
    if (cue.settings.sound) {
      try {
        chime();
      } catch {
        /* The prompt remains available if webview audio is blocked. */
      }
    }
  }, [phase, cue]);
  useLayoutEffect(() => {
    const bubble = speech.current;
    if (!desk || !bubble || phase !== 'waiting' || !cue) return;
    const updateActionArea = () => {
      const { x, y, width, height } = bubble.getBoundingClientRect();
      send({ type: 'action-area', id: cue.id, area: { x, y, width, height } });
    };
    const observer = new ResizeObserver(updateActionArea);
    observer.observe(bubble);
    window.addEventListener('resize', updateActionArea);
    updateActionArea();
    return () => {
      observer.disconnect();
      window.removeEventListener('resize', updateActionArea);
      send({ type: 'action-area', id: cue.id, area: null });
    };
  }, [cue, phase]);
  if (!cue)
    return desk ? null : (
      <div className="buddy-rest">
        <CharacterSprite />
        <div>
          <strong>Hydration Buddy</strong>
          <p>Ready for your next water break.</p>
          <button className="db-btn-secondary" onClick={() => send({ type: 'preview' })}>
            Preview animation
          </button>
        </div>
      </div>
    );
  const { settings: s } = cue;
  const done = ['drinking', 'happy', 'waving'].includes(phase);
  function act(action: BuddyAction) {
    if (locked.current) return;
    locked.current = true;
    setBusy(true);
    send({ type: 'action', id: active.current, action });
  }
  return (
    <div
      key={cue.id}
      className={'buddy-stage ' + phase + ' ' + s.direction + (reduced ? ' still' : '')}
      style={
        {
          '--size': s.size + 'px',
          '--travel': s.walkSeconds / s.speed + 's',
          '--step': 0.64 / s.speed + 's'
        } as CSSProperties
      }
    >
      <div className="walker">
        <CharacterSprite />
      </div>
      {(phase === 'waiting' || done) && (
        <BuddySpeech
          cue={cue}
          done={done}
          busy={busy}
          act={act}
          speechRef={speech}
          className={desk && !done ? 'buddy-speech-measure' : ''}
        />
      )}
    </div>
  );
}

export function HydrationBuddyPrompt() {
  const [cue, setCue] = useState<Cue>();
  const [busy, setBusy] = useState(false);
  const submitted = useRef(false);
  useEffect(() => {
    const stop = desk?.listen((msg) => {
      if (msg.type === 'play') {
        submitted.current = false;
        setBusy(false);
        setCue(msg.cue);
      } else if (msg.type === 'clear') {
        setCue(undefined);
      }
    });
    desk?.send({ type: 'ready' });
    return stop;
  }, []);

  if (!cue) return null;
  return (
    <BuddySpeech
      cue={cue}
      busy={busy}
      className="buddy-speech-window"
      act={(action) => {
        if (submitted.current) return;
        submitted.current = true;
        setBusy(true);
        desk?.send({ type: 'action', id: cue.id, action });
      }}
    />
  );
}

function BuddySpeech({
  cue,
  busy,
  done = false,
  className = '',
  speechRef,
  act
}: {
  cue: Cue;
  busy: boolean;
  done?: boolean;
  className?: string;
  speechRef?: Ref<HTMLElement>;
  act: (action: BuddyAction) => void;
}) {
  const { ta } = cue;
  return (
    <section
      ref={speechRef}
      className={`buddy-speech ${className}`}
      aria-label={ta ? 'தண்ணீர் நண்பன்' : 'Hydration Buddy'}
    >
      <div className="buddy-line" role="status">
        {done ? <CheckCircle2 /> : <Droplet />}
        <strong>
          {cue.preview ? (ta ? 'முன்னோட்டம் · ' : 'Preview · ') : ''}
          {done
            ? ta
              ? 'அருமை! புத்துணர்ச்சியுடன் தொடருங்கள்!'
              : 'Nice work! Stay refreshed.'
            : ta
              ? 'தண்ணீர் குடிக்க வேண்டிய நேரம்'
              : 'Time to hydrate'}
        </strong>
      </div>
      {!done && (
        <>
          <p className="buddy-message">{cue.message}</p>
          <div className="buddy-actions">
            <button disabled={busy} onClick={() => act('drink')}>
              {ta ? 'குடித்தேன்' : 'Drank Water'} · {cue.amount} ml
            </button>
            <button disabled={busy} onClick={() => act('snooze')}>
              <Clock3 size={13} />
              {ta ? 'ஒத்திவை' : 'Snooze'} {cue.snooze} {ta ? 'நிமி' : 'min'}
            </button>
            <button
              disabled={busy}
              onClick={() => act('dismiss')}
              aria-label={ta ? 'மூடு' : 'Dismiss'}
              title={ta ? 'மூடு' : 'Dismiss'}
            >
              <X size={15} />
            </button>
          </div>
        </>
      )}
    </section>
  );
}

function afterAction(action: BuddyAction): Phase {
  return action === 'drink' ? 'drinking' : 'returning';
}
