#!/usr/bin/env bash
# Gera o instalador .deb do app desktop em apps/desktop/dist/.
# O .deb instala só o app (janela + barra). O repositório video-studio (CLI, interface, workspace)
# continua na sua máquina: o app o encontra sozinho ou pergunta a pasta na 1ª vez.
set -euo pipefail
AQUI="$(cd "$(dirname "$0")" && pwd)"
ELECTRON="$(cd "$AQUI" && node -e 'console.log(require("path").dirname(require.resolve("electron/package.json")))')"
DIST="$ELECTRON/dist"
[ -x "$DIST/electron" ] || { echo "Binário do Electron ausente. Rode: NODE_OPTIONS=--dns-result-order=ipv4first pnpm rebuild electron"; exit 1; }
VERSAO="$(node -p 'require("'"$AQUI"'/package.json").version')"
ARCH="$(dpkg --print-architecture)"
OUT="$AQUI/dist"; PKG="$OUT/pkg"
rm -rf "$PKG"; mkdir -p "$PKG/DEBIAN" "$PKG/opt/videos-studio/resources/app" "$PKG/usr/bin" "$PKG/usr/share/applications" "$PKG/usr/share/icons/hicolor/512x512/apps"
cp -a "$DIST/." "$PKG/opt/videos-studio/"
rm -f "$PKG/opt/videos-studio/resources/default_app.asar"
cp "$AQUI/main.cjs" "$AQUI/preload.cjs" "$AQUI/barra.html" "$AQUI/projetos.html" "$PKG/opt/videos-studio/resources/app/"
cat > "$PKG/opt/videos-studio/resources/app/package.json" <<J
{"name":"videos-studio","version":"$VERSAO","main":"main.cjs"}
J
mv "$PKG/opt/videos-studio/electron" "$PKG/opt/videos-studio/videos-studio"
ln -s /opt/videos-studio/videos-studio "$PKG/usr/bin/videos-studio"
cp "$AQUI/icone.png" "$PKG/usr/share/icons/hicolor/512x512/apps/videos-studio.png"
cat > "$PKG/usr/share/applications/videos-studio.desktop" <<D
[Desktop Entry]
Name=Videos Studio
Comment=Edição de vídeos curtos com Claude
Exec=/opt/videos-studio/videos-studio %U
Icon=videos-studio
Type=Application
Categories=AudioVideo;Video;
StartupWMClass=videos-studio
Terminal=false
D
cat > "$PKG/DEBIAN/control" <<C
Package: videos-studio
Version: $VERSAO
Section: video
Priority: optional
Architecture: $ARCH
Maintainer: Videos Studio <noreply@users.noreply.github.com>
Depends: libgtk-3-0, libnss3, libxss1, libasound2t64 | libasound2, libgbm1, xdg-utils
Description: App desktop do Videos Studio
 Abre a interface do Videos Studio numa janela propria. Requer o repositorio
 video-studio clonado (Node, pnpm, ffmpeg e Python), que o app localiza ou pergunta.
C
cat > "$PKG/DEBIAN/postinst" <<'P'
#!/bin/sh
chmod 4755 /opt/videos-studio/chrome-sandbox 2>/dev/null || true
update-desktop-database -q 2>/dev/null || true
exit 0
P
chmod 755 "$PKG/DEBIAN/postinst"
chmod -R go-w "$PKG"; find "$PKG" -type d -exec chmod 755 {} +
SAIDA="$OUT/videos-studio_${VERSAO}_${ARCH}.deb"
fakeroot dpkg-deb -Zxz --build "$PKG" "$SAIDA" >/dev/null
rm -rf "$PKG"
echo "Gerado: $SAIDA ($(du -h "$SAIDA" | cut -f1))"
