import io from 'socket.io-client';
import { API_URL } from '../config';

/** Opens an authenticated socket connection. The server identifies the user from the token. */
export const createSocket = (token: string | null) => io(API_URL, { auth: { token } });
