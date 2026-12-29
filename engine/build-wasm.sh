#!/bin/sh
# Builds the app's receive engine, and the separate transmit one, into ui/public/engine. Needs Emscripten (emcc). The result is committed,
# so this is only needed after changing the engine.
cd "$(dirname "$0")" || exit 1
em++ -std=c++17 -O3 -w -fexceptions -DRX_ONLY -Ivendor/fldigi wasm.cpp vendor/fldigi/pskvaricode.cxx -o ../ui/public/engine/engine.mjs \
  -s MODULARIZE=1 -s EXPORT_ES6=1 -s ENVIRONMENT=worker -s ALLOW_MEMORY_GROWTH=1 -s FILESYSTEM=0 \
  -s EXPORTED_FUNCTIONS=_rx_open,_rx_buffer,_rx_feed,_rx_active,_rx_doubts,_rx_squelch,_rx_steady,_rx_snr,_scan_start,_scan_feed,_scan_identify -s EXPORTED_RUNTIME_METHODS=ccall,UTF8ToString
em++ -std=c++17 -O3 -w -fexceptions -Ivendor/fldigi wasm-tx.cpp vendor/fldigi/pskvaricode.cxx -o ../ui/public/engine/engine-tx.mjs \
  -s MODULARIZE=1 -s EXPORT_ES6=1 -s ENVIRONMENT=worker -s ALLOW_MEMORY_GROWTH=1 -s FILESYSTEM=0 \
  -s EXPORTED_FUNCTIONS=_tx_make,_tx_change,_tx_keep,_tx_starts,_tx_letters,_tx_sound -s EXPORTED_RUNTIME_METHODS=ccall
