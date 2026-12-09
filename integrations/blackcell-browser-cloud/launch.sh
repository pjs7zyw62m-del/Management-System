#!/bin/sh
set -eu
umask 077
profile=/config/blackcell-gecko
mkdir -p "$profile/chrome"
cp /opt/blackcell/cloud/user.js "$profile/user.js"
cp /opt/blackcell/cloud/userChrome.css "$profile/chrome/userChrome.css"
exec /usr/bin/firefox-esr --no-remote --profile "$profile" --private-window file:///opt/blackcell/cloud/start.html
