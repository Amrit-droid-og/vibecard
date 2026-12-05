import { AppError } from "../errors";
import { BYOK_MESSAGES, type ByokMessage } from "./messages";

/** A deep pass failure with a plain message. The message is always one of BYOK_MESSAGES. */
export class ByokError extends AppError {
  readonly code: keyof typeof BYOK_MESSAGES;
  constructor(code: keyof typeof BYOK_MESSAGES, status: number) {
    super(BYOK_MESSAGES[code] satisfies ByokMessage, status);
    this.name = "ByokError";
    this.code = code;
  }
}
