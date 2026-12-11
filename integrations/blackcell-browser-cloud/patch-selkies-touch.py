#!/usr/bin/env python3
"""Prepare an opt-in BLACKCELL single-finger scrolling patch for Selkies 2.3.0.

Run against a clean, version-pinned Selkies checkout, not a live container.
The custom web client must be built and tested before it is served.
"""
import sys
from pathlib import Path

if len(sys.argv) != 2:
    raise SystemExit("Usage: patch-selkies-touch.py /path/to/selkies-2.3.0")
path = Path(sys.argv[1]) / "web/selkies-web-core/lib/input.ts"
source = path.read_text()
if "blackcellScroll" in source:
    raise SystemExit("STOP: source already patched; use a clean checkout")
def replace_once(old, new):
    global source
    if source.count(old) != 1:
        raise SystemExit("STOP: unexpected upstream touch source; no file changed")
    source = source.replace(old, new, 1)

replace_once(
    "    /** Whether another finger was down while this one was. */\n    shared?: boolean;",
    "    /** Whether another finger was down while this one was. */\n    shared?: boolean;\n"
    "    /** BLACKCELL: carry vertical one-finger scroll travel across touch events. */\n"
    "    blackcellScroll?: { lastY: number; carry: number };"
)
replace_once(
    """            if (this._activeTouchIdentifier === singleTouchID) {
                this._calculateTouchCoordinates({ clientX: touchData.currentX, clientY: touchData.currentY }); this._sendMouseState();
                activeTouchMoved = true; preventDefault = true;
            } else if (this._activeTouchIdentifier === null && !touchData.longPressCompleted) {""",
    """            // BLACKCELL: on touch-first devices, a vertical swipe scrolls the
            // remote page instead of selecting text or dragging with button 1.
            // Preserve taps, long presses, horizontal drags and multi-touch.
            const swipeX = touchData.currentX - touchData.startX;
            const swipeY = touchData.currentY - touchData.startY;
            const verticalSwipe = swipeY * swipeY >= TAP_THRESHOLD_DISTANCE_SQ_LOGICAL &&
                                  Math.abs(swipeY) > Math.abs(swipeX) * 1.25;
            if (type === 'touchmove' && this._activeTouchIdentifier === null &&
                !touchData.longPressCompleted && !touchData.shared &&
                window.matchMedia('(pointer: coarse)').matches &&
                (touchData.blackcellScroll || verticalSwipe)) {
                if (!touchData.blackcellScroll) {
                    if (this._longPressTimer) {
                        clearTimeout(this._longPressTimer);
                        this._longPressTimer = null;
                    }
                    this._longPressTouchIdentifier = null;
                    touchData.blackcellScroll = { lastY: touchData.startY, carry: 0 };
                    this._calculateTouchCoordinates({ clientX: touchData.startX, clientY: touchData.startY });
                    this._sendMouseState();
                }
                const scroll = touchData.blackcellScroll;
                scroll.carry += scroll.lastY - touchData.currentY;
                scroll.lastY = touchData.currentY;
                scroll.carry = this._drainScrollNotches(scroll.carry, true);
                preventDefault = true;
            } else if (touchData.blackcellScroll) {
                // Release/cancel is handled below without a synthetic tap.
                preventDefault = true;
            } else if (this._activeTouchIdentifier === singleTouchID) {
                this._calculateTouchCoordinates({ clientX: touchData.currentX, clientY: touchData.currentY }); this._sendMouseState();
                activeTouchMoved = true; preventDefault = true;
            } else if (this._activeTouchIdentifier === null && !touchData.longPressCompleted) {"""
)
replace_once(
    "                if (startData.longPressCompleted) {\n                    this._activeTouches.delete(identifier);",
    "                if (startData.longPressCompleted || startData.blackcellScroll) {\n                    this._activeTouches.delete(identifier);"
)
path.write_text(source)
print("BLACKCELL single-finger scroll source patch applied; build and device tests required.")
