import type { Metadata } from "next";
import { Frame } from "../_shared/frame";
import { ReadingRoom } from "./reading-room";

export const metadata: Metadata = { title: "Design A · Cross App" };

export default function Page() {
  return (
    <Frame current="a">
      <ReadingRoom />
    </Frame>
  );
}
