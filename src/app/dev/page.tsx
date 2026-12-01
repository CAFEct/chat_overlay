import { notFound } from "next/navigation";
import DevPanel from "./DevPanel";

export default function DevPage() {
  const source = process.env.CHAT_SOURCE ?? "mock";
  const enabled = source === "mock" || process.env.NODE_ENV !== "production";
  if (!enabled) notFound();
  return <DevPanel />;
}
