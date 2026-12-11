#!/bin/sh
set -eu
umask 077
# Mode is supplied by the trusted container provisioning service, never by
# an untrusted URL or by browser content. Use a separate per-account container
# and volume for phone mode; do not switch the mode of an active desktop.
case "${BLACKCELL_BROWSER_MODE:-desktop}" in
  desktop|tablet) mode=desktop ;;
  phone) mode=phone ;;
  *) echo 'Invalid BLACKCELL_BROWSER_MODE' >&2; exit 1 ;;
esac
# Keep the existing disconnect-reset process selector valid. Isolation is
# achieved by a dedicated container and /config volume, not a changed path.
profile=/config/blackcell-gecko
marker=/config/.blackcell-browser-mode
if [ -f "$marker" ]; then
  [ "$(cat "$marker")" = "$mode" ] || { echo 'Browser volume mode mismatch' >&2; exit 1; }
elif [ "$mode" = phone ] && [ -d "$profile" ]; then
  echo 'Phone mode requires a new dedicated config volume' >&2; exit 1
fi
printf '%s\n' "$mode" > "$marker"
mkdir -p "$profile/chrome"
cp /opt/blackcell/cloud/user.js "$profile/user.js"
cp /opt/blackcell/cloud/userChrome.css "$profile/chrome/userChrome.css"
if [ "${BLACKCELL_BROWSER_MODE:-desktop}" = phone ]; then
  version="$(/usr/bin/firefox-esr --version | sed -n 's/.*Firefox \([0-9][0-9]*\).*/\1/p' | head -n 1)"
  case "$version" in ''|*[!0-9]*) echo 'Cannot determine Firefox version' >&2; exit 1;; esac
  cat >> "$profile/user.js" <<EOF
user_pref("general.useragent.override", "Mozilla/5.0 (Android 10; Mobile; rv:$version.0) Gecko/$version.0 Firefox/$version.0");
user_pref("browser.toolbars.bookmarks.visibility", "never");
user_pref("browser.uidensity", 2);
EOF
  cat >> "$profile/chrome/userChrome.css" <<'EOF'
/* Phone-only browser chrome. Retain the real address bar, TLS indicators,
   permission prompts, tab strip, and browser menu. */
#PersonalToolbar { visibility: collapse !important; }
#nav-bar { padding-block: 4px !important; }
#nav-bar .toolbarbutton-1 { min-height: 40px !important; }
#urlbar-input { font-size: 16px !important; }
.tabbrowser-tab { min-height: 36px !important; }
EOF
fi
exec /usr/bin/firefox-esr --no-remote --profile "$profile" --private-window file:///opt/blackcell/cloud/start.html
