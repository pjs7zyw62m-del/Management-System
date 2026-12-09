# BLACKCELL Browser 3.0 — Eclipse Native Edition
Status: source/UI development prototype only. No packaged native browser or installer has been built or tested.

## Architecture
Use Mozilla Firefox's Gecko engine in a separately maintained, rebranded Firefox source build. Do not use Chromium, Opera proprietary code, Selkies, remote desktop capture, or an iframe proxy for local browsing. Opera-style media pop-out, workspaces, and sidebar behavior will be independently implemented. Preserve upstream sandbox, certificate validation, permission controls, privacy protections, and security updates. Do not transfer corporate or site passwords to BLACKCELL servers. Local profiles must be separate from users' existing Firefox profiles.

## Initial UI prototype
The prototype directory contains a Firefox WebExtension for a local developer test: Eclipse vector new-tab page, dark theme, and an Opera-inspired sidebar of working links. This is not the finished native app and does not replace Firefox's engine. It requires no host permissions, background script, credentials or network proxy. In an isolated test Firefox profile, open about:debugging#/runtime/this-firefox, select Load Temporary Add-on and select prototype/manifest.json. Use the sidebar selector for BLACKCELL Workspace. Temporary installation is removed on browser restart. Do not use primary accounts in an unreviewed development build.

## Native Windows build path
Use the official MozillaBuild setup documented at https://firefox-source-docs.mozilla.org/setup/windows_build.html . Build in a separate local source checkout from https://github.com/mozilla-firefox/firefox . For frontend-only development use artifact mode; this uses upstream compiled Gecko components. Record the exact upstream revision and use a supported security-maintained release baseline for distribution. A full source build and a properly branded installer are separate milestones. Do not overwrite an existing Firefox install or deploy to the live Hostinger browser. No production cloud changes are part of this project.

## Release gates
- Complete original BLACKCELL branding and integrate the UI in the source tree, with no Firefox or Opera trademarks in the distributed app without permission.
- Implement workspace tab management and media controls with upstream APIs; existing Firefox picture-in-picture is a starting point.
- Verify Windows local video decoding, GPU acceleration, audio sync and actual dropped frames at 1080p30 then 1080p60. Test YouTube/Kick at identical timestamps and source quality against an upstream browser. 4K depends on local hardware, codecs, source and network.
- Verify account login, permissions, process isolation, updates, profile separation and signed installer before general use. Do not promise support for proprietary DRM or Google sign-in until tested.
- Comply with MPL 2.0 source/notice obligations for distribution and applicable third-party licenses. https://www.mozilla.org/en-US/MPL/2.0/ and https://www.mozilla.org/en-US/foundation/trademarks/distribution-policy/
