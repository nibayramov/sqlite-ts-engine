import {
  cloneElement,
  memo,
  type ReactElement,
  type ReactNode,
  type Ref,
  useCallback,
  useEffect,
  useId,
  useLayoutEffect,
  useRef,
  useState,
} from 'react';
import { createPortal } from 'react-dom';

export type TooltipSide = 'top' | 'bottom' | 'left' | 'right';

export interface TooltipProps {
  /** Content rendered inside the tooltip. When falsy, children render unwrapped. */
  content: ReactNode;
  /** Preferred placement relative to the trigger. Auto-flips if clipped. */
  side?: TooltipSide;
  /** Hover delay before opening in ms. Defaults to 350ms (instant when moving between tooltips). */
  delayMs?: number;
  /** Optional keyboard shortcut badge displayed next to the label. */
  shortcut?: string;
  /** Maximum width in pixels. Defaults to 280. */
  maxWidth?: number;
  /** Render as a richer multi-line card (e.g. for SQL previews or metadata). */
  rich?: boolean;
  /** Single React element that serves as the tooltip trigger. */
  children: ReactElement<Record<string, unknown>>;
}

const GAP_PX = 7;
const VIEWPORT_PAD_PX = 8;
const WARM_WINDOW_MS = 350;
const WARM_DELAY_MS = 60;

let lastTooltipClosedAt = 0;

function assignRef<T>(ref: Ref<T> | undefined, value: T | null): void {
  if (!ref) return;
  if (typeof ref === 'function') {
    ref(value);
  } else {
    (ref as { current: T | null }).current = value;
  }
}

interface Coords {
  top: number;
  left: number;
  actualSide: TooltipSide;
}

function computePosition(
  triggerRect: DOMRect,
  tipRect: DOMRect,
  preferred: TooltipSide,
): Coords {
  const vw = window.innerWidth;
  const vh = window.innerHeight;

  const fitsTop = triggerRect.top - tipRect.height - GAP_PX >= VIEWPORT_PAD_PX;
  const fitsBottom =
    triggerRect.bottom + tipRect.height + GAP_PX <= vh - VIEWPORT_PAD_PX;
  const fitsLeft = triggerRect.left - tipRect.width - GAP_PX >= VIEWPORT_PAD_PX;
  const fitsRight =
    triggerRect.right + tipRect.width + GAP_PX <= vw - VIEWPORT_PAD_PX;

  let side = preferred;
  if (side === 'top' && !fitsTop && fitsBottom) side = 'bottom';
  else if (side === 'bottom' && !fitsBottom && fitsTop) side = 'top';
  else if (side === 'left' && !fitsLeft && fitsRight) side = 'right';
  else if (side === 'right' && !fitsRight && fitsLeft) side = 'left';

  let top = 0;
  let left = 0;

  if (side === 'top' || side === 'bottom') {
    top =
      side === 'top'
        ? triggerRect.top - tipRect.height - GAP_PX
        : triggerRect.bottom + GAP_PX;
    left = triggerRect.left + (triggerRect.width - tipRect.width) / 2;
    left = Math.max(
      VIEWPORT_PAD_PX,
      Math.min(left, vw - tipRect.width - VIEWPORT_PAD_PX),
    );
    top = Math.max(
      VIEWPORT_PAD_PX,
      Math.min(top, vh - tipRect.height - VIEWPORT_PAD_PX),
    );
  } else {
    left =
      side === 'left'
        ? triggerRect.left - tipRect.width - GAP_PX
        : triggerRect.right + GAP_PX;
    top = triggerRect.top + (triggerRect.height - tipRect.height) / 2;
    top = Math.max(
      VIEWPORT_PAD_PX,
      Math.min(top, vh - tipRect.height - VIEWPORT_PAD_PX),
    );
    left = Math.max(
      VIEWPORT_PAD_PX,
      Math.min(left, vw - tipRect.width - VIEWPORT_PAD_PX),
    );
  }

  return { top, left, actualSide: side };
}

