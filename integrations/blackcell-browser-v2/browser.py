#!/usr/bin/python3
"""BLACKCELL Browser 2.0 — native custom WebKitGTK shell (administrator lab)."""
import html
import re
from urllib.parse import urlsplit, quote_plus
import gi
gi.require_version("Gtk", "3.0")
gi.require_version("WebKit2", "4.1")
from gi.repository import Gtk, Gdk, WebKit2, GLib, Pango

CSS = b"""
window, box.chrome { background:#090b0e; color:#eef0f4; font-family:Sans; font-size:14px; }
box.toolbar { padding:8px 12px; background:#0b131d; border-bottom:1px solid #40566e; }
button { background-image:none; background:#18283a; color:#f0f2f5; border:1px solid #52677e; border-radius:8px; padding:7px 11px; min-height:20px; font-size:14px; }
button:hover { background:#373c44; }
button:disabled { color:#6f747d; background:#1c1e22; }
entry { background:#050a10; color:#f5f6f8; border:1px solid #71869d; border-radius:10px; padding:8px 12px; font-size:15px; min-height:23px; }
entry:focus { border-color:#7b99bf; }
notebook { border:0; }
notebook > header { background:#0b121c; padding:5px 8px; border-bottom:1px solid #35495e; }
notebook > header tab { background:#1c1f24; color:#bfc4cd; border-radius:8px; padding:3px 9px; margin-right:4px; min-height:29px; }
notebook > header tab:checked { background:#21364d; color:#fff; box-shadow:inset 0 -2px #55b6ff; }
notebook > header tab button { padding:1px 5px; min-height:16px; border:0; background:transparent; }
label.status { color:#c2c7cf; padding:3px 12px; font-size:12px; background:#121419; }
"""
START = """<!doctype html><meta charset=utf-8><meta name=viewport content="width=device-width, initial-scale=1">
<title>Start Page</title><style>
*{box-sizing:border-box}html{color-scheme:dark}body{margin:0;min-height:100vh;background:#02060b;color:#f5f7fb;font:16px system-ui,sans-serif}.wallpaper{position:fixed;inset:0;width:100%;height:100%;pointer-events:none}main{position:relative;width:min(840px,calc(100% - 48px));margin:auto;padding:clamp(30px,7vh,76px) 0 30px}.identity{text-align:center}.mark{width:76px;height:76px;filter:drop-shadow(0 4px 5px #0009)}h1{font-size:34px;letter-spacing:.22em;margin:14px 0 7px}p{color:#e0e5ee;font-size:17px;margin:0}form{display:flex;align-items:center;gap:12px;margin:34px auto 38px;max-width:720px;background:linear-gradient(165deg,#202d3c,#09121c);border:1px solid #9eb5cc;border-radius:16px;padding:7px 14px;box-shadow:inset 0 1px 3px #c7e2ff30,0 10px 24px #0007}form>svg{width:22px;height:22px;flex:none}form:focus-within{outline:2px solid #79c4ff}input{width:100%;min-width:0;height:36px;border:0;background:transparent;outline:0;color:white;font:17px system-ui}button{background:linear-gradient(#516779,#223243);border:1px solid #7992ac88;color:white;border-radius:9px;padding:8px 16px;font:600 15px system-ui;cursor:pointer;box-shadow:inset 0 1px #ffffff2a}h2{font-size:18px;font-weight:650;margin:0 0 14px}nav{display:grid;grid-template-columns:repeat(5,minmax(0,1fr));gap:12px}a{display:flex;flex-direction:column;align-items:center;gap:12px;text-decoration:none;color:#f1f4f9;font-size:15px;padding:10px 0;border-radius:12px;min-width:0}a:hover{background:#ffffff0b}a:focus-visible{outline:2px solid #80caff}.tile{width:clamp(62px,7vw,106px);height:clamp(62px,7vw,90px);border:1px solid #88a2bd;border-radius:20px;display:grid;place-items:center;background:linear-gradient(145deg,#233b54 0%,#0b1522 43%,#050b14 84%,#263849 100%);box-shadow:inset 0 2px 3px #bcdeff45,inset 0 -1px 2px #8bacd23b,0 8px 20px #0008}.tile svg{width:56%;height:62%;overflow:visible}a:hover .tile{border-color:#d0e9ff}.foot{border-top:1px solid #8194a75c;padding-top:18px;margin-top:30px;color:#c4cfdf;font-size:14px;display:flex;justify-content:space-between;gap:14px}@media(max-width:560px){main{width:calc(100% - 28px);padding-top:25px}nav{grid-template-columns:repeat(3,minmax(0,1fr))}h1{font-size:26px}.foot{font-size:11px}a{font-size:12px}.tile{border-radius:14px}}
</style><svg class="wallpaper" viewBox="0 0 1600 900" preserveAspectRatio="xMidYMid slice" aria-hidden="true"><defs><radialGradient id="sky" cx=".54" cy="0" r=".9"><stop stop-color="#15304f"/><stop offset=".46" stop-color="#071423"/><stop offset="1" stop-color="#02060b"/></radialGradient><linearGradient id="steel" x1="0" y1="0" x2="1" y2="1"><stop stop-color="#02060b"/><stop offset=".45" stop-color="#0b1b30"/><stop offset=".68" stop-color="#1a3c64"/><stop offset=".83" stop-color="#071320"/><stop offset="1" stop-color="#010408"/></linearGradient><linearGradient id="edge"><stop stop-color="#173b69" stop-opacity=".1"/><stop offset=".45" stop-color="#4baaff"/><stop offset=".55" stop-color="#b7e4ff"/><stop offset="1" stop-color="#264774" stop-opacity=".2"/></linearGradient><filter id="glow" x="-20%" y="-20%" width="140%" height="140%"><feGaussianBlur stdDeviation="9"/></filter></defs><rect width="1600" height="900" fill="url(#sky)"/><path d="M-100 280Q230 70 660 -50L-100 -80Z" fill="url(#steel)"/><path d="M-100 280Q230 70 660 -50" fill="none" stroke="url(#edge)" stroke-width="12" filter="url(#glow)" opacity=".75"/><path d="M-100 280Q230 70 660 -50" fill="none" stroke="url(#edge)" stroke-width="1.8"/><path d="M-80 460Q190 95 660 -50" fill="none" stroke="#456b96" stroke-opacity=".22"/><path d="M650 970Q1300 870 1650 365V970Z" fill="url(#steel)"/><path d="M650 970Q1300 870 1650 365" fill="none" stroke="url(#edge)" stroke-width="15" filter="url(#glow)" opacity=".7"/><path d="M650 970Q1300 870 1650 365" fill="none" stroke="url(#edge)" stroke-width="2"/><path d="M900 970Q1400 870 1650 515" fill="none" stroke="#517da5" stroke-opacity=".35"/></svg><main><div class="identity"><svg class="mark" viewBox="0 0 76 76" aria-hidden="true"><defs><linearGradient id="metal" x2="1" y2="1"><stop stop-color="#fff"/><stop offset=".4" stop-color="#5d7188"/><stop offset=".7" stop-color="#d1e2ee"/><stop offset="1" stop-color="#45576b"/></linearGradient></defs><path d="M38 3 68 20v36L38 73 8 56V20Z" fill="#0b121b" stroke="url(#metal)" stroke-width="2.5"/><path d="M38 12 60 25v26L38 64 16 51V25Z" fill="#394a5e"/><path d="M38 12v26l22-13M38 38 16 51l22 13Z" fill="#aebdcb"/><path d="M38 12 16 25 38 38Z" fill="#64758b"/><path d="M38 38v26l22-13Z" fill="#111f30"/></svg><h1>BLACKCELL</h1><p>Your web. Your workspace.</p></div><form method="get" action="https://www.google.com/search"><svg viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="#ebf3ff" stroke-width="1.8"><circle cx="10" cy="10" r="6.5"/><path d="m15 15 6 6"/></svg><input name="q" aria-label="Search the web" placeholder="Search the web" required><button>Search</button></form><h2>Favorites</h2><nav><a href="https://www.google.com/"><span class="tile"><svg viewBox="0 0 48 48" aria-hidden="true" focusable="false"><path fill="#4285f4" d="M45 24.5c0-1.6-.1-3.1-.4-4.5H24v8.5h11.8a10.1 10.1 0 0 1-4.4 6.6v5.5h7.1C42.7 36.8 45 31.1 45 24.5Z"/><path fill="#34a853" d="M24 46c6 0 11-2 14.5-5.4l-7.1-5.5c-2 1.3-4.4 2.1-7.4 2.1-5.8 0-10.7-3.9-12.4-9.2H4.2v5.7A22 22 0 0 0 24 46Z"/><path fill="#fbbc05" d="M11.6 28a13.2 13.2 0 0 1 0-8V14.3H4.2a22 22 0 0 0 0 19.4Z"/><path fill="#ea4335" d="M24 10.8c3.3 0 6.2 1.1 8.5 3.3l6.4-6.4A21.1 21.1 0 0 0 24 2 22 22 0 0 0 4.2 14.3l7.4 5.7c1.7-5.3 6.6-9.2 12.4-9.2Z"/></svg></span><span>Google</span></a><a href="https://www.youtube.com/"><span class="tile"><svg viewBox="0 0 48 48" aria-hidden="true" focusable="false"><rect x="1" y="8" width="46" height="32" rx="9" fill="#ff0033"/><path d="M19 15v18l16-9Z" fill="#fff"/></svg></span><span>YouTube</span></a><a href="https://kick.com/"><span class="tile"><svg viewBox="0 0 48 48" aria-hidden="true" focusable="false"><path fill="#53fc18" d="M6 5h13v12h5v-5h5V5h13v12h-5v7h-6v4h6v7h5v8H29v-7h-5v-5h-5v12H6Z"/></svg></span><span>Kick</span></a><a href="https://www.wikipedia.org/"><span class="tile"><svg viewBox="0 0 48 48" aria-hidden="true" focusable="false"><text x="24" y="38" fill="#fff" font-family="Georgia,serif" font-size="45" text-anchor="middle">W</text></svg></span><span>Wikipedia</span></a><a href="https://duckduckgo.com/"><span class="tile"><svg viewBox="0 0 48 48" aria-hidden="true" focusable="false"><circle cx="24" cy="24" r="23" fill="#e76b40"/><circle cx="24" cy="24" r="20.5" stroke="#fff" stroke-width="1.3" fill="none"/><path d="M16 40c-1-5 3-10 1-15-8-5-6-16 3-17 8-2 15 5 12 13l-3 7 3 12Z" fill="#fff"/><path d="M18 8c-1-3 4-6 10-3l-5 4" fill="#fff"/><ellipse cx="22" cy="16" rx="1.6" ry="2.1" fill="#344052"/><ellipse cx="29" cy="15" rx="1.5" ry="2" fill="#344052"/><path d="M24 20c4-1 10-2 14 0 3 3-3 7-10 6-5 0-7-4-4-6Z" fill="#f6c441"/><path d="m17 31 8 5 7-5 1 10-8-4-8 4Z" fill="#56a85a"/></svg></span><span>DuckDuckGo</span></a></nav><div class="foot"><span>Private session</span><span>BLACKCELL Browser · Eclipse</span></div></main>"""

