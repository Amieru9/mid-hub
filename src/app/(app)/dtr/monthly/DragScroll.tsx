"use client";
import { useRef } from "react";

export function DragScroll({ children }: { children: React.ReactNode }) {
  const ref = useRef<HTMLDivElement>(null);
  const state = useRef({ down: false, startX: 0, scrollLeft: 0 });

  const isInteractive = (el: EventTarget | null) =>
    el instanceof HTMLInputElement || el instanceof HTMLButtonElement ||
    el instanceof HTMLSelectElement || el instanceof HTMLTextAreaElement ||
    el instanceof HTMLLabelElement;

  const onDown = (e: React.MouseEvent) => {
    if (isInteractive(e.target)) return;
    if (!ref.current) return;
    state.current = {
      down: true,
      startX: e.pageX - ref.current.offsetLeft,
      scrollLeft: ref.current.scrollLeft,
    };
    ref.current.style.cursor = "grabbing";
    ref.current.style.userSelect = "none";
  };
  const onUp = () => {
    state.current.down = false;
    if (ref.current) {
      ref.current.style.cursor = "grab";
      ref.current.style.userSelect = "";
    }
  };
  const onMove = (e: React.MouseEvent) => {
    if (!state.current.down || !ref.current) return;
    const x = e.pageX - ref.current.offsetLeft;
    const walk = x - state.current.startX;
    ref.current.scrollLeft = state.current.scrollLeft - walk;
  };

  return (
    <div
      ref={ref}
      className="cursor-grab overflow-x-auto"
      onMouseDown={onDown}
      onMouseUp={onUp}
      onMouseLeave={onUp}
      onMouseMove={onMove}
    >
      {children}
    </div>
  );
}