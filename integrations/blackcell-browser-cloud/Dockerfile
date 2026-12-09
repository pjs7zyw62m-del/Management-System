FROM ghcr.io/linuxserver/baseimage-selkies:debiantrixie
ENV TITLE="BLACKCELL Browser 3.0" HARDEN_DESKTOP=true HARDEN_OPENBOX=true HARDEN_KEYBINDS=true RESTART_APP=true NO_DECOR=true
RUN apt-get update && apt-get install -y --no-install-recommends firefox-esr ca-certificates fonts-dejavu-core fonts-liberation ffmpeg && rm -rf /var/lib/apt/lists/*
COPY start.html userChrome.css user.js launch.sh /opt/blackcell/cloud/
COPY policies.json /etc/firefox/policies/policies.json
RUN chmod 755 /opt/blackcell/cloud/launch.sh && printf '#!/bin/sh\nexec /opt/blackcell/cloud/launch.sh\n' > /defaults/autostart && cp /defaults/autostart /defaults/autostart_wayland && chmod 755 /defaults/autostart /defaults/autostart_wayland && firefox-esr --version
EXPOSE 3001
VOLUME /config
