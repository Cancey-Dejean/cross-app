import { getVariantKeys } from "./variant-keys";

const tones = { default: "text-foreground", muted: "text-muted-foreground" };

export function Preview() {
  return <code>{JSON.stringify(getVariantKeys(tones))}</code>;
}
