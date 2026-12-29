// The sleep timer in the listening player. In a browser the clock runs here. In the iPhone app the phone keeps it,
// because the page may be asleep when it ends, and `engine` is told the choice. Nothing is kept over a restart.
const MOON = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M20 14.5A8.5 8.5 0 0 1 9.5 4a8.5 8.5 0 1 0 10.5 10.5z"/></svg>';
const CHOICES = [[0, 'Off'], [15, '15 min'], [30, '30 min'], [45, '45 min'], ['end', 'End of chapter']];
const FADE = 5000;

export function sleeper({S, $, put, open, closeSheet, toc, sentence, pause, resumed, engine}) {
  // `left` is in milliseconds. `until` is 0 while the clock stands still. `edge` is where the next chapter starts.
  let choice = 0, left = 0, until = 0, tick = 0, edge = null, faded = false;

  function paint() {
    const b = $('#player [data-a=sleep]');
    if (!b) return;
    const min = choice === 'end' ? 0 : Math.ceil((until ? until - Date.now() : left) / 60000);
    const html = choice && choice !== 'end' ? `<span>${Math.max(1, min)}</span>` : MOON;
    if (b.innerHTML !== html) b.innerHTML = html;
    b.classList.toggle('set', !!choice);
    b.setAttribute('aria-label', !choice ? 'Sleep timer, off' : choice === 'end' ? 'Sleep timer, end of chapter' : `Sleep timer, ${Math.max(1, min)} minute${min > 1 ? 's' : ''} left`);
  }
  // The sound goes down over the last seconds, where it is our own to turn down.
  function fade(seconds) {
    const gain = S.play?.gain?.gain, now = S.play?.audio?.currentTime;
    if (!gain) return;
    gain.cancelScheduledValues(0);
    if (!seconds) { gain.value = 1; return; }
    gain.setValueAtTime(1, now);
    gain.linearRampToValueAtTime(0, now + seconds);
  }
  function hold() {
    if (until) left = Math.max(0, until - Date.now());
    until = 0;
    clearInterval(tick);
    if (faded) fade(0);
    faded = false;
  }
  function off() { hold(); choice = left = 0; edge = null; paint(); }
  function step() {
    const rest = until - Date.now();
    if (rest <= 0) {
      // Silent first, then the volume comes back.
      const wasFaded = faded;
      faded = false; off(); pause();
      if (wasFaded) fade(0);
      return;
    }
    if (rest <= FADE && !faded) { faded = true; fade(rest / 1000); }
    paint();
  }
  // Called whenever reading starts or pauses.
  function playing(on) {
    if (engine) return;
    if (choice && choice !== 'end') {
      if (on && !until) { until = Date.now() + left; tick = setInterval(step, 500); }
      else if (!on && until) hold();
    }
    paint();
  }
  function set(to) {
    off();
    choice = to;
    if (engine) engine.timer(to);
    if (to === 'end') {
      const at = sentence()?.a ?? 0;
      edge = {s: S.s, o: toc().find(c => c.s === S.s && c.o > at + 2)?.o ?? Infinity};
    } else left = to * 60000;
    if (engine) paint(); else playing(!!S.play?.on);
  }

  return {
    playing,
    off,
    paint,
    // Whether the sentence at `a` belongs to the chapter after the one to stop with. Then the timer is done.
    ends(a) {
      if (engine || choice !== 'end' || !(S.s > edge.s || S.s === edge.s && a + 2 >= edge.o)) return false;
      off();
      return true;
    },
    // What the phone says about its own clock: minutes or 'end', and the seconds left.
    told({choice: to, left: seconds}) {
      choice = to; left = (seconds || 0) * 1000; until = 0;
      paint();
    },
    get choice() { return choice; },
    KINDS: {
      sleep() {
        put('', `<h3>Sleep timer</h3>${CHOICES.map(([k, name]) => `<button class="li${choice === k ? ' sel' : ''}" data-a="sleepset" data-k="${k}" aria-pressed="${choice === k}"><span><b>${name}</b></span></button>`).join('')}`);
      }
    },
    A: {
      sleep: () => open('sleep', 'half'),
      sleepset(b) {
        const k = b.dataset.k;
        closeSheet();
        set(k === 'end' ? k : +k);
        resumed();
      }
    }
  };
}
