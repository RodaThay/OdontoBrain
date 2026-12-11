import { useCallback, useEffect, useRef, useState, type PointerEvent, type RefObject } from "react";
import type { PanoramicView, Point } from "@/lib/quotes";

export const WIDTH = 1200;
export const HEIGHT = 480;
export const MIN_ZOOM = 0.5;
export const MAX_ZOOM = 4;
const center = { x: WIDTH / 2, y: HEIGHT / 2 };
const initialView = { x: 0, y: 0, scale: 1 };

type View = PanoramicView;
type Pinch = { ids: [number, number]; center: Point; distance: number; view: View };
type SafariGesture = Event & { clientX: number; clientY: number; scale: number };

function screenPoint(svg: SVGSVGElement, event: Pick<MouseEvent, "clientX" | "clientY">) {
  if (!Number.isFinite(event.clientX) || !Number.isFinite(event.clientY)) return null;
  const matrix = svg.getScreenCTM();
  if (!matrix) return null;
  return new DOMPoint(event.clientX, event.clientY).matrixTransform(matrix.inverse());
}

function constrain({ x, y, scale }: View): View {
  const bound = (offset: number, size: number) => {
    const edge = size * (1 - scale);
    return Math.min(Math.max(0, edge), Math.max(Math.min(0, edge), offset));
  };
  return { scale, x: bound(x, WIDTH), y: bound(y, HEIGHT) };
}

function zoomAt(view: View, desired: number, from: Point, to = from) {
  const scale = Math.min(MAX_ZOOM, Math.max(MIN_ZOOM, desired));
  const ratio = scale / view.scale;
  return { scale, x: to.x - (from.x - view.x) * ratio, y: to.y - (from.y - view.y) * ratio };
}

function touchPair(first: Point, second: Point) {
  return {
    center: { x: (first.x + second.x) / 2, y: (first.y + second.y) / 2 },
    distance: Math.hypot(second.x - first.x, second.y - first.y),
  };
}

