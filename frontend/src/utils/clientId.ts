/**
 * This tab's id until it reloads. Sent with every request and with the socket, so the tab can
 * tell the events it caused itself. (Not crypto.randomUUID, which needs HTTPS or localhost.)
 */
export const CLIENT_ID: string = Array.from(crypto.getRandomValues(new Uint8Array(16)), (byte) =>
  byte.toString(16).padStart(2, '0'),
).join('');
