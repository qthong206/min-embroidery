import { useEffect, useRef, useState } from "react";
import { apiError } from "../services/apiError";
export function useAuthFormRequest() {
  const running = useRef(false);
  const mounted = useRef(true);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState(null);
  const [deadline, setDeadline] = useState(0);
  const [now, setNow] = useState(Date.now);
  useEffect(() => { mounted.current = true; return () => { mounted.current = false; }; }, []);
  useEffect(() => {
    if (!deadline) return;
    const timer = setInterval(() => setNow(Date.now()), 500);
    return () => clearInterval(timer);
  }, [deadline]);
  const wait = Math.max(0, Math.ceil((deadline - now) / 1000));
  async function run(request, success) {
    if (running.current || Date.now() < deadline) return;
    running.current = true; setPending(true); setError(null);
    try {
      const result = await request();
      if (mounted.current) success(result);
    } catch (cause) {
      if (mounted.current) {
        const normalized = apiError(cause);
        setError(normalized);
        if (normalized.status === 429 && normalized.retryAfter != null) {
          const time = Date.now(); setNow(time); setDeadline(time + normalized.retryAfter * 1000);
        }
      }
    } finally {
      running.current = false;
      if (mounted.current) setPending(false);
    }
  }
  return { pending, error, wait, run };
}
