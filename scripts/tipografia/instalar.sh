#!/usr/bin/env bash
# Montagem "tipografia mista": dependências Python, fonte Inter (OFL) e modelo RobustVideoMatting (GPL-3.0).
set -euo pipefail
cd "$(dirname "$0")/../.."
[ -d .venv ] || python3 -m venv .venv
.venv/bin/pip install -q -r scripts/tipografia/requirements.txt
mkdir -p modelos
if [ ! -f modelos/InterDisplay-ExtraBold.ttf ]; then
  tmp=$(mktemp -d)
  curl -fsSL -o "$tmp/inter.zip" https://github.com/rsms/inter/releases/download/v4.1/Inter-4.1.zip
  unzip -q -j "$tmp/inter.zip" extras/ttf/InterDisplay-ExtraBold.ttf -d modelos
  rm -rf "$tmp"
fi
if [ ! -f modelos/rvm.onnx ]; then
  curl -fsSL -o modelos/rvm.onnx.parte https://github.com/PeterL1n/RobustVideoMatting/releases/download/v1.0.0/rvm_resnet50_fp32.onnx
  mv modelos/rvm.onnx.parte modelos/rvm.onnx
fi
echo "Tipografia mista pronta."
