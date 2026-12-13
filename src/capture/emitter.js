export function createEmitter() {
  let handlers = {};
  return {
    on(event, cb) { (handlers[event] ??= []).push(cb); },
    emit(event, ...args) { for (const cb of handlers[event] ?? []) cb(...args); },
    clear() { handlers = {}; },
  };
}
