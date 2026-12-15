"use client"
import { useCallback, useSyncExternalStore } from "react"

export type InputMode = "touch" | "mouse" | "pen" | "keyboard";

export type DeviceState = {
  isMobile: boolean;
  isTouch: boolean;
  isDesktop: boolean;
  inputMode: InputMode;
  width: number;
};

const getInitialState = (): DeviceState => ({
  isMobile: false,
  isTouch: false,
  isDesktop: true,
  inputMode: "mouse",
  width: 0,
});

const serverSnapshot = getInitialState();

let state = getInitialState();

const listeners = new Set<() => void>();

let initialized = false;

function detectMobile(): boolean {
  const ua = navigator.userAgent;

  const isMobileUA =
    /Android|iPhone|iPod|Mobile|Windows Phone/i.test(ua);

  const isTabletUA =
    /iPad|Tablet|PlayBook|Silk/i.test(ua) ||
    (/Android/i.test(ua) && !/Mobile/i.test(ua)) ||
    (/Macintosh/i.test(ua) && navigator.maxTouchPoints > 1);

  const isMobileUAData =
    (navigator as Navigator & {
      userAgentData?: { mobile: boolean };
    }).userAgentData?.mobile;

  return isTabletUA || (isMobileUAData ?? isMobileUA);
}

function updateState(
  updates: Partial<DeviceState>
) {
  state = {
    ...state,
    ...updates,
  };

  state.isTouch =
    state.inputMode === "touch" ||
    state.inputMode === "pen";

  state.isDesktop =
    !state.isMobile && !state.isTouch;

  listeners.forEach((listener) => listener());
}

function updateInputMode(mode: InputMode) {
  if (state.inputMode === mode) return;

  updateState({ inputMode: mode });
}

function handlePointerDown(event: PointerEvent) {
  if (
    event.pointerType === "touch" ||
    event.pointerType === "mouse" ||
    event.pointerType === "pen"
  ) {
    updateInputMode(event.pointerType);
  }
}

function handleKeyDown() {
  updateInputMode("keyboard");
}

function handleResize() {
  updateState({ width: window.innerWidth });
}

function initialize() {
  if (initialized || typeof window === "undefined") return;

  initialized = true;

  const isMobile = detectMobile();

  const initialMode: InputMode =
    window.matchMedia("(pointer: coarse)").matches
      ? "touch"
      : "mouse";

  state = {
    isMobile,
    isTouch: initialMode === "touch",
    isDesktop: !isMobile && initialMode !== "touch",
    inputMode: initialMode,
    width: window.innerWidth,
  };

  window.addEventListener("pointerdown", handlePointerDown, true);
  window.addEventListener("keydown", handleKeyDown, true);
  window.addEventListener("resize", handleResize);
}

function subscribe(callback: () => void) {
  listeners.add(callback);
  initialize();

  return () => {
    listeners.delete(callback);
  };
}

function getSnapshot() {
  return state;
}

function getServerSnapshot() {
  return serverSnapshot;
}


export function useDevice(): DeviceState
export function useDevice<K extends keyof DeviceState>(key: K): DeviceState[K]
export function useDevice<K extends keyof DeviceState>(key?: K): DeviceState | DeviceState[K] {
  const getClientSnapshot = useCallback(
    () => (key === undefined ? getSnapshot() : getSnapshot()[key]),
    [key],
  )
  const getServerValue = useCallback(
    () => (key === undefined ? getServerSnapshot() : getServerSnapshot()[key]),
    [key],
  )

  return useSyncExternalStore(subscribe, getClientSnapshot, getServerValue)
}
