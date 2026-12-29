const ALPHABET = "0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz";

/** Length of every id we generate. 16 base-62 characters is about 95 bits of randomness. */
export const ID_LENGTH = 16;

export const ID_PATTERN = /^[0-9A-Za-z]{16}$/;

/**
 * Creates a short random id. Works in the browser and on the server, so the
 * client can pick a card's id up front and show the card before the server
 * answers. Retrying the same request then can't create a duplicate.
 */
export function createId(length = ID_LENGTH): string {
  let id = "";
  while (id.length < length) {
    const bytes = crypto.getRandomValues(new Uint8Array(length * 2));
    for (const byte of bytes) {
      // Skip bytes 248-255 so every character is equally likely (248 = 62 * 4).
      if (byte < 248 && id.length < length) id += ALPHABET[byte % 62];
    }
  }
  return id;
}

/** Creates a long random token for secrets such as public share links. */
export function createToken(): string {
  return createId(32);
}
