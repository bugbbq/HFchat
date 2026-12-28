#!/bin/sh
# Builds the app's receive engine into app/ui/engine. Needs Emscripten (emcc). The result is committed,
# so this is only needed after changing the engine.
cd "$(dirname "$0")" || exit 1
em++ -std=c++17 -O3 -w -fexceptions -DRX_ONLY -Ivendor/fldigi wasm.cpp vendor/fldigi/pskvaricode.cxx -o ../app/ui/engine/engine.mjs \
  -s MODULARIZE=1 -s EXPORT_ES6=1 -s ENVIRONMENT=worker -s ALLOW_MEMORY_GROWTH=1 -s FILESYSTEM=0 \
  -s EXPORTED_FUNCTIONS=_rx_open,_rx_buffer,_rx_feed,_rx_active -s EXPORTED_RUNTIME_METHODS=ccall,UTF8ToString
