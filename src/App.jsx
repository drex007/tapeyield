import { useEffect } from "react";
import { initTapeYield } from "./legacy-app.js";
import Shell from "./Shell.jsx";

export default function App() {
  useEffect(() => {
    initTapeYield();
  }, []);

  return <Shell />;
}
