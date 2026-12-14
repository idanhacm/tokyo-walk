// Shared resident dialogue per room, offline. Each line is generated once and
// delivered to every nearby listener in the room, so spectators never
// multiply model calls. Time is simulated; the provider is injected.
//
// Minimum server-side provider interface (keys stay on the server):
//   generate({ room, speaker, role, recent, memory, maxOutputTokens })
//     -> Promise<{ text, inputTokens, cachedTokens, outputTokens, ms }>
// The provider never sees viewer IDs, player names, credits or chat.
import { createWorld } from './residents.mjs';

export const ROOM_LIMITS = {
  turns: 4, // lines per conversation
  hearRange: 8, // metres from either resident for a viewer to listen
  timeoutMs: 2500, // a slower line is abandoned for a scripted fallback
  budgetCalls: 40, // provider calls per room before falling back to scripts
  recentLines: 6, // shared context sent with each call
  maxOutputTokens: 40,
};

const FALLBACK = ['Hm, where was I?', 'Anyway, the tea is getting cold.', 'Look at the crowd by the gate.'];

// A scripted provider for tests: deterministic text, synthetic token counts,
// a fixed delay and optional failures. It records every call.
export function scriptedProvider({ delayMs = 400, failOn = [], slowOn = [], cached = 400 } = {}) {
  const calls = [];
  return {
    calls,
    async generate(request) {
      const n = calls.push(request);
      if (failOn.includes(n)) throw new Error('scripted failure');
      const text = `${request.role} line ${n}`;
      const inputTokens = 300 + request.recent.length * 25 + request.memory.length * 15;
      return {
        text,
        inputTokens,
        cachedTokens: Math.min(cached, inputTokens),
        outputTokens: Math.min(request.maxOutputTokens, 12 + (n % 5)),
        ms: slowOn.includes(n) ? 99999 : delayMs,
      };
    },
  };
}

export function createRoom({ id, provider, seed = 1, limits = {} }) {
  const L = { ...ROOM_LIMITS, ...limits };
  const world = createWorld({ seed });
  const viewers = new Map(); // viewerId -> { x, z, inbox }
  const log = [];
  const stats = { calls: 0, fallbacks: 0, timeouts: 0, inputTokens: 0, cachedTokens: 0, outputTokens: 0, latencyMs: [] };
  const residents = new Map();
  let conversation = null;

  const near = (v, c) =>
    c.pair.some((r) => Math.hypot(residents.get(r).x - v.x, residents.get(r).z - v.z) <= L.hearRange);
  const audience = () => (conversation ? [...viewers.values()].filter((v) => near(v, conversation)) : []);

  return {
    id,
    world,
    stats,
    log,
    addResident(rid, place) {
      residents.set(rid, place);
      world.add(rid, place);
    },
    join(viewer, { x, z }) {
      // A late joiner hears only lines generated from now on: no replay of
      // earlier lines or of any resident's memory.
      viewers.set(viewer, { x, z, inbox: [] });
    },
    move(viewer, { x, z }) {
      Object.assign(viewers.get(viewer), { x, z });
    },
    leave(viewer) {
      viewers.delete(viewer);
    },
    inbox(viewer) {
      return viewers.get(viewer)?.inbox ?? [];
    },
    // Starts a conversation unless one is already running in this room.
    start(a, b) {
      if (conversation) return false;
      conversation = { pair: [a, b], turn: 0, ended: null };
      return true;
    },
    get conversation() {
      return conversation;
    },
    // Produces the next line once for the whole room. Returns the line, or
    // null with conversation.ended explaining why it stopped.
    async step() {
      const c = conversation;
      if (!c) return null;
      const stop = (reason) => {
        c.ended = reason;
        conversation = null;
        return null;
      };
      const listeners = audience();
      if (!listeners.length) return stop('no listeners');
      if (c.turn >= L.turns) return stop('turn cap');
      const speaker = c.pair[c.turn % 2];
      const place = residents.get(speaker);
      let text,
        source = 'model';
      if (stats.calls >= L.budgetCalls) {
        text = FALLBACK[c.turn % FALLBACK.length];
        source = 'script (budget)';
        stats.fallbacks++;
      } else {
        stats.calls++;
        try {
          const r = await provider.generate({
            room: id,
            speaker,
            role: place.role,
            recent: log.slice(-L.recentLines).map((l) => l.text),
            memory: world.memories(speaker),
            maxOutputTokens: L.maxOutputTokens,
          });
          if (r.ms > L.timeoutMs) {
            stats.timeouts++;
            return stop('timeout');
          }
          stats.inputTokens += r.inputTokens;
          stats.cachedTokens += r.cachedTokens;
          stats.outputTokens += r.outputTokens;
          stats.latencyMs.push(r.ms);
          text = r.text;
        } catch {
          text = FALLBACK[c.turn % FALLBACK.length];
          source = 'script (failure)';
          stats.fallbacks++;
        }
      }
      const line = { room: id, turn: c.turn, speaker, text, source };
      log.push(line);
      for (const v of listeners) v.inbox.push(line);
      c.turn++;
      return line;
    },
  };
}

// Runs a conversation to its end and returns the lines produced.
export async function runConversation(room, a, b, between) {
  room.start(a, b);
  const lines = [];
  for (let i = 0; room.conversation; i++) {
    const line = await room.step();
    if (line) lines.push(line);
    between?.(i);
  }
  return lines;
}
