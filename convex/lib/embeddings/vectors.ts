/** The one rule for a usable vector, applied before a vector is stored. */
export function assertVector(
  vector: unknown,
  dimensions: number,
): asserts vector is number[] {
  if (
    !Array.isArray(vector) ||
    vector.length !== dimensions ||
    !vector.every((value) => typeof value === "number" && Number.isFinite(value))
  ) {
    throw new Error(`Vector must hold ${dimensions} finite numbers`);
  }
}
