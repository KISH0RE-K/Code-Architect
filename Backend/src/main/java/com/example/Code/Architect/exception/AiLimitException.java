package com.example.Code.Architect.exception;

/**
 * Raised when the AI provider refuses work for a reason the user can fix
 * by supplying a value: a (new) API key, or a larger output-token budget.
 * The frontend reads {@link Kind#errorCode} and opens a dialog asking for that value.
 */
public class AiLimitException extends RuntimeException {

    public enum Kind {
        API_QUOTA("ERR_AI_QUOTA"),          // HTTP 429 / RESOURCE_EXHAUSTED
        API_KEY_INVALID("ERR_AI_KEY"),       // missing, invalid or revoked key
        TOKEN_LIMIT("ERR_AI_TOKEN_LIMIT");   // finishReason=MAX_TOKENS

        public final String errorCode;

        Kind(String errorCode) {
            this.errorCode = errorCode;
        }
    }

    private final Kind kind;

    public AiLimitException(Kind kind, String message) {
        super(message);
        this.kind = kind;
    }

    public Kind getKind() {
        return kind;
    }
}
