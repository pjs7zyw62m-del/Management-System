#!/usr/bin/python3
"""BLACKCELL Browser 2.0 — native custom WebKitGTK shell (administrator lab)."""
import html
import re
from urllib.parse import urlsplit, quote_plus
import gi
gi.require_version("Gtk", "3.0")
gi.require_version("WebKit2", "4.1")
from gi.repository import Gtk, Gdk, WebKit2, GLib

CSS = b"""
window, box.chrome { background:#0c0e11; color:#e9ecf1; }
box.toolbar { padding:9px; background:#1b1e23; border-bottom:1px solid #373b43; }
button { background-image:none; background:#20242a; color:#e9ecf1; border:1px solid #373b43; border-radius:8px; padding:6px 10px; }
button:hover { background:#373d46; }
button:disabled { color:#747982; }
entry { background:#090b0e; color:#f5f6f8; border:1px solid #454b54; border-radius:11px; padding:7px 12px; }
notebook > header { background:#111419; padding:4px; }
notebook > header tab { background:#1b1f24; color:#bfc4cd; border-radius:7px; padding:4px 8px; }
notebook > header tab:checked { background:#343941; color:#fff; }
label.brand { color:#f6f7f9; font-weight:700; letter-spacing:1px; }
label.status { color:#a8b0ba; padding:5px 12px; font-size:11px; }
"""
START = """<!doctype html><meta charset=utf-8><meta name=viewport content="width=device-width, initial-scale=1">
<title>BLACKCELL Start Page</title><style>
*{box-sizing:border-box}body{margin:0;min-height:100vh;background:radial-gradient(ellipse at 50% 20%,#252b34,#080a0d 70%);color:#f1f3f7;font:16px system-ui;display:grid;place-items:center}main{text-align:center;max-width:600px;padding:28px}.mark{font-size:64px;color:#d7dce4}h1{font-size:34px;letter-spacing:.16em;margin:18px 0 4px}p{color:#aab0ba}nav{display:flex;flex-wrap:wrap;justify-content:center;gap:12px;margin:36px 0}a{display:block;text-decoration:none;color:#fff;background:#ffffff0a;border:1px solid #ffffff25;border-radius:14px;padding:16px 22px}a:hover{background:#ffffff20}small{color:#919aa5}</style>
<main><div class=mark>⬡</div><h1>BLACKCELL</h1><p>PRIVATE BROWSER · ECLIPSE EDITION</p><nav><a href="https://www.google.com/">Google</a><a href="https://www.youtube.com/">YouTube</a><a href="https://kick.com/">Kick</a><a href="https://www.wikipedia.org/">Wikipedia</a></nav><small>WebKit rendering engine · Use the address bar to search or browse.</small></main>"""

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
        self.set_default_size(1280, 800)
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
        brand = Gtk.Label(label="⬡  BLACKCELL")
        brand.get_style_context().add_class("brand")
        self.toolbar.pack_start(brand, False, False, 6)
        self.back = self.button("‹", "Back", lambda: self.current().go_back() if self.current() else None)
        self.forward = self.button("›", "Forward", lambda: self.current().go_forward() if self.current() else None)
        self.button("↻", "Reload", lambda: self.current().reload() if self.current() else None)
        self.button("⌂", "Start page", self.home)
        self.address = Gtk.Entry()
        self.address.set_placeholder_text("Search or enter website address")
        self.address.connect("activate", self.navigate)
        self.toolbar.pack_start(self.address, True, True, 0)
        self.button("+", "New tab", self.add_tab)
        self.button("⛶", "Full screen (F11)", self.toggle_full)
        self.tabs = Gtk.Notebook()
        self.tabs.set_scrollable(True)
        self.tabs.connect("switch-page", lambda *_: GLib.idle_add(self.refresh))
        self.root.pack_start(self.tabs, True, True, 0)
        self.status = Gtk.Label(label="Private lab • WebKit • 4K validation pending", xalign=0)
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

    def current(self):
        i = self.tabs.get_current_page()
        return self.tabs.get_nth_page(i) if i >= 0 else None

    def add_tab(self, related=None):
        view = WebKit2.WebView.new_with_related_view(related) if related is not None else WebKit2.WebView.new_with_context(self.context)
        settings = view.get_settings()
        settings.set_enable_developer_extras(False)
        settings.set_enable_write_console_messages_to_stdout(False)
        label = Gtk.Label(label="Start Page")
        label.set_max_width_chars(28)
        label.set_ellipsize(3)
        box = Gtk.Box(spacing=6)
        box.pack_start(label, True, True, 0)
        close = Gtk.Button(label="×")
        close.set_tooltip_text("Close tab")
        close.connect("clicked", lambda *_: self.close_tab(view))
        box.pack_start(close, False, False, 0)
        box.show_all()
        view.connect("notify::title", lambda v, _: label.set_text((v.get_title() or "New tab")[:80]))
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
        self.status.set_text(("Loading "+str(round(v.get_estimated_load_progress()*100))+"%" if v.is_loading() else "WebKit • Private administrator lab • 4K not yet certified"))
        return False

    def set_full(self, enabled):
        self.full = enabled
        self.toolbar.set_visible(not enabled)
        self.tabs.set_show_tabs(not enabled)
        self.status.set_visible(not enabled)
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