export function usePanoramicViewport(svg: RefObject<SVGSVGElement | null>, enabled: boolean, editing: RefObject<unknown>, saved?: View) {
  const [view, setView] = useState(() => saved && Number.isFinite(saved.x) && Number.isFinite(saved.y) && saved.scale >= MIN_ZOOM && saved.scale <= MAX_ZOOM ? constrain(saved) : initialView);
  const current = useRef(view);
  const frame = useRef<number | null>(null);
  const touches = useRef(new Map<number, Point>());
  const pinch = useRef<Pinch | null>(null);
  const pan = useRef<{ id: number; start: Point; view: View } | null>(null);

  const update = useCallback((next: View) => {
    current.current = constrain(next);
    if (frame.current !== null) return;
    frame.current = requestAnimationFrame(() => {
      frame.current = null;
      setView(current.current);
    });
  }, []);

  useEffect(() => {
    const mounted = svg.current;
    if (!enabled || !mounted) return;
    const element = mounted;
    let safariStart: { view: View; anchor: Point } | undefined;

    function wheel(event: WheelEvent) {
      if (event.deltaY === 0) return;
      event.preventDefault();
      if (editing.current || touches.current.size || pan.current || safariStart) return;
      const anchor = screenPoint(element, event);
      if (!anchor) return;
      const delta = event.deltaY * (event.deltaMode === 1 ? 16 : event.deltaMode === 2 ? element.clientHeight : 1);
      const intensity = event.ctrlKey ? 0.012 : 0.0025;
      const factor = Math.exp(Math.min(2, Math.max(-2, -delta * intensity)));
      update(zoomAt(current.current, current.current.scale * factor, anchor));
    }

    // Safari trackpads expose native gesture events instead of Ctrl + wheel.
    function gestureStart(event: Event) {
      event.preventDefault();
      if (editing.current || touches.current.size || pan.current) return;
      const anchor = screenPoint(element, event as SafariGesture) ?? center;
      safariStart = { view: current.current, anchor };
    }
    function gestureChange(event: Event) {
      event.preventDefault();
      const scale = (event as SafariGesture).scale;
      if (!safariStart || touches.current.size || !Number.isFinite(scale)) return;
      update(zoomAt(safariStart.view, safariStart.view.scale * scale, safariStart.anchor));
    }
    function gestureEnd(event: Event) {
      event.preventDefault();
      safariStart = undefined;
    }

    element.addEventListener("wheel", wheel, { passive: false });
    element.addEventListener("gesturestart", gestureStart, { passive: false });
    element.addEventListener("gesturechange", gestureChange, { passive: false });
    element.addEventListener("gestureend", gestureEnd, { passive: false });
    return () => {
      element.removeEventListener("wheel", wheel);
      element.removeEventListener("gesturestart", gestureStart);
      element.removeEventListener("gesturechange", gestureChange);
      element.removeEventListener("gestureend", gestureEnd);
    };
  }, [editing, enabled, svg, update]);

  useEffect(() => () => {
    if (frame.current !== null) cancelAnimationFrame(frame.current);
    frame.current = null;
  }, []);

  function start(event: PointerEvent<SVGSVGElement>, panMode: boolean, cancelEdit: () => void) {
    const element = event.currentTarget;
    const point = screenPoint(element, event);
    if (!point) return;

    if (event.pointerType === "touch") {
      if (editing.current && event.isPrimary) return;
      touches.current.set(event.pointerId, point);
      element.setPointerCapture(event.pointerId);
      if (touches.current.size >= 2) {
        if (!pinch.current || !pinch.current.ids.every((id) => touches.current.has(id))) {
          const [[firstId, first], [secondId, second]] = touches.current;
          pinch.current = { ids: [firstId, secondId], ...touchPair(first, second), view: current.current };
          pan.current = null;
          cancelEdit();
        }
        event.stopPropagation();
        return;
      }
    }

    if (!panMode && event.button !== 1) return;
    if (event.button !== 0 && event.button !== 1) return;
    if (current.current.scale <= 1 && !panMode) return;
    event.stopPropagation();
    event.preventDefault();
    if (editing.current || pan.current || current.current.scale <= 1) return;
    element.setPointerCapture(event.pointerId);
    pan.current = { id: event.pointerId, start: point, view: current.current };
  }

  function move(event: PointerEvent<SVGSVGElement>) {
    const isTouch = touches.current.has(event.pointerId);
    const drag = pan.current;
    if (!isTouch && drag?.id !== event.pointerId) return false;
    const point = screenPoint(event.currentTarget, event);
    if (!point) return false;
    if (isTouch) {
      touches.current.set(event.pointerId, point);
      const gesture = pinch.current;
      if (gesture) {
        const first = touches.current.get(gesture.ids[0]);
        const second = touches.current.get(gesture.ids[1]);
        if (first && second) {
          const pair = touchPair(first, second);
          update(zoomAt(gesture.view, gesture.view.scale * pair.distance / Math.max(1, gesture.distance), gesture.center, pair.center));
        }
        return true;
      }
    }
    if (drag?.id !== event.pointerId) return false;
    update({ ...drag.view, x: drag.view.x + point.x - drag.start.x, y: drag.view.y + point.y - drag.start.y });
    return true;
  }

  function end(event: PointerEvent<SVGSVGElement>) {
    if (touches.current.delete(event.pointerId) && !touches.current.size) pinch.current = null;
    if (pan.current?.id === event.pointerId) pan.current = null;
  }

  function canvasPoint(event: PointerEvent, element: SVGSVGElement): Point | null {
    const point = screenPoint(element, event);
    if (!point) return null;
    const { x, y, scale } = current.current;
    return { x: Math.round((point.x - x) / scale * 10) / 10, y: Math.round((point.y - y) / scale * 10) / 10 };
  }

  function step(factor: number) {
    if (!editing.current && !pan.current && !touches.current.size) update(zoomAt(current.current, current.current.scale * factor, center));
  }

  return { view, start, move, end, canvasPoint, step, reset: () => update(initialView) };
}
