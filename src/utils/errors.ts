/**
 * Turns any error (axios or otherwise) into a short message a user can understand.
 * Prefers the server's own message when it sent one.
 */
export const getErrorMessage = (error: any, fallback = 'Something went wrong. Please try again.'): string => {
    // Request never got a response: timeout, no internet, or server asleep
    if (error?.isAxiosError && !error.response) {
        if (error.code === 'ECONNABORTED' || error.code === 'ETIMEDOUT') {
            return 'The server is taking too long to respond. It may be waking up — please try again in a moment.';
        }
        return "Can't reach the server. Check your internet connection and try again.";
    }

    const status: number | undefined = error?.response?.status;
    const serverMessage: string | undefined = error?.response?.data?.message;

    if (status === 413) return 'This file is too large. Please choose a smaller one (max 10 MB).';
    if (status === 401 && serverMessage?.startsWith('Not authorized')) return 'Your session has expired. Please log in again.';
    if (serverMessage && typeof serverMessage === 'string') return serverMessage;
    if (status === 403) return "You don't have permission to do that.";
    if (status === 404) return 'This item no longer exists.';
    if (status && status >= 500) return 'Something went wrong on the server. Please try again in a moment.';

    if (error instanceof Error && error.message && !error.message.startsWith('Request failed with status')) {
        return error.message;
    }
    return fallback;
};
