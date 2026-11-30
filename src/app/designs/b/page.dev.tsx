import type { Metadata } from "next";
import { Frame } from "../_shared/frame";
import { StudyDesk } from "./study-desk";

export const metadata: Metadata = { title: "Design B · Cross App" };

export default function Page() {
  return (
    <Frame current="b">
      <StudyDesk />
    </Frame>
  );
}
