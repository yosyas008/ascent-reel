import type { PublicState } from '../shared/multiplayer';

type Listener = (message: { type: string; state?: PublicState; message?: string }) => void;

let socket: WebSocket | null = null;
let lastState: PublicState | null = null;
let retain = 0;
let closeTimer: number | null = null;
const listeners = new Set<Listener>();

function url(): string {
  const proto = location.protocol === 'https:' ? 'wss:' : 'ws:';
  return `${proto}//${location.host}/ws`;
}

function emit(message: { type: string; state?: PublicState; message?: string }): void {
  if (message.type === 'state' && message.state) lastState = message.state;
  listeners.forEach((listener) => listener(message));
}

function cancelClose(): void {
  if (closeTimer === null) return;
  window.clearTimeout(closeTimer);
  closeTimer = null;
}

function ensureSocket(): WebSocket {
  cancelClose();
  if (socket && socket.readyState !== WebSocket.CLOSED) return socket;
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
    if (socket !== ws) return;
    socket = null;
    emit({ type: 'error', message: 'Connection closed.' });
  };
  return ws;
}

export function roomState(): PublicState | null {
  return lastState;
}

function scheduleRelease(): void {
  cancelClose();
  closeTimer = window.setTimeout(() => {
    closeTimer = null;
    if (retain > 0) return;
    const current = socket;
    socket = null;
    current?.close();
  }, 50);
}

/** Keep the socket alive across StrictMode's extra unmount without opening a second connection. */
export function holdRoom(): () => void {
  retain += 1;
  cancelClose();
  let released = false;
  return () => {
    if (released) return;
    released = true;
    retain = Math.max(0, retain - 1);
    if (retain > 0) return;
    scheduleRelease();
  };
}

export function acquireRoom(): () => void {
  const release = holdRoom();
  ensureSocket();
  return release;
}

export function connectRoom(): WebSocket {
  return ensureSocket();
}

export function sendRoom(payload: object): void {
  const ws = ensureSocket();
  const deliver = () => {
    if (ws.readyState === WebSocket.OPEN) ws.send(JSON.stringify(payload));
  };
  if (ws.readyState === WebSocket.OPEN) deliver();
  else ws.addEventListener('open', deliver, { once: true });
}

export function subscribeRoom(listener: Listener): () => void {
  listeners.add(listener);
  if (lastState) listener({ type: 'state', state: lastState });
  return () => listeners.delete(listener);
}

export function clearRoomState(): void {
  lastState = null;
}

export function resetRoom(): void {
  clearRoomState();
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
