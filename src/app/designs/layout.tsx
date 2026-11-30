import { fontVariables } from "./_shared/fonts";
import "./designs.css";

export default function DesignsLayout({ children }: { children: React.ReactNode }) {
  return <div className={`${fontVariables} flex flex-1 flex-col`}>{children}</div>;
}
