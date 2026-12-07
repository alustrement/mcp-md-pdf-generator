#!/bin/sh
# Chrome without network access, for hosted builds: every request, loopback
# included, goes to a proxy that does not exist.
exec "$MD_PDF_CHROME" \
  --proxy-server=http://127.0.0.1:9 \
  '--proxy-bypass-list=<-loopback>' \
  --force-webrtc-ip-handling-policy=disable_non_proxied_udp \
  --disable-background-networking \
  "$@"
