type StatusMessageMap = Partial<Record<number, string>>;

export interface ParsedFunctionInvokeError {
    status?: number;
    code?: string;
    message: string;
    rawMessage?: string;
}

export interface ParseFunctionErrorOptions {
    defaultMessage?: string;
    statusMessages?: StatusMessageMap;
    codeMessages?: Record<string, string>;
    overrideWithStatusMessageFor?: number[];
}

const DEFAULT_STATUS_MESSAGES: StatusMessageMap = {
    401: 'Session expired — please sign out and sign back in.',
    402: 'Pro subscription required.',
    429: 'The server is busy right now. Please try again in a minute.',
    500: 'The server is not configured correctly. Please contact support.',
    502: 'The upstream AI service rejected the request. Please try again later.',
};

export async function parseFunctionInvokeError(
    error: unknown,
    options: ParseFunctionErrorOptions = {},
): Promise<ParsedFunctionInvokeError> {
    const statusMessages = {
        ...DEFAULT_STATUS_MESSAGES,
        ...(options.statusMessages ?? {}),
    };
    const codeMessages: Record<string, string> = {
        AUTH_ERROR: statusMessages[401] ?? DEFAULT_STATUS_MESSAGES[401]!,
        ...(options.codeMessages ?? {}),
    };
    const overrideStatuses = new Set(options.overrideWithStatusMessageFor ?? [401]);

    let status: number | undefined;
    let code: string | undefined;
    let message = '';
    let rawMessage = '';

    if (typeof error === 'string') {
        rawMessage = error;
        message = error;
    } else if (error && typeof error === 'object') {
        const maybeError = error as any;
        rawMessage = typeof maybeError.message === 'string' ? maybeError.message : '';
        status = maybeError?.context?.status ?? maybeError?.status;

        if (maybeError?.context && typeof maybeError.context.json === 'function') {
            try {
                const body = await maybeError.context.json();
                if (typeof body?.error === 'string') message = body.error;
                else if (typeof body?.message === 'string') message = body.message;

                if (typeof body?.code === 'string') code = body.code;
                else if (typeof body?.error_code === 'string') code = body.error_code;
            } catch {
                // Ignore body parsing failures and fall back to the raw error.
            }
        }

        if (!message && rawMessage) {
            message = rawMessage;
        }
    }

    if (!code && rawMessage === 'AUTH_ERROR') {
        code = 'AUTH_ERROR';
    }
    if (!status && code === 'AUTH_ERROR') {
        status = 401;
    }

    if (overrideStatuses.has(status ?? -1)) {
        const overrideMessage = codeMessages[code ?? ''] ?? statusMessages[status!];
        if (overrideMessage) {
            message = overrideMessage;
        }
    }

    const isGenericMessage =
        !message ||
        message === 'AUTH_ERROR' ||
        /non-2xx/i.test(message) ||
        /^unauthorized:/i.test(message);

    if (isGenericMessage) {
        message =
            codeMessages[code ?? ''] ??
            (status ? statusMessages[status] : undefined) ??
            options.defaultMessage ??
            'Something went wrong.';
    }

    return {
        status,
        code,
        message,
        rawMessage: rawMessage || undefined,
    };
}
