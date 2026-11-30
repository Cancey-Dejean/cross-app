/**
 * Joins a translation's own verse numbers to canonical verses
 * (docs/decisions/0003-canonical-verse-identity.md).
 *
 * By default a verse maps to the canonical verse with the same number. That is a
 * convention, not proof that they correspond. Any other mapping must be listed
 * here with its evidence, after review. Nothing is inferred.
 */
export type MappingException = {
  translationCode: string;
  sourceReference: string;
  /** In order. More than one means the source combines verses. */
  canonicalKeys: string[];
  type: "combined" | "split" | "alternate";
  /** What shows that this mapping is right. */
  evidence: string;
};

/** Reviewed exceptions. None have been approved yet. */
export const reviewedExceptions: readonly MappingException[] = [];

export function mappingFor(
  translationCode: string,
  sourceReference: string,
  exceptions: readonly MappingException[] = reviewedExceptions,
) {
  const exception = exceptions.find(
    (e) =>
      e.translationCode === translationCode &&
      e.sourceReference === sourceReference,
  );
  if (!exception) {
    return [{ canonicalKey: sourceReference, type: "exact" as const }];
  }
  if (!exception.canonicalKeys.length) {
    throw new Error(`Mapping for ${sourceReference} names no canonical verse`);
  }
  return exception.canonicalKeys.map((canonicalKey) => ({
    canonicalKey,
    type: exception.type,
  }));
}

export function parseCanonicalKey(key: string) {
  const match = /^([1-3A-Z]{3})\.([1-9]\d*)\.([1-9]\d*)$/.exec(key);
  if (!match) throw new Error(`"${key}" is not a canonical verse key`);
  return { bookKey: match[1], chapter: Number(match[2]), verse: Number(match[3]) };
}
