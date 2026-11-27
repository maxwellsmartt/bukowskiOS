/**
 * A code the equipment can be given right now, when it arrives without one.
 *
 * Six characters from an alphabet with no 0/O and no 1/I, because the first
 * thing that happens to this code is that somebody writes it on tape with a
 * marker and reads it back later.
 *
 * It carries no meaning on purpose. The manual is explicit that a code must not
 * try to say what the equipment is: equipment changes category and department,
 * and a code that described it then starts lying. It is also not a "temporary"
 * code — a TMP- prefix would load the code with the very meaning the pending
 * mark already carries, properly and searchably.
 *
 * Shared by the two places equipment gets registered, so the printed guide can
 * say one thing about what happens when the code is unknown.
 */
export const mintAssetCode = () => {
  const alphabet = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
  const values = new Uint32Array(6);
  crypto.getRandomValues(values);
  return [...values].map((value) => alphabet[value % alphabet.length]).join("");
};
