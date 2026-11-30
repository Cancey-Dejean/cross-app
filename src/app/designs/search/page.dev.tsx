import type { Metadata } from "next";
import { Frame } from "../_shared/frame";
import { SearchScreens } from "./search-screens";

export const metadata: Metadata = { title: "Search design · Cross App" };

export default function Page() {
  return (
    <Frame current="search">
      <SearchScreens />
    </Frame>
  );
}
