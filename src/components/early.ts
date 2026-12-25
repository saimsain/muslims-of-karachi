import { type RefObject, useEffect, useLayoutEffect, useRef, useSyncExternalStore } from "react";
import { flushSync } from "react-dom";

type Control = HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement;
const isBox = (e: Control): e is HTMLInputElement => e instanceof HTMLInputElement && (e.type === "checkbox" || e.type === "radio");
const opened = (e: HTMLSelectElement) => ([...e.options].find((o) => o.defaultSelected) ?? e.options[0])?.value;
const changed = (e: Control) => (isBox(e) ? e.checked !== e.defaultChecked && (e.type === "checkbox" || e.checked) : e.value !== (e instanceof HTMLSelectElement ? opened(e) : e.defaultValue));
/** Sets it the way a hand would, so that the page hears of it. */
function put(e: Control, value: string | boolean) {
  if (isBox(e)) { e.checked = !value; e.click(); return; }
  // React ignores a change to a value it has already seen, so it is shown another one first.
  if (!(e instanceof HTMLSelectElement)) e.value = "";
  Object.getOwnPropertyDescriptor(Object.getPrototypeOf(e), "value")!.set!.call(e, value);
  e.dispatchEvent(new Event(e instanceof HTMLSelectElement ? "change" : "input", { bubbles: true }));
}
/**
 * On a slow phone people type, and password managers fill things in, before the page's script has started.
 * React does not hear of that, and would wipe it at the next change. This hands it over.
 */
export function useEarly(inside: RefObject<HTMLElement | null>) {
  const typed = useRef<(readonly [Control, string | boolean])[]>([]);
  // Read at once, before anything is drawn again and wipes it.
  useLayoutEffect(() => {
    const box = inside.current?.closest("form") ?? inside.current;
    // A hidden control is the trap for robots, or a file, and neither is typed by anybody.
    typed.current = [...box?.querySelectorAll<Control>("input, textarea, select") ?? []].filter((e) => e.tabIndex >= 0 && e.type !== "file" && !("readOnly" in e && e.readOnly) && changed(e)).map((e) => [e, isBox(e) ? e.checked : e.value] as const);
  // eslint-disable-next-line react-hooks/exhaustive-deps -- once, when the page starts
  }, []);
  // Handed over last, after the page has set itself up from its address or a saved draft.
  useEffect(() => {
    if (!typed.current.length) return;
    // One at a time: each change is worked out from what the form held after the one before.
    const timer = setTimeout(() => { for (const [e, value] of typed.current) if (e.isConnected) flushSync(() => put(e, value)); });
    return () => clearTimeout(timer);
  }, []);
}
const never = () => () => {};
/**
 * For a button that cannot work until the page's script is running. Before that a tap would be lost without a word,
 * and a form would be sent the old way, losing what was typed.
 */
export function useStarted(busy: boolean | undefined) {
  const started = useSyncExternalStore(never, () => true, () => false);
  return { disabled: busy || !started, "data-waiting": started ? undefined : "" };
}