export const Tooltip = memo(function Tooltip({
  content,
  side = 'top',
  delayMs = 350,
  shortcut,
  maxWidth = 280,
  rich = false,
  children,
}: TooltipProps) {
  const [open, setOpen] = useState(false);
  const [coords, setCoords] = useState<Coords | null>(null);
  const triggerRef = useRef<HTMLElement | null>(null);
  const tipRef = useRef<HTMLDivElement | null>(null);
  const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const tooltipId = useId();

  const clearTimer = useCallback(() => {
    if (timerRef.current !== null) {
      clearTimeout(timerRef.current);
      timerRef.current = null;
    }
  }, []);

  const hide = useCallback(() => {
    clearTimer();
    setOpen((wasOpen) => {
      if (wasOpen) {
        lastTooltipClosedAt = Date.now();
      }
      return false;
    });
    setCoords(null);
  }, [clearTimer]);

  const scheduleOpen = useCallback(
    (immediate = false) => {
      clearTimer();
      const warm = Date.now() - lastTooltipClosedAt < WARM_WINDOW_MS;
      const wait = immediate
        ? 0
        : warm
          ? Math.min(delayMs, WARM_DELAY_MS)
          : delayMs;
      if (wait <= 0) {
        setOpen(true);
      } else {
        timerRef.current = setTimeout(() => {
          timerRef.current = null;
          setOpen(true);
        }, wait);
      }
    },
    [clearTimer, delayMs],
  );

  useEffect(() => {
    return () => {
      clearTimer();
    };
  }, [clearTimer]);

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') hide();
    };
    const onScrollOrResize = () => hide();
    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('scroll', onScrollOrResize, true);
    window.addEventListener('resize', onScrollOrResize);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('scroll', onScrollOrResize, true);
      window.removeEventListener('resize', onScrollOrResize);
    };
  }, [open, hide]);

  useLayoutEffect(() => {
    if (!open || !triggerRef.current || !tipRef.current) return;
    const triggerRect = triggerRef.current.getBoundingClientRect();
    const tipRect = tipRef.current.getBoundingClientRect();
    if (triggerRect.width === 0 && triggerRect.height === 0) {
      hide();
      return;
    }
    setCoords(computePosition(triggerRect, tipRect, side));
  }, [open, side, hide]);

  if (
    content === null ||
    content === undefined ||
    content === false ||
    content === ''
  ) {
    return children;
  }

  const childProps = children.props;
  const childRef = childProps.ref as Ref<HTMLElement> | undefined;

  const mergedTrigger = cloneElement(children, {
    ref: (node: HTMLElement | null) => {
      triggerRef.current = node;
      assignRef(childRef, node);
    },
    'aria-describedby': open ? tooltipId : childProps['aria-describedby'],
    onMouseEnter: (e: React.MouseEvent) => {
      (
        childProps.onMouseEnter as ((ev: React.MouseEvent) => void) | undefined
      )?.(e);
      scheduleOpen(false);
    },
    onMouseLeave: (e: React.MouseEvent) => {
      (
        childProps.onMouseLeave as ((ev: React.MouseEvent) => void) | undefined
      )?.(e);
      hide();
    },
    onFocus: (e: React.FocusEvent) => {
      (childProps.onFocus as ((ev: React.FocusEvent) => void) | undefined)?.(e);
      if (
        e.currentTarget instanceof HTMLElement &&
        e.currentTarget.matches(':focus-visible')
      ) {
        scheduleOpen(true);
      }
    },
    onBlur: (e: React.FocusEvent) => {
      (childProps.onBlur as ((ev: React.FocusEvent) => void) | undefined)?.(e);
      hide();
    },
    onPointerDown: (e: React.PointerEvent) => {
      (
        childProps.onPointerDown as
          | ((ev: React.PointerEvent) => void)
          | undefined
      )?.(e);
      hide();
    },
  });

  const portal =
    open && typeof document !== 'undefined'
      ? createPortal(
          <div
            ref={tipRef}
            id={tooltipId}
            role="tooltip"
            data-side={coords?.actualSide ?? side}
            style={{
              top: coords ? `${coords.top}px` : '-9999px',
              left: coords ? `${coords.left}px` : '-9999px',
              maxWidth: `${maxWidth}px`,
              visibility: coords ? 'visible' : 'hidden',
            }}
            className={`tooltip-surface pointer-events-none fixed z-90 rounded-md border border-border-strong bg-bg-elevated text-text shadow-(--shadow-toast) ${
              rich
                ? 'p-2 text-xs leading-snug'
                : 'px-2 py-1 text-[11px] font-medium leading-snug'
            }`}
          >
            {shortcut ? (
              <span className="inline-flex items-center gap-1.5">
                <span>{content}</span>
                <kbd className="rounded border border-border bg-bg-inset px-1 py-px font-mono text-[10px] font-normal text-text-muted">
                  {shortcut}
                </kbd>
              </span>
            ) : (
              content
            )}
          </div>,
          document.body,
        )
      : null;

  return (
    <>
      {mergedTrigger}
      {portal}
    </>
  );
});
