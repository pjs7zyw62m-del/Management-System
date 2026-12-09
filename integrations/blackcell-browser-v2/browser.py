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
box.toolbar { padding:8px 12px; background:#17191d; border-bottom:1px solid #353940; }
button { background-image:none; background:#23262b; color:#f0f2f5; border:1px solid #373b42; border-radius:8px; padding:7px 11px; min-height:20px; font-size:14px; }
button:hover { background:#373c44; }
button:disabled { color:#6f747d; background:#1c1e22; }
entry { background:#090b0e; color:#f5f6f8; border:1px solid #464b55; border-radius:10px; padding:8px 12px; font-size:15px; min-height:23px; }
entry:focus { border-color:#7b99bf; }
notebook { border:0; }
notebook > header { background:#111317; padding:5px 8px; border-bottom:1px solid #34373e; }
notebook > header tab { background:#1c1f24; color:#bfc4cd; border-radius:8px; padding:3px 9px; margin-right:4px; min-height:29px; }
notebook > header tab:checked { background:#30343b; color:#fff; }
notebook > header tab button { padding:1px 5px; min-height:16px; border:0; background:transparent; }
label.status { color:#c2c7cf; padding:3px 12px; font-size:12px; background:#121419; }
"""
START = """<!doctype html><meta charset=utf-8><meta name=viewport content="width=device-width, initial-scale=1">
<title>Start Page</title><style>
*{box-sizing:border-box}html{color-scheme:dark}body{margin:0;min-height:100vh;background:radial-gradient(ellipse at 50% -10%,#303844 0%,#15191f 32%,#090b0e 75%);color:#f5f6f8;font:15px system-ui,sans-serif}main{width:min(720px,calc(100% - 48px));margin:auto;padding:clamp(32px,8vh,100px) 0 28px}.identity{text-align:center}.mark{width:60px;height:60px;margin:auto}h1{font-size:28px;letter-spacing:.13em;margin:14px 0 5px}p{color:#aeb4bf;font-size:14px;margin:0}form{display:flex;align-items:center;gap:12px;margin:28px auto 36px;max-width:600px;background:#20242be8;border:1px solid #454b54;border-radius:13px;padding:7px 14px;box-shadow:0 12px 36px #0005}form:focus-within{border-color:#8aa3c5}input{width:100%;height:36px;border:0;background:transparent;outline:0;color:#fff;font:16px system-ui}button{background:#3b424d;border:0;color:white;border-radius:7px;padding:8px 14px;font:14px system-ui;cursor:pointer}h2{font-size:15px;font-weight:600;margin:0 0 15px}nav{display:grid;grid-template-columns:repeat(auto-fit,minmax(100px,1fr));gap:16px}a{display:flex;flex-direction:column;align-items:center;gap:10px;text-decoration:none;color:#e6e9ed;font-size:13px;padding:10px;border-radius:12px}a:hover{background:#ffffff0d}.tile{width:58px;height:58px;border:1px solid #ffffff20;border-radius:15px;display:grid;place-items:center;background:linear-gradient(145deg,#353b45,#171a20);box-shadow:0 7px 18px #0005;font-size:26px;font-weight:700}.google{color:#8bb8ff}.youtube{background:linear-gradient(145deg,#f34b50,#a90e1b);color:white}.kick{color:#a7ed6e}.wiki{color:#f1f2f4}.ddg{color:#ffb475}.foot{border-top:1px solid #ffffff13;padding-top:14px;margin-top:34px;color:#8d96a4;font-size:12px;display:flex;justify-content:space-between}
</style><main><div class=identity><svg class=mark viewBox="0 0 60 60" aria-hidden=true><path d="M30 3 55 17v26L30 57 5 43V17Z" fill="#15191f" stroke="#b7c0cc" stroke-width="1.5"/><path d="M30 9 49 20v20L30 51 11 40V20Z" fill="#373f4a"/><path d="M30 9v21l19-10M30 30 11 40l19 11Z" fill="#a2aeba" opacity=".65"/></svg><h1>BLACKCELL</h1><p>Your web. Your workspace.</p></div><form method=get action="https://www.google.com/search"><span aria-hidden=true>⌕</span><input name=q aria-label="Search the web" placeholder="Search the web" required><button>Search</button></form><h2>Favorites</h2><nav><a href="https://www.google.com/"><span class="tile google">G</span>Google</a><a href="https://www.youtube.com/"><span class="tile youtube">▶</span>YouTube</a><a href="https://kick.com/"><span class="tile kick">K</span>Kick</a><a href="https://www.wikipedia.org/"><span class="tile wiki">W</span>Wikipedia</a><a href="https://duckduckgo.com/"><span class="tile ddg">D</span>DuckDuckGo</a></nav><div class=foot><span>Private session</span><span>BLACKCELL Browser · Eclipse</span></div></main>"""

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
