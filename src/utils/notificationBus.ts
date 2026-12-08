import { CreateNotificationInput } from '../types/notifications';

type NotificationBusListener = (input: CreateNotificationInput) => void;

const listeners = new Set<NotificationBusListener>();
const pendingQueue: CreateNotificationInput[] = [];

/**
 * Emits a real HRMS notification event to the active NotificationProvider.
 * Safe to invoke from any context or module without circular dependencies.
 */
export function emitHrmsNotification(input: CreateNotificationInput): void {
  if (listeners.size === 0) {
    pendingQueue.push(input);
    if (pendingQueue.length > 50) {
      pendingQueue.shift();
    }
    return;
  }
  listeners.forEach((listener) => {
    try {
      listener(input);
    } catch {
      // Never allow notification delivery error to interrupt business workflow
    }
  });
}

export function subscribeHrmsNotifications(listener: NotificationBusListener): () => void {
  listeners.add(listener);

  if (pendingQueue.length > 0) {
    const queued = pendingQueue.splice(0, pendingQueue.length);
    queued.forEach((item) => {
      try {
        listener(item);
      } catch {
        // Ignore queued delivery errors
      }
    });
  }

  return () => {
    listeners.delete(listener);
  };
}
