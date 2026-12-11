#!/usr/bin/env python3
"""Experimental native keyboard on trusted touch taps, retaining scroll patch."""
from pathlib import Path
import sys
root = Path(sys.argv[1]) / "web/selkies-web-core/lib"
p = root / "input.ts"
s = p.read_text()
def rep(a,b):
    global s
    if s.count(a) != 1:
        raise SystemExit("STOP: unexpected upstream keyboard source")
    s = s.replace(a,b,1)
if "blackcellScroll" not in s:
    raise SystemExit("STOP: apply the working scrolling patch first")
rep("import { GamepadManager } from './gamepad.ts';",
    "import { GamepadManager } from './gamepad.ts';\nimport { showVirtualKeyboard } from './virtual-keyboard.ts';")
rep("    onCaret(action: string): void {", """    // A remote field cannot be known before its first click on iOS. Open
    // provisionally during the trusted tap and retain only on caret evidence.
    _bcAutoKeyboard = false;
    _bcKeyboardUntil = 0;
    _bcKeyboardTimer: ReturnType<typeof setTimeout> | null = null;

    _bcTapKeyboard(event: TouchEvent, x: number, y: number): void {
        if (!event.isTrusted || !this.inputAttached || this.isSharedMode ||
            !window.matchMedia('(pointer: coarse)').matches) return;
        const field = this.keyboardInputAssist;
        if (!field) return;
        if (this._bcKeyboardTimer !== null) clearTimeout(this._bcKeyboardTimer);
        const box = this._streamBox();
        const old = this._serverCaret;
        // Preserve focus on a repeat tap close to an already reported caret.
        const near = !!(old && box && box.scaleX > 0 && box.scaleY > 0 &&
            Math.abs(x - (box.left + old.x / box.scaleX)) < 48 &&
            Math.abs(y - (box.top + old.y / box.scaleY)) < 32);
        if (!near) this._serverCaret = null;
        this._bcAutoKeyboard = true;
        this._bcKeyboardUntil = performance.now() + 900;
        if (document.activeElement !== field) {
            field.style.fontSize = '16px';
            field.style.position = 'fixed';
            field.style.left = '0';
            field.style.top = '0';
            if (!showVirtualKeyboard(null)) { this._bcAutoKeyboard = false; return; }
        }
        this._bcKeyboardTimer = setTimeout(() => {
            this._bcKeyboardTimer = null;
            if (this._bcAutoKeyboard && !this._serverCaret) this._bcDismissKeyboard();
        }, 900);
    }

    _bcDismissKeyboard(): void {
        if (this._bcKeyboardTimer !== null) clearTimeout(this._bcKeyboardTimer);
        this._bcKeyboardTimer = null;
        if (this._bcAutoKeyboard && document.activeElement === this.keyboardInputAssist)
            this.keyboardInputAssist?.blur();
        this._bcAutoKeyboard = false;
    }

    onCaret(action: string): void {""")
rep("""        this._placeServerCaret();
    }

    /**
     * Pads the overlay so its caret covers the remote caret""","""        this._placeServerCaret();
        if (this._bcAutoKeyboard && !this._serverCaret &&
            performance.now() >= this._bcKeyboardUntil) this._bcDismissKeyboard();
    }

    /**
     * Pads the overlay so its caret covers the remote caret""")
rep("""                        setTimeout((): void => { this.buttonMask &= ~1; this._sendMouseState(); }, 10);
                    } else if (identifier === this._longPressTouchIdentifier""","""                        setTimeout((): void => { this.buttonMask &= ~1; this._sendMouseState(); }, 10);
                        if (type === 'touchend' && !startData.shared)
                            this._bcTapKeyboard(event, endedTouch.clientX, endedTouch.clientY);
                    } else if (identifier === this._longPressTouchIdentifier""")
rep("""                    touchData.blackcellScroll = { lastY: touchData.startY, carry: 0 };""","""                    this._bcDismissKeyboard();
                    touchData.blackcellScroll = { lastY: touchData.startY, carry: 0 };""")
p.write_text(s)
print("Keyboard pilot source patched; scroll patch retained.")
