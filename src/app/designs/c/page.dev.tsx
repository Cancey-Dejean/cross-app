import type { Metadata } from "next";
import { Frame } from "../_shared/frame";
import { CanonAtlas } from "./canon-atlas";

export const metadata: Metadata = { title: "Design C · Cross App" };

export default function Page() {
  return (
    <Frame current="c">
      <CanonAtlas />
    </Frame>
  );
}
