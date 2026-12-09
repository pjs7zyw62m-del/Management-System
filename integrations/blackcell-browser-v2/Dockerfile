FROM ghcr.io/linuxserver/baseimage-selkies:debiantrixie
ENV TITLE="BLACKCELL Browser 2.0" \
    HARDEN_DESKTOP=true HARDEN_OPENBOX=true HARDEN_KEYBINDS=true \
    DISABLE_MOUSE_BUTTONS=true RESTART_APP=true NO_DECOR=true
RUN apt-get update && apt-get install -y --no-install-recommends \
    python3-gi gir1.2-gtk-3.0 gir1.2-webkit2-4.1 \
    gstreamer1.0-plugins-base gstreamer1.0-plugins-good \
    gstreamer1.0-plugins-bad gstreamer1.0-plugins-ugly \
    gstreamer1.0-libav gstreamer1.0-gl gstreamer1.0-pulseaudio \
    ca-certificates fonts-dejavu-core fonts-liberation \
 && rm -rf /var/lib/apt/lists/*
COPY browser.py /opt/blackcell/browser.py
RUN python3 -m py_compile /opt/blackcell/browser.py \
 && printf '#!/bin/sh\nexec /usr/bin/python3 /opt/blackcell/browser.py\n' > /defaults/autostart_wayland \
 && cp /defaults/autostart_wayland /defaults/autostart \
 && chmod 755 /defaults/autostart_wayland /defaults/autostart
EXPOSE 3001
VOLUME /config
