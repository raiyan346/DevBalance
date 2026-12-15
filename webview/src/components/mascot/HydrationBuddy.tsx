import { useEffect, useRef, useState, type CSSProperties } from 'react';
import { CheckCircle2, Droplet, Clock3, X } from 'lucide-react';
import type { Cue, BuddyAction } from '../../../../src/types/mascot';
import { getVsCodeApi } from '../../hooks/useVsCodeApi';
import { CharacterSprite } from './CharacterSprite';
import '../../styles/mascot.css';

type Phase =
  | 'idle'
  | 'entering'
  | 'walking'
  | 'turning'
  | 'talking'
  | 'waiting'
  | 'drinking'
  | 'happy'
  | 'waving'
  | 'exiting';
type Packet =
  | { type: 'play'; cue: Cue }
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
  const [typed, setTyped] = useState('');
  const [busy, setBusy] = useState(false);
  const active = useRef<string>();
  const locked = useRef(false);
  const reduced =
    cue?.settings.reducedMotion || matchMedia('(prefers-reduced-motion: reduce)').matches;
  useEffect(() => {
    const receive = (msg: Packet) => {
      if (msg.type === 'play') {
        const c = msg.cue;
        active.current = c.id;
        locked.current = false;
        setBusy(false);
        setTyped('');
        setCue(c);
        setPhase('entering');
        if (c.settings.sound)
          try {
            chime();
          } catch {
            /* visual fallback */
          }
      } else if (msg.type === 'clear') {
        active.current = undefined;
        setCue(undefined);
        setPhase('idle');
      } else if (msg.type === 'result' && msg.id === active.current) {
        locked.current = true;
        setBusy(true);
        setPhase(msg.action === 'drink' ? 'drinking' : 'exiting');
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
    if (!cue) return;
    const { walkSeconds, speed, bubbleSeconds } = cue.settings;
    const next: Record<Exclude<Phase, 'idle'>, [Phase, number]> = {
      entering: ['walking', 800],
      walking: ['turning', (walkSeconds * 1000) / speed],
      turning: ['talking', 500],
      talking: ['waiting', 400],
      waiting: ['exiting', bubbleSeconds * 1000],
      drinking: ['happy', 750],
      happy: ['waving', 750],
      waving: ['exiting', 800],
      exiting: ['idle', 1000]
    };
    if (phase === 'idle') return;
    const [target, delay] = next[phase];
    const timer = setTimeout(
      () => {
        if (target === 'idle') {
          active.current = undefined;
          setCue(undefined);
          send({ type: 'finished', id: cue.id });
        }
        setPhase(target);
      },
      reduced && ['entering', 'walking', 'turning', 'talking', 'exiting'].includes(phase)
        ? 0
        : delay
    );
    return () => clearTimeout(timer);
  }, [cue, phase, reduced]);
  const speaking = phase === 'talking' || phase === 'waiting';
  useEffect(() => {
    if (!speaking || !cue) return;
    const text = cue.message;
    if (reduced) {
      setTyped(text);
      return;
    }
    let i = 0;
    const step = Math.max(1, Math.ceil(text.length / 50));
    const timer = setInterval(() => {
      i += step;
      setTyped(text.slice(0, i));
      if (i >= text.length) clearInterval(timer);
    }, 27);
    return () => clearInterval(timer);
  }, [speaking, cue, reduced]);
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
  const { settings: s, ta } = cue;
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
      {(speaking || done) && (
        <section className="buddy-speech" aria-live="polite">
          <div className="buddy-line">
            {done ? <CheckCircle2 /> : <Droplet />}
            <strong>
              {cue.preview ? (ta ? 'முன்னோட்டம் · ' : 'Preview · ') : ''}
              {done
                ? ta
                  ? 'அருமை! புத்துணர்ச்சியுடன் தொடருங்கள்!'
                  : 'Nice work! Stay refreshed.'
                : typed}
            </strong>
          </div>
          {!done && (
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
          )}
        </section>
      )}
    </div>
  );
}
