"use client";
import { tr } from "../src/i18n";
import dynamic from "next/dynamic";
const App = dynamic(() => import("../src/App"), {
  ssr: false,
  loading: () => (
    <div className="boot-screen">
      <div className="boot-orb" />
      <p>{tr("Opening your practice space…")}</p>
    </div>
  ),
});
export default function Home() {
  return <App />;
}
