import type { PublicState } from '../shared/multiplayer';

type Listener = (message: { type: string; state?: PublicState; message?: string }) => void;

let socket: WebSocket | null = null;
let lastState: PublicState | null = null;
const listeners = new Set<Listener>();

function url(): string {
  const proto = location.protocol === 'https:' ? 'wss:' : 'ws:';
  return `${proto}//${location.host}/ws`;
}

function emit(message: { type: string; state?: PublicState; message?: string }): void {
  if (message.type === 'state' && message.state) lastState = message.state;
  listeners.forEach((listener) => listener(message));
}

export function roomState(): PublicState | null {
  return lastState;
}

export function connectRoom(): WebSocket {
  if (socket && (socket.readyState === WebSocket.OPEN || socket.readyState === WebSocket.CONNECTING)) return socket;
  const ws = new WebSocket(url());
  socket = ws;
  ws.onmessage = (event) => {
    try {
      emit(JSON.parse(String(event.data)));
    } catch {
      emit({ type: 'error', message: 'The room sent a broken update.' });
    }
  };
  ws.onclose = () => {
    if (socket === ws) emit({ type: 'error', message: 'Connection closed.' });
  };
  return ws;
}

export function sendRoom(payload: object): void {
  const ws = connectRoom();
  const deliver = () => ws.send(JSON.stringify(payload));
  if (ws.readyState === WebSocket.OPEN) deliver();
  else ws.addEventListener('open', deliver, { once: true });
}

export function subscribeRoom(listener: Listener): () => void {
  listeners.add(listener);
  if (lastState) listener({ type: 'state', state: lastState });
  return () => listeners.delete(listener);
}

export function resetRoom(): void {
  lastState = null;
  const current = socket;
  socket = null;
  current?.close();
}

const MEMORY = 'ascent-reel-room';

export function rememberRoom(code: string, playerId: string, name: string): void {
  sessionStorage.setItem(MEMORY, JSON.stringify({ code, playerId, name }));
}

export function recallRoom(): { code: string; playerId: string; name: string } | null {
  try {
    return JSON.parse(sessionStorage.getItem(MEMORY) || 'null');
  } catch {
    return null;
  }
}