def web_url(raw):
    raw = raw.strip()
    if not raw:
        return None
    if re.match(r"^[a-z][a-z0-9+.-]*:", raw, re.I):
        candidate = raw
    elif not any(c.isspace() for c in raw) and "." in raw:
        candidate = "https://" + raw
    else:
        return "https://www.google.com/search?q=" + quote_plus(raw)
    try:
        u = urlsplit(candidate)
        if u.scheme in ("https", "http") and u.hostname and not u.username and not u.password:
            return candidate
    except ValueError:
        pass
    return None

class Browser(Gtk.Window):
    def __init__(self):
        super().__init__(title="BLACKCELL Browser 2.0")
        self.set_default_size(960, 640)
        self.set_decorated(False)
        self.set_resizable(True)
        self.connect("destroy", Gtk.main_quit)
        self.context = WebKit2.WebContext.new_ephemeral()
        self.context.connect("download-started", self.download_blocked)
        self.connect("key-press-event", self.keypress)
        self.root = Gtk.Box(orientation=Gtk.Orientation.VERTICAL)
        self.root.get_style_context().add_class("chrome")
        self.add(self.root)
        self.toolbar = Gtk.Box(spacing=7)
        self.toolbar.get_style_context().add_class("toolbar")
        self.root.pack_start(self.toolbar, False, False, 0)
        self.back = self.button("←", "Back", lambda: self.current().go_back() if self.current() else None)
        self.forward = self.button("→", "Forward", lambda: self.current().go_forward() if self.current() else None)
        self.button("↻", "Reload", lambda: self.current().reload() if self.current() else None)
        self.button("⌂", "Start page", self.home)
        self.address = Gtk.Entry()
        self.address.set_placeholder_text("Search or enter website address")
        self.address.connect("activate", self.navigate)
        self.toolbar.pack_start(self.address, True, True, 0)
        self.button("+", "New tab", self.add_tab)
        self.button("⛶", "Full screen (F11)", self.toggle_full)
        self.button("⋯", "Browser menu", self.show_menu)
        self.tabs = Gtk.Notebook()
        self.tabs.set_scrollable(True)
        self.tabs.set_show_border(False)
        self.tabs.connect("switch-page", lambda *_: GLib.idle_add(self.refresh))
        self.root.pack_start(self.tabs, True, True, 0)
        self.status = Gtk.Label(label="", xalign=0)
        self.status.set_no_show_all(True)
        self.status.get_style_context().add_class("status")
        self.root.pack_start(self.status, False, False, 0)
        self.full = False
        self.add_tab()
        self.show_all()
        self.maximize()

    def button(self, label, tooltip, action):
        b = Gtk.Button(label=label)
        b.set_tooltip_text(tooltip)
        b.connect("clicked", lambda *_: action())
        self.toolbar.pack_start(b, False, False, 0)
        return b

    def show_menu(self):
        menu = Gtk.Menu()
        for title, action in [
            ("New tab", self.add_tab),
            ("Start page", self.home),
            ("Reload page", lambda: self.current().reload() if self.current() else None),
            ("Zoom in", lambda: self.zoom(0.1)),
            ("Zoom out", lambda: self.zoom(-0.1)),
            ("Reset page zoom", lambda: self.current().set_zoom_level(1.0) if self.current() else None),
            ("Full screen", self.toggle_full),
            ("About BLACKCELL Browser", self.about),
        ]:
            item = Gtk.MenuItem(label=title)
            item.connect("activate", lambda _, fn=action: fn())
            menu.append(item)
        menu.show_all()
        menu.popup_at_pointer(None)

    def zoom(self, change):
        view = self.current()
        if view:
            view.set_zoom_level(max(0.5, min(2.5, view.get_zoom_level() + change)))

    def about(self):
        dialog = Gtk.MessageDialog(transient_for=self, modal=True, buttons=Gtk.ButtonsType.CLOSE, text="BLACKCELL Browser — Eclipse")
        dialog.format_secondary_text("Custom WebKitGTK browser. Private administrator pilot. Downloads and 4K performance are not yet certified.")
        dialog.run()
        dialog.destroy()

    def current(self):
        i = self.tabs.get_current_page()
        return self.tabs.get_nth_page(i) if i >= 0 else None

    def add_tab(self, related=None):
        view = WebKit2.WebView.new_with_related_view(related) if related is not None else WebKit2.WebView.new_with_context(self.context)
        settings = view.get_settings()
        settings.set_enable_developer_extras(False)
        settings.set_enable_write_console_messages_to_stdout(False)
        label = Gtk.Label(label="Start Page")
        label.set_width_chars(14)
        label.set_max_width_chars(24)
        label.set_ellipsize(Pango.EllipsizeMode.END)
        box = Gtk.Box(spacing=6)
        box.pack_start(label, True, True, 0)
        close = Gtk.Button(label="×")
        close.set_tooltip_text("Close tab")
        close.connect("clicked", lambda *_: self.close_tab(view))
        box.pack_start(close, False, False, 0)
        box.show_all()
        view.connect("notify::title", lambda v, _: label.set_text((v.get_title() or "Start Page")[:80]))
        for prop in ("uri", "can-go-back", "can-go-forward", "estimated-load-progress"):
            # GObject only exposes URI and progress as properties on all supported releases.
            if view.find_property(prop):
                view.connect("notify::"+prop, lambda *_: self.refresh())
        view.connect("load-changed", lambda *_: self.refresh())
        view.connect("decide-policy", self.policy)
        view.connect("permission-request", lambda _, req: (req.deny(), True)[1])
        view.connect("create", lambda v, _: self.add_tab(v))
        view.connect("enter-fullscreen", lambda *_: self.set_full(True))
        view.connect("leave-fullscreen", lambda *_: self.set_full(False))
        view.connect("web-process-terminated", self.crashed)
        index = self.tabs.append_page(view, box)
        self.tabs.set_tab_reorderable(view, True)
        view.show()
        self.tabs.set_current_page(index)
        if related is None:
            view.load_html(START, "about:blank")
        return view

    def close_tab(self, view):
        index = self.tabs.page_num(view)
        if index >= 0:
            self.tabs.remove_page(index)
            view.destroy()
        if self.tabs.get_n_pages() == 0:
            self.add_tab()
        self.refresh()

    def home(self):
        if self.current():
            self.current().load_html(START, "about:blank")

    def navigate(self, entry):
        uri = web_url(entry.get_text())
        if uri and self.current():
            self.current().load_uri(uri)
        else:
            self.status.set_text("Enter a valid HTTP or HTTPS website.")

    def policy(self, view, decision, kind):
        if kind in (WebKit2.PolicyDecisionType.NAVIGATION_ACTION, WebKit2.PolicyDecisionType.NEW_WINDOW_ACTION):
            uri = decision.get_navigation_action().get_request().get_uri()
            try:
                scheme = urlsplit(uri).scheme
            except ValueError:
                scheme = ""
            if scheme not in ("http", "https", "about", "blob", "data"):
                decision.ignore()
                self.status.set_text("Blocked unsupported navigation scheme.")
                return True
        if kind == WebKit2.PolicyDecisionType.RESPONSE and not decision.is_mime_type_supported():
            decision.ignore()
            self.status.set_text("Download unavailable in the private lab.")
            return True
        return False

    def download_blocked(self, _, download):
        download.cancel()
        self.status.set_text("Downloads disabled until private file storage is connected.")

    def crashed(self, view, reason):
        view.load_html("<h2>BLACKCELL: page process stopped</h2><p>Open a new tab or retry the website.</p><p>"+html.escape(str(reason))+"</p>", "about:blank")
        self.status.set_text("Web content process stopped; session retained.")

    def refresh(self):
        v = self.current()
        if not v:
            return False
        uri = v.get_uri() or ""
        if not self.address.has_focus():
            self.address.set_text("" if uri == "about:blank" else uri)
        self.back.set_sensitive(v.can_go_back())
        self.forward.set_sensitive(v.can_go_forward())
        self.address.set_progress_fraction(v.get_estimated_load_progress() if v.is_loading() else 0.0)
        self.status.set_visible(v.is_loading() and not self.full)
        if v.is_loading():
            self.status.set_text("Loading " + str(round(v.get_estimated_load_progress()*100)) + "%")
        return False

    def set_full(self, enabled):
        self.full = enabled
        self.toolbar.set_visible(not enabled)
        self.tabs.set_show_tabs(not enabled)
        self.status.set_visible(not enabled and bool(self.current() and self.current().is_loading()))
        self.fullscreen() if enabled else self.unfullscreen()
        return True

    def toggle_full(self):
        self.set_full(not self.full)

    def keypress(self, _, event):
        ctrl = bool(event.state & Gdk.ModifierType.CONTROL_MASK)
        key = Gdk.keyval_name(event.keyval).lower()
        if ctrl and key == "l":
            self.address.grab_focus()
            self.address.select_region(0, -1)
        elif ctrl and key == "t":
            self.add_tab()
        elif ctrl and key == "w":
            if self.current(): self.close_tab(self.current())
        elif key == "f11":
            self.toggle_full()
        elif key == "escape" and self.full:
            self.set_full(False)
        else:
            return False
        return True

if __name__ == "__main__":
    provider = Gtk.CssProvider()
    provider.load_from_data(CSS)
    Gtk.StyleContext.add_provider_for_screen(Gdk.Screen.get_default(), provider, Gtk.STYLE_PROVIDER_PRIORITY_APPLICATION)
    Gtk.Settings.get_default().set_property("gtk-application-prefer-dark-theme", True)
    Browser()
    Gtk.main()
