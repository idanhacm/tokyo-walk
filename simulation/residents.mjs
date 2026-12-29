// Offline resident simulation: separate, bounded memories and capped
// conversations with scripted fictional lines. No model, network, clock,
// storage, contributor data or player data. Everything is deterministic for
// a given seed and sequence of calls.

export const LIMITS = {
  memory: 16, // entries per resident; oldest drop first
  ttl: 600, // seconds a memory lasts unless the event sets its own
  turns: 4, // lines per conversation
  secondsPerTurn: 3,
  talkRange: 3, // metres; farther apart and the conversation ends
  hearRange: 6, // metres; witnesses of an event
  idle: 15, // seconds without a new line before residents stop talking
};

function rng(seed) {
  let s = seed >>> 0 || 1;
  return () => ((s = (s * 1103515245 + 12345) >>> 0) / 2 ** 32);
}

const LINES = {
  greet: ['Good to see you again.', 'Afternoon. Busy by the gate today.', 'Hello again.'],
  idle: ['The lanterns look bright today.', 'Quiet moment between visitors.', 'The breeze from the river is nice.'],
  tell: (event) => `Did you hear? ${event}`,
  ack: ['I had no idea.', 'Really? I missed that.', 'Thanks for telling me.'],
  bye: ['I should get back to the stall.', 'See you around Nakamise.', 'Take care.'],
};

export function createWorld({ seed = 1, limits = {} } = {}) {
  const L = { ...LIMITS, ...limits };
  const random = rng(seed);
  const pick = (list) => list[Math.floor(random() * list.length)];
  const residents = new Map();
  const transcript = [];
  let now = 0,
    nextEvent = 1;

  const distance = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);
  function remember(r, entry) {
    r.memory = r.memory.filter((m) => m.expires > now);
    r.memory.push(entry);
    if (r.memory.length > L.memory) r.memory.splice(0, r.memory.length - L.memory);
  }
  function say(r, text, expires = now + L.ttl) {
    transcript.push({ t: now, who: r.id, text });
    r.lastSpoke = now;
    remember(r, { t: now, kind: 'said', text, expires });
  }

  return {
    get time() {
      return now;
    },
    transcript,
    // Advance the simulated clock and drop expired memories.
    advance(seconds) {
      now += seconds;
      for (const r of residents.values()) r.memory = r.memory.filter((m) => m.expires > now);
    },
    add(id, { role, x, z }) {
      residents.set(id, { id, role, x, z, memory: [], lastSpoke: -Infinity });
      return id;
    },
    move(id, x, z) {
      Object.assign(residents.get(id), { x, z });
    },
    // A fictional event at a place. Only residents within hearRange witness it.
    // Returns the event ID used to share it later.
    observe(text, { x, z, ttl = L.ttl }) {
      const event = nextEvent++;
      for (const r of residents.values())
        if (Math.hypot(r.x - x, r.z - z) <= L.hearRange)
          remember(r, { t: now, kind: 'saw', event, text, expires: now + ttl });
      return event;
    },
    // What a resident can recall about an event, from its own memory only.
    recall(id, event) {
      const r = residents.get(id);
      return r.memory.find((m) => m.event === event && m.expires > now) ?? null;
    },
    // The speaker's own current memories, for its own next line only.
    memories(id) {
      return residents.get(id).memory.filter((m) => m.expires > now && m.kind !== 'said').map((m) => m.text);
    },
    memorySize(id) {
      return residents.get(id).memory.length;
    },
    // Runs one conversation started by a. share lists event IDs a chooses to
    // tell; a can pass on only what it remembers, and the listener then
    // remembers it as heard. walk(turn) may move residents between turns.
    talk(aId, bId, { share = [], walk } = {}) {
      const a = residents.get(aId),
        b = residents.get(bId);
      let turns = 0,
        reason = 'turn cap',
        lastNew = now;
      const pending = [...share];
      while (turns < L.turns) {
        if (distance(a, b) > L.talkRange) {
          reason = 'out of range';
          break;
        }
        if (now - lastNew > L.idle) {
          reason = 'idle';
          break;
        }
        const speaker = turns % 2 ? b : a,
          listener = turns % 2 ? a : b;
        const event = speaker === a ? pending.find((e) => this.recall(a.id, e)) : undefined;
        if (turns === 0) say(speaker, pick(LINES.greet));
        else if (event !== undefined) {
          const m = this.recall(speaker.id, event);
          pending.splice(pending.indexOf(event), 1);
          // Telling passes on the time the event has left, never a new term:
          // a retold event is gone everywhere when the witness's memory is.
          say(speaker, LINES.tell(m.text), m.expires);
          if (!this.recall(listener.id, event))
            remember(listener, { t: now, kind: 'heard', event, text: m.text, from: speaker.id, expires: m.expires });
          lastNew = now;
        } else if (turns === L.turns - 1) say(speaker, pick(LINES.bye));
        else {
          // Small talk never mentions private events and does not reset idle time.
          say(speaker, pick(listener.memory.some((m) => m.kind === 'heard' && m.from === speaker.id) ? LINES.ack : LINES.idle));
        }
        turns++;
        this.advance(L.secondsPerTurn);
        walk?.(turns);
      }
      return { turns, reason };
    },
  };
}
