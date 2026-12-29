#!/bin/bash
# Builds the engine tools into engine/build
cd "$(dirname "$0")" && mkdir -p build || exit 1
STD=
if [ "$(uname)" = Darwin ]; then
  # Some Command Line Tools installs have an incomplete C++ header folder that hides the SDK's complete one.
  H="$(xcrun --show-sdk-path)/usr/include/c++/v1"
  [ -f "$H/cmath" ] && STD="-nostdinc++ -isystem $H"
fi
V=vendor/fldigi
for t in bench wavtool jttytest scantest stress; do c++ -std=c++17 -O2 -w $STD -I$V -I$V/mt63 $t.cpp $V/pskvaricode.cxx $V/mfskvaricode.cxx $V/thorvaricode.cxx $V/dominovar.cxx $V/mt63/dsp.cxx $V/mt63/mt63base.cxx -o build/$t & done
for t in 1 2 3 4 5; do wait -n || exit 1; done
