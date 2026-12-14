// The only module that reads import.meta.env (see CLAUDE.md). Tests load
// __mocks__/config.ts instead, through jest.resolver.cjs.

/** Base URL of the REST API. "/api" goes through the Vite dev proxy to the backend. */
export const API_URL: string = import.meta.env.VITE_API_URL || '/api';

/** Socket.IO server URL; an empty string means the page's own origin. */
export const SOCKET_URL: string = import.meta.env.VITE_SOCKET_URL || '';
